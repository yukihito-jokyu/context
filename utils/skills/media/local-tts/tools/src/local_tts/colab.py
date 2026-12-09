"""S2 on a Google Colab GPU VM, reached through an SSH tunnel to the local S2 address.

With [engines.s2] remote = "colab", `server start` (and say/speak/api) runs:
1. `colab new --gpu <gpu> -s local-tts-s2`, unless that session is already up;
2. one SSH connection as tunnel and ControlMaster (Colab refuses a second one with HTTP 429), which
   forwards the local S2 port to s2.cpp on the VM; scp and ssh commands reuse its socket;
3. sends <home>/cache/colab/s2 (built by `engine build-colab` for Colab's CUDA) and checks its
   libraries with ldd; fetches the model on the VM with fetch_s2.py;
4. starts s2.cpp through `colab exec` (an SSH command would not return while the server runs);
5. waits until a short synthesis works, and leaves a detached watcher that stops the VM once no
   request came for idle_minutes.
<home>/cache/colab/session.json is the only state; start and stop check it against
`colab sessions`, so running either twice, or after a crash, ends in the same state.
"""

from enum import StrEnum
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

from .audio import AudioError
from . import engines, voices

SESSION = "local-tts-s2"
HOST = "root@colab"
REMOTE = "/content/local-tts"
REMOTE_PORT = 3030
FOLDER = voices.RUNTIME / "colab"
STATE = FOLDER / "session.json"
SOCKET = FOLDER / "ssh.sock"
LAST_USED = FOLDER / "last-used"
EXECUTABLE = FOLDER / "s2"
BUILD_INFO = FOLDER / "build-info.json"
KEY = FOLDER / "id_ed25519"
LOG = FOLDER / "colab.log"
FETCH = engines.TOOLS / "scripts" / "fetch_s2.py"
S2_REPOSITORY = "https://github.com/rodrigomatta/s2.cpp.git"
CUDA_ARCHITECTURES = "75;80;89;90;120"


class Reason(StrEnum):
    NO_CLI = "no_cli"
    AUTH = "auth"
    NO_GPU = "no_gpu"
    UNITS = "units"
    NO_BINARY = "no_binary"
    CUDA_MISMATCH = "cuda_mismatch"
    TIMEOUT = "timeout"
    SSH = "ssh"


EXPLAIN = {
    Reason.NO_CLI: "the colab command is not installed (uv tool install google-colab-cli)",
    Reason.AUTH: "Colab needs a login (run any colab command, e.g. colab sessions, and sign in)",
    Reason.NO_GPU: "Colab gave no {gpu} now (no capacity, or too many sessions)",
    Reason.UNITS: "not enough Colab compute units (colab pay)",
    Reason.NO_BINARY: "no s2.cpp built for Colab in {folder}; make it with: local-tts engine build-colab",
    Reason.CUDA_MISMATCH: "the s2.cpp built for Colab does not match the VM's CUDA; "
                          "rebuild it with: local-tts engine build-colab",
    Reason.TIMEOUT: "the Colab VM did not become ready in time",
    Reason.SSH: "the SSH tunnel to the Colab VM failed",
}


class ColabError(AudioError):
    def __init__(self, reason, detail="", gpu="GPU"):
        self.reason = Reason(reason)
        self.detail = detail.strip()
        summary = EXPLAIN[self.reason].format(gpu=gpu, folder=FOLDER)
        super().__init__(f"Colab: {summary}" + (f" ({self.detail[-300:]})" if self.detail else ""))


# --- settings and state ------------------------------------------------------------------------

def settings(config):
    return engines.settings(config, "s2")


def enabled(config):
    """True when [engines.s2] remote = "colab"."""
    value = settings(config).get("remote")
    if value in (None, "", "local"):
        return False
    if value != "colab":
        raise engines.EngineError(f'engines.s2.remote must be "colab" (or left out), not {value!r}')
    return True


def gpu(config):
    return str(settings(config).get("gpu", "L4"))


def idle_seconds(config):
    minutes = settings(config).get("idle_minutes", 15)
    if not isinstance(minutes, (int, float)) or minutes <= 0:
        raise engines.EngineError("engines.s2.idle_minutes must be a positive number")
    return float(minutes) * 60


def start_timeout(config):
    return float(settings(config).get("start_timeout", 300))


def local_port(config):
    return urllib.parse.urlsplit(engines.url(config, "s2")).port or 80


def load():
    try:
        state = json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return state if isinstance(state, dict) else {}


def save(state):
    FOLDER.mkdir(parents=True, exist_ok=True)
    temporary = STATE.with_suffix(".tmp")
    temporary.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, STATE)


def touch():
    """Record a request, so the watcher keeps the VM."""
    FOLDER.mkdir(parents=True, exist_ok=True)
    LAST_USED.write_text(f"{time.time():.0f}\n", encoding="ascii")


def last_used():
    try:
        return LAST_USED.stat().st_mtime
    except OSError:
        return 0.


# --- the colab command -------------------------------------------------------------------------

def executable():
    found = shutil.which("colab")
    if not found:
        raise ColabError(Reason.NO_CLI)
    return found


AUTH_WORDS = ("login", "log in", "sign in", "oauth", "credential", "unauthenticated", "unauthorized",
              "invalid_grant", "401", "403", "reauth")


def classify(text, default):
    lowered = text.lower()
    return Reason.AUTH if any(word in lowered for word in AUTH_WORDS) else default


def run(args, timeout=60, failure=Reason.SSH, check=True):
    """Run `colab ARGS` without a terminal; a failure becomes a ColabError."""
    command = [executable(), *args]
    try:
        done = subprocess.run(command, capture_output=True, text=True, errors="replace",
                              stdin=subprocess.DEVNULL, timeout=timeout)
    except subprocess.TimeoutExpired:
        # A colab command that waits for a browser login also ends here.
        raise ColabError(Reason.TIMEOUT, f"colab {args[0]} did not finish within {timeout:.0f} s") from None
    except OSError as exc:
        raise ColabError(Reason.NO_CLI, str(exc)) from exc
    if check and done.returncode:
        output = (done.stdout + done.stderr).strip()
        raise ColabError(classify(output, failure), output)
    return done


def sessions():
    """{name: hardware} of the account's active sessions."""
    found = {}
    for line in run(["sessions"], failure=Reason.AUTH).stdout.splitlines():
        match = re.match(r"\[([^\]]*)\]\s+\S+.*?Hardware:\s*([^|]+)", line)
        if match:
            found[match[1]] = match[2].strip()
    return found


def usage():
    """{"rate_per_hour", "balance"} in compute units for the whole account, or {} when unknown."""
    try:
        text = run(["usage"], timeout=30).stdout
    except ColabError:
        return {}
    rate = re.search(r"rate:\s*([\d.]+)", text, re.I)
    balance = re.search(r"balance:\s*([\d.]+)", text, re.I)
    return {"rate_per_hour": float(rate[1]) if rate else None,
            "balance": float(balance[1]) if balance else None}


# --- SSH through the one connection ------------------------------------------------------------

def identity():
    """The key `colab ssh` sends with the connection; any key works, so keep our own."""
    if not KEY.is_file():
        FOLDER.mkdir(parents=True, exist_ok=True)
        done = subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "local-tts-colab",
                               "-f", str(KEY)], capture_output=True, text=True)
        if done.returncode:
            raise ColabError(Reason.SSH, done.stderr)
    return KEY


def client_options():
    """Reuse the master's socket and never open a second connection (Colab answers 429)."""
    return ["-o", f"ControlPath={SOCKET}", "-o", "ControlMaster=no", "-o", "BatchMode=yes",
            "-o", "LogLevel=ERROR"]


def master_pid():
    """PID of the running tunnel (the ControlMaster), or None."""
    if not SOCKET.exists():
        return None
    done = subprocess.run(["ssh", *client_options(), "-O", "check", HOST], capture_output=True,
                          text=True, timeout=15)
    match = re.search(r"pid=(\d+)", done.stdout + done.stderr)
    return int(match[1]) if not done.returncode and match else None


def open_tunnel(config):
    """Start the tunnel and master in the background; returns its PID."""
    pid = master_pid()
    if pid:
        return pid
    SOCKET.unlink(missing_ok=True)
    key = identity()
    # --force drops a dead earlier connection that would otherwise cause HTTP 429.
    proxy = f"{shlex.quote(executable())} ssh --proxy-mode --force -s {SESSION} -i {shlex.quote(str(key))}"
    command = ["ssh", "-f", "-N", "-i", str(key), "-o", f"ProxyCommand={proxy}",
               "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null",
               "-o", "BatchMode=yes", "-o", "LogLevel=ERROR", "-o", "ExitOnForwardFailure=yes",
               "-o", "ServerAliveInterval=30", "-o", "ControlMaster=yes",
               "-o", f"ControlPath={SOCKET}", "-o", "ControlPersist=yes",
               "-L", f"127.0.0.1:{local_port(config)}:127.0.0.1:{REMOTE_PORT}", HOST]
    try:
        done = subprocess.run(command, capture_output=True, text=True, stdin=subprocess.DEVNULL,
                              timeout=120)
    except subprocess.TimeoutExpired:
        raise ColabError(Reason.TIMEOUT, "ssh did not connect within 120 s") from None
    if done.returncode:
        raise ColabError(classify(done.stderr, Reason.SSH), done.stderr)
    pid = master_pid()
    if not pid:
        raise ColabError(Reason.SSH, "the tunnel started but its control socket does not answer")
    return pid


def vm(command, timeout=120):
    """Run a shell command on the VM through the tunnel; returns its stdout. A long command (the
    model download, a build) counts as use, so the watcher does not stop the VM under it."""
    process = subprocess.Popen(["ssh", *client_options(), HOST, command], stdout=subprocess.PIPE,
                               stderr=subprocess.PIPE, text=True, errors="replace",
                               stdin=subprocess.DEVNULL)
    deadline = time.monotonic() + timeout
    while True:
        try:
            out, err = process.communicate(timeout=min(30., max(.1, deadline - time.monotonic())))
            break
        except subprocess.TimeoutExpired:
            touch()
            if time.monotonic() >= deadline:
                process.kill()
                process.communicate()
                raise ColabError(Reason.TIMEOUT, f"{command[:60]} did not finish within {timeout:.0f} s") from None
    if process.returncode:
        raise ColabError(Reason.SSH, err or out)
    return out


def copy(source, target, timeout=600):
    """scp through the tunnel (colab upload fails with HTTP 500 on large files). target is
    "colab:PATH" to send or a local path to fetch from the remote path `source`."""
    if str(target).startswith("colab:"):
        pair = [str(source), f"{HOST}:{str(target)[6:]}"]
    else:
        pair = [f"{HOST}:{source}", str(target)]
    try:
        done = subprocess.run(["scp", "-q", *client_options(), *pair], capture_output=True, text=True,
                              stdin=subprocess.DEVNULL, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise ColabError(Reason.TIMEOUT, f"copying {source} took over {timeout:.0f} s") from None
    if done.returncode:
        raise ColabError(Reason.SSH, done.stderr)


# --- start, stop, status -----------------------------------------------------------------------

def ours(pid, text):
    """True if `pid` is alive and its command line contains `text` (a PID may be reused)."""
    from .server import command_line
    return bool(pid) and text in command_line(pid)


def kill(pid):
    try:
        os.kill(pid, signal.SIGTERM)
    except (ProcessLookupError, PermissionError):
        pass


def close_local(state, own_pid=None):
    """Close the tunnel and the watcher (not the VM)."""
    if SOCKET.exists():
        subprocess.run(["ssh", *client_options(), "-O", "exit", HOST], capture_output=True, timeout=15)
        SOCKET.unlink(missing_ok=True)
    tunnel = state.get("tunnel_pid")
    if ours(tunnel, "ssh"):
        kill(tunnel)
    watcher = state.get("watcher_pid")
    if watcher != (own_pid or os.getpid()) and ours(watcher, "local_tts.colab"):
        kill(watcher)


def allocate(config):
    """The VM's state after making sure session local-tts-s2 is up (created if missing)."""
    state = load()
    live = sessions()
    if state and state.get("session") not in live:
        close_local(state)  # The VM went away (stopped elsewhere or reclaimed): start over.
        state = {}
    if SESSION in live:
        if not state:
            state = {"session": SESSION, "gpu": live[SESSION], "allocated_at": time.time()}
            save(state)
        return state
    wanted = gpu(config)
    done = run(["new", "--gpu", wanted, "-s", SESSION], timeout=start_timeout(config), check=False)
    if done.returncode or SESSION not in sessions():
        output = (done.stdout + done.stderr).strip()
        reason = classify(output, Reason.NO_GPU)
        if reason == Reason.NO_GPU and (usage().get("balance") or 0) < 1:
            reason = Reason.UNITS
        raise ColabError(reason, output, gpu=wanted)
    state = {"session": SESSION, "gpu": wanted, "allocated_at": time.time(), "voices": {}}
    save(state)
    return state


def prepare_vm(config):
    """Send s2.cpp, check its CUDA libraries and fetch the model on the VM (each only once)."""
    if not EXECUTABLE.is_file():
        raise ColabError(Reason.NO_BINARY)
    have = vm(f"mkdir -p {REMOTE}/voices {REMOTE}/models && cd {REMOTE} && "
              "{ test -x s2 && echo s2; test -f models/provenance.json && echo model; } || true").split()
    if "s2" not in have:
        copy(EXECUTABLE, f"colab:{REMOTE}/s2.part")
        vm(f"chmod +x {REMOTE}/s2.part && mv {REMOTE}/s2.part {REMOTE}/s2")
    missing = vm(f"ldd {REMOTE}/s2 | grep 'not found' || true").strip()
    if missing:
        raise ColabError(Reason.CUDA_MISMATCH, missing)
    if "model" not in have:
        copy(FETCH, f"colab:{REMOTE}/fetch_s2.py")
        vm(f"python3 {REMOTE}/fetch_s2.py --directory {REMOTE}/models", timeout=900)


def server_command(config):
    options = config.get("server", {})
    command = [f"{REMOTE}/s2", "--model", f"{REMOTE}/models/s2-pro-q4_k_m.gguf",
               "--tokenizer", f"{REMOTE}/models/tokenizer.json",
               "--cuda", str(int(options.get("gpu_device", 0))),
               "--gpu-layers", str(int(options.get("gpu_layers", 36)))]
    threads = options.get("threads", 0)
    if threads:
        command += ["--threads", str(int(threads))]
    command += ["--server", "--host", "127.0.0.1", "--port", str(REMOTE_PORT),
                "--codec-follow-backend" if options.get("codec_gpu", True) else "--codec-cpu"]
    return command


def launch_server(config):
    """Start s2.cpp on the VM through `colab exec` unless it runs already."""
    if vm("pgrep -x s2 >/dev/null && echo running || true").strip():
        return
    script = ("import subprocess\n"
              f"log = open({REMOTE + '/server.log'!r}, 'ab')\n"
              f"subprocess.Popen({server_command(config)!r}, stdin=subprocess.DEVNULL, stdout=log, "
              f"stderr=subprocess.STDOUT, start_new_session=True, cwd={REMOTE!r})\n")
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as handle:
        handle.write(script)
    try:
        run(["exec", "-s", SESSION, "-f", handle.name], timeout=120)
    finally:
        Path(handle.name).unlink(missing_ok=True)


def answers(config):
    """True once s2.cpp answers HTTP through the tunnel (the local port opens with the tunnel)."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        opener.open(engines.url(config, "s2").rstrip("/") + "/", timeout=5).close()
    except urllib.error.HTTPError:
        return True
    except (OSError, ValueError):
        return False
    return True


def wait_ready(config, deadline):
    from .audio import Backend
    while not answers(config):
        if time.monotonic() > deadline:
            tail = vm(f"tail -5 {REMOTE}/server.log 2>/dev/null || true")
            raise ColabError(Reason.TIMEOUT, "s2.cpp did not answer: " + tail)
        time.sleep(2)
    probe = {k: v for k, v in config.items() if k != "voice"}
    with Backend(probe).synthesize("テスト。", live=False) as (_, chunks):
        if not b"".join(chunks):
            raise ColabError(Reason.TIMEOUT, "the first synthesis returned no audio")


def watching(state):
    return ours(state.get("watcher_pid"), "local_tts.colab")


def start_watcher(config, state):
    if watching(state):
        return state["watcher_pid"]
    FOLDER.mkdir(parents=True, exist_ok=True)
    with LOG.open("ab") as log:
        process = subprocess.Popen([sys.executable, "-m", "local_tts.colab", "watch",
                                    str(idle_seconds(config))],
                                   stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                                   start_new_session=True)
    return process.pid


def ready(config):
    """True when the VM, tunnel and watcher this tool started are all still there (local checks only)."""
    state = load()
    return bool(state.get("ready")) and master_pid() is not None and watching(state)


def start(config):
    """Bring up S2 on the Colab VM; returns {"remote": "colab", "gpu": ...}. Raises ColabError."""
    deadline = time.monotonic() + start_timeout(config)
    executable()
    state = allocate(config)
    try:
        touch()  # The watcher must not stop a VM that is still being prepared.
        state["tunnel_pid"] = open_tunnel(config)
        state["watcher_pid"] = start_watcher(config, state)
        state.setdefault("voices", {})
        save(state)
        prepare_vm(config)
        launch_server(config)
        wait_ready(config, deadline)
    except BaseException:
        # A VM that cannot serve would bill units until the watcher's idle timeout.
        try:
            stop()
        except ColabError:
            pass
        raise
    state["ready"] = True
    save(state)
    touch()
    return origin(state)


def origin(state):
    return {"remote": "colab", "gpu": state.get("gpu")}


def stop(own_pid=None):
    """Close the tunnel and watcher and stop the VM. Returns False when nothing was running."""
    state = load()
    if not state:
        return False
    close_local(state, own_pid)
    if SESSION in sessions():
        run(["stop", "-s", SESSION], timeout=120)
    STATE.unlink(missing_ok=True)
    return True


def status():
    """The VM this tool runs, with the account's compute-unit rate and balance; None without one."""
    state = load()
    try:
        live = sessions()
    except ColabError:
        live = {}
    if not state and SESSION not in live:
        return None
    allocated = state.get("allocated_at")
    return {"session": SESSION, "running": SESSION in live, "gpu": live.get(SESSION, state.get("gpu")),
            "minutes": round((time.time() - allocated) / 60, 1) if allocated else None,
            "idle_minutes": round((time.time() - last_used()) / 60, 1) if last_used() else None,
            "tunnel": master_pid() is not None, **usage()}


def voice_path(name):
    """The VM path of a voice's .s2voice, sent through the tunnel the first time it is used."""
    local = voices.s2_profile(name)
    remote = f"{REMOTE}/voices/{local.name}"
    state = load()
    sent = state.setdefault("voices", {})
    stamp = local.stat().st_mtime_ns
    if sent.get(local.name) != stamp:
        copy(local, f"colab:{remote}")
        state = load()
        state.setdefault("voices", {})[local.name] = stamp
        save(state)
    return remote


# --- idle watcher ------------------------------------------------------------------------------

def watch(idle, poll=30.):
    """Stop the VM once no request came for `idle` seconds; exit when another process owns it."""
    while True:
        time.sleep(poll)
        state = load()
        if not state or state.get("watcher_pid") != os.getpid():
            return
        if time.time() - last_used() >= idle:
            print(f"{time.strftime('%H:%M:%S')} idle for {idle / 60:.0f} min: stopping {SESSION}", flush=True)
            stop(own_pid=os.getpid())
            return


# --- building s2.cpp for Colab -----------------------------------------------------------------

def build(config, echo=print):
    """Build s2.cpp on a Colab VM for its CUDA and keep it as <home>/cache/colab/s2 (about 30 min)."""
    revision_file = voices.RUNTIME / "s2-source-revision.txt"
    try:
        info = json.loads(BUILD_INFO.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        info = {}
    revision = (revision_file.read_text(encoding="utf-8").strip() if revision_file.is_file()
                else info.get("s2cpp_revision", "main"))
    echo(f"Allocating a Colab {gpu(config)} ({SESSION})...")
    state = allocate(config)
    touch()
    state["tunnel_pid"] = open_tunnel(config)
    state["watcher_pid"] = start_watcher(config, state)
    save(state)
    source = "/content/s2.cpp"
    script = " && ".join([
        f"rm -rf {source}",
        f"git clone --quiet --recurse-submodules {S2_REPOSITORY} {source}",
        f"git -C {source} checkout --quiet {shlex.quote(revision)}",
        f"git -C {source} submodule update --quiet --init --recursive",
        f"cmake -S {source} -B {source}/build -DCMAKE_BUILD_TYPE=Release -DS2_CUDA=ON "
        f"-DS2_BUILD_SHARED_LIBRARIES=OFF -DCMAKE_CUDA_ARCHITECTURES='{CUDA_ARCHITECTURES}' >/dev/null",
        f"cmake --build {source}/build --parallel $(nproc) >/dev/null",
        f"mkdir -p {REMOTE} && cp {source}/build/s2 {REMOTE}/s2",
        "/usr/local/cuda/bin/nvcc --version | tail -2"])
    echo(f"Building s2.cpp {revision[:12]} for CUDA architectures {CUDA_ARCHITECTURES} (about 30 min)...")
    cuda = vm(script, timeout=3 * 3600)
    FOLDER.mkdir(parents=True, exist_ok=True)
    partial = EXECUTABLE.with_suffix(".part")
    copy(f"{REMOTE}/s2", partial)
    partial.chmod(0o755)
    os.replace(partial, EXECUTABLE)
    release = re.search(r"release ([\d.]+), (V[\d.]+)", cuda)
    BUILD_INFO.write_text(json.dumps({
        "s2cpp_revision": revision,
        "cuda": f"{release[1]} ({release[2]}, Colab runtime)" if release else cuda.strip(),
        "cuda_architectures": CUDA_ARCHITECTURES,
        "built_on": f"Colab {state.get('gpu')}, {time.strftime('%Y-%m-%d')}",
        "needs": "Colab's libcudart/libcublas/libcublasLt and libnccl (not bundled)"}, indent=2) + "\n",
        encoding="utf-8")
    touch()
    return EXECUTABLE


if __name__ == "__main__":
    if sys.argv[1:2] == ["watch"]:
        watch(float(sys.argv[2]))
