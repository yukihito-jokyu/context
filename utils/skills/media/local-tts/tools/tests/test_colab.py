"""S2 on a Colab VM and the switch to the fallback engine, against a fake `colab`, `ssh` and `scp`
on PATH and fake engine servers on loopback ports."""
import _isolated_home  # noqa: F401  (must come before local_tts)

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import threading
import time
import unittest

from typer.testing import CliRunner

from local_tts import colab, voices
from local_tts.cli import app

FAKE = r'''#!PYTHON
import json, os, sys
from pathlib import Path
state = Path(os.environ["FAKE_COLAB"])
name, args = Path(sys.argv[0]).name, sys.argv[1:]
with (state / "calls.jsonl").open("a") as log:
    log.write(json.dumps([name, *args]) + "\n")
def read(key, default=""):
    path = state / key
    return path.read_text() if path.exists() else default
sessions = json.loads(read("sessions.json", "{}"))
def save():
    (state / "sessions.json").write_text(json.dumps(sessions))
if name == "colab":
    command = args[0]
    if read("auth"):
        sys.exit(print("Error: please log in again (invalid_grant)", file=sys.stderr) or 1)
    if command == "sessions":
        for key, hardware in sessions.items():
            print(f"[{key}] gpu-xyz | Hardware: {hardware} | Shape: Standard | Variant: GPU")
    elif command == "new":
        if read("new_error"):
            sys.exit(print(read("new_error"), file=sys.stderr) or 1)
        sessions[args[args.index("-s") + 1]] = args[args.index("--gpu") + 1]
        save()
    elif command == "stop":
        if sessions.pop(args[args.index("-s") + 1], None) is None:
            sys.exit(print("Session not found.", file=sys.stderr) or 1)
        save()
        (state / "server").unlink(missing_ok=True)
    elif command == "usage":
        print(f"Current balance: {read('balance', '500.0')} compute units\nUsage rate: 2.81/hr")
    elif command == "exec":
        (state / "server").write_text("on")
elif name == "ssh":
    if "-O" in args:
        socket = Path([a for a in args if a.startswith("ControlPath=")][0].split("=", 1)[1])
        if args[args.index("-O") + 1] == "check":
            sys.exit(0 if socket.exists() and not print(f"Master running (pid={os.getpid()})") else 255)
        socket.unlink(missing_ok=True)
    elif "-f" in args:
        if read("ssh_error"):
            sys.exit(print(read("ssh_error"), file=sys.stderr) or 255)
        Path([a for a in args if a.startswith("ControlPath=")][0].split("=", 1)[1]).write_text("")
    else:
        command = args[-1]
        if "test -x s2" in command:
            print("s2" if read("vm_s2") else "", "model" if read("vm_model") else "")
        elif "chmod +x" in command:
            (state / "vm_s2").write_text("1")
        elif "fetch_s2.py" in command:
            (state / "vm_model").write_text("1")
        elif "ldd" in command:
            print(read("ldd"))
        elif "pgrep" in command:
            print("running" if read("server") else "")
'''


class FakeEngine:
    """A loopback server speaking the /generate contract; records each request body."""

    def __init__(self):
        self.bodies = []
        owner = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                self.send_response(404)
                self.end_headers()

            def do_POST(self):
                owner.bodies.append(self.rfile.read(int(self.headers["Content-Length"])).decode())
                pcm = b"\x10\x00" * 1600
                self.send_response(200)
                for key, value in (("X-Audio-Encoding", "pcm_s16le"), ("X-Audio-Sample-Rate", "16000"),
                                   ("X-Audio-Channels", "1"), ("Content-Length", str(len(pcm)))):
                    self.send_header(key, value)
                self.end_headers()
                self.wfile.write(pcm)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class ColabTests(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder, ignore_errors=True)
        self.state = self.folder / "fake"
        self.state.mkdir()
        self.bin = self.folder / "bin"
        self.bin.mkdir()
        for name in ("colab", "ssh", "scp"):
            path = self.bin / name
            path.write_text(FAKE.replace("PYTHON", sys.executable))
            path.chmod(0o755)
        environ = {"FAKE_COLAB": str(self.state), "PATH": f"{self.bin}{os.pathsep}/usr/bin{os.pathsep}/bin"}
        saved = {key: os.environ.get(key) for key in environ}
        os.environ.update(environ)
        self.addCleanup(lambda: [os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
                                 for k, v in saved.items()])
        self.s2, self.qwen = FakeEngine(), FakeEngine()
        self.addCleanup(self.s2.close)
        self.addCleanup(self.qwen.close)
        colab.FOLDER.mkdir(parents=True, exist_ok=True)
        colab.EXECUTABLE.write_bytes(b"s2")
        self.addCleanup(self.clean_home)
        voices.VOICES.mkdir(parents=True, exist_ok=True)
        (voices.VOICES / "narr.wav").write_bytes(b"")
        (voices.VOICES / "narr.json").write_text('{"transcript": "x"}', encoding="utf-8")
        voices.s2_folder().mkdir(parents=True, exist_ok=True)
        (voices.s2_folder() / "narr.s2voice").write_bytes(b"voice")
        self.config = self.folder / "config.toml"
        self.config.write_text(
            f'engine = "s2"\nfallback = "qwen3-tts"\nvoice = "narr"\nloudness = 0\nurl = "{self.s2.url}"\n'
            f'[engines.s2]\nremote = "colab"\ngpu = "L4"\nstart_timeout = 30\n'
            f'[engines.qwen3-tts]\nurl = "{self.qwen.url}"\n', encoding="utf-8")
        self.ssml = self.folder / "talk.ssml"
        self.ssml.write_text('<speak version="1.1" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ja-JP">こんにちは。<break time="100ms"/>'
                             'さようなら。</speak>', encoding="utf-8")
        self.runner = CliRunner()

    def clean_home(self):
        colab.stop()  # Also ends the detached watcher a start left behind.
        shutil.rmtree(colab.FOLDER, ignore_errors=True)
        for path in (voices.VOICES / "narr.wav", voices.VOICES / "narr.json",
                     voices.s2_folder() / "narr.s2voice"):
            path.unlink(missing_ok=True)

    def calls(self, *prefix):
        lines = (self.state / "calls.jsonl").read_text().splitlines() if (self.state / "calls.jsonl").exists() else []
        return [c for c in map(json.loads, lines) if c[:len(prefix)] == list(prefix)]

    def invoke(self, *args):
        return self.runner.invoke(app, ["--config", str(self.config), *args])

    def speak(self, *extra, output="out.wav"):
        result = self.invoke("speak", str(self.ssml), "--output", str(self.folder / output), *extra)
        lines = result.stdout[result.stdout.index("{"):] if "{" in result.stdout else "{}"
        return result, json.loads(lines)

    def config_dict(self):
        import tomllib
        from local_tts import engines
        return engines.select(tomllib.loads(self.config.read_text(encoding="utf-8")))

    def test_speak_runs_on_colab_and_records_where(self):
        result, report = self.speak()
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertEqual({k: report[k] for k in ("engine", "remote", "gpu")},
                         {"engine": "s2", "remote": "colab", "gpu": "L4"})
        timing = json.loads((self.folder / "out.json").read_text(encoding="utf-8"))
        self.assertEqual((timing["engine"], timing["remote"], timing["gpu"]), ("s2", "colab", "L4"))
        self.assertNotIn("fallback_reason", timing)
        # The voice went to the VM once and requests name its VM path, not the local one.
        self.assertIn("/content/local-tts/voices/narr.s2voice", self.s2.bodies[-1])
        # Nobody listens to speak, so the VM decodes once per sentence (1.57x, not 2.05x, on an L4).
        self.assertIn('"stream_decode_stride_frames": 256', self.s2.bodies[-1])
        self.assertEqual(len([c for c in self.calls("scp") if any("narr.s2voice" in a for a in c)]), 1)
        self.assertEqual(self.qwen.bodies, [])
        self.assertEqual(len(self.calls("colab", "new")), 1)
        self.assertEqual(len(self.calls("colab", "exec")), 1)

    def test_start_twice_keeps_one_vm_and_stop_twice_is_harmless(self):
        config = self.config_dict()
        self.assertEqual(colab.start(config), {"remote": "colab", "gpu": "L4"})
        self.assertEqual(colab.start(config), {"remote": "colab", "gpu": "L4"})
        self.assertEqual(len(self.calls("colab", "new")), 1)
        self.assertEqual(len(self.calls("colab", "exec")), 1)  # The server was already running.
        self.assertEqual(len(self.calls("scp")), 2)  # s2 and fetch_s2.py, once each.
        self.assertTrue(colab.stop())
        self.assertFalse(colab.stop())
        self.assertEqual(len(self.calls("colab", "stop")), 1)
        self.assertFalse(colab.STATE.exists())
        self.assertFalse(colab.SOCKET.exists())
        self.assertEqual(json.loads((self.state / "sessions.json").read_text()), {})

    def test_stale_session_file_is_replaced_by_a_new_vm(self):
        colab.save({"session": colab.SESSION, "gpu": "L4", "allocated_at": 0, "ready": True,
                    "voices": {"narr.s2voice": 1}})
        colab.start(self.config_dict())
        self.assertEqual(len(self.calls("colab", "new")), 1)
        state = colab.load()
        self.assertGreater(state["allocated_at"], 0)
        self.assertEqual(state["voices"], {})

    def test_server_status_shows_the_vm_and_stop_releases_it(self):
        colab.start(self.config_dict())
        result = self.invoke("server", "status", "--engine", "s2")
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertIn("s2: " + self.s2.url + ": listening, on Colab", result.output)
        self.assertIn("Colab VM local-tts-s2: L4, running", result.output)
        self.assertIn("2.81 units/h", result.output)
        result = self.invoke("server", "stop")
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertNotIn(colab.SESSION, json.loads((self.state / "sessions.json").read_text()))

    def test_each_failure_falls_back_with_its_reason(self):
        cases = {
            "no_cli": lambda: (self.bin / "colab").unlink(),
            "auth": lambda: (self.state / "auth").write_text("1"),
            "no_gpu": lambda: (self.state / "new_error").write_text("Allocation refused (precondition failed)."),
            "units": lambda: ((self.state / "new_error").write_text("Allocation refused."),
                              (self.state / "balance").write_text("0.0")),
            "cuda_mismatch": lambda: (self.state / "ldd").write_text("libcublas.so.14 => not found"),
            "no_binary": lambda: colab.EXECUTABLE.unlink(),
            "ssh": lambda: (self.state / "ssh_error").write_text("Permission denied (publickey)."),
        }
        for reason, breaks in cases.items():
            with self.subTest(reason):
                self.clean_home()
                colab.FOLDER.mkdir(parents=True, exist_ok=True)
                colab.EXECUTABLE.write_bytes(b"s2")
                (voices.VOICES / "narr.wav").write_bytes(b"")
                (voices.VOICES / "narr.json").write_text('{"transcript": "x"}', encoding="utf-8")
                (voices.s2_folder() / "narr.s2voice").write_bytes(b"voice")
                for name in ("auth", "new_error", "balance", "ldd", "ssh_error", "sessions.json"):
                    (self.state / name).unlink(missing_ok=True)
                (self.bin / "colab").write_text(FAKE.replace("PYTHON", sys.executable))
                (self.bin / "colab").chmod(0o755)
                breaks()
                result, report = self.speak("--force")
                self.assertEqual(result.exit_code, 0, result.output)
                self.assertEqual((report["engine"], report["fallback_reason"]), ("qwen3-tts", reason))
                self.assertIn(f"[{reason}]", result.stderr)
                timing = json.loads((self.folder / "out.json").read_text(encoding="utf-8"))
                self.assertEqual((timing["engine"], timing["fallback_reason"]), ("qwen3-tts", reason))
                self.assertNotIn("remote", timing)
                self.assertIn('name="voice"\r\n\r\nnarr', self.qwen.bodies[-1])  # The same voice.

    def test_a_vm_that_cannot_serve_is_released_when_falling_back(self):
        (self.state / "ldd").write_text("libcublas.so.14 => not found")
        result, report = self.speak()
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertEqual(report["fallback_reason"], "cuda_mismatch")
        self.assertNotIn(colab.SESSION, json.loads((self.state / "sessions.json").read_text()))
        self.assertFalse(colab.STATE.exists())

    def test_explicit_engine_does_not_fall_back(self):
        (self.bin / "colab").unlink()
        result, _ = self.speak("--engine", "s2")
        self.assertEqual(result.exit_code, 2)
        self.assertIn("colab command is not installed", result.stderr)
        self.assertEqual(self.qwen.bodies, [])

    def test_qwen3_engine_leaves_colab_alone(self):
        result, report = self.speak("--engine", "qwen3-tts")
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertEqual(report["engine"], "qwen3-tts")
        self.assertEqual(self.calls("colab"), [])

    def test_redo_keeps_the_engine_of_the_timing_json(self):
        (self.bin / "colab").unlink()
        result, report = self.speak()
        self.assertEqual(report["engine"], "qwen3-tts")
        (self.bin / "colab").write_text(FAKE.replace("PYTHON", sys.executable))
        (self.bin / "colab").chmod(0o755)  # Colab works again, but redo must not switch to S2.
        before = len(self.qwen.bodies)
        result = self.invoke("redo", str(self.ssml), "--segments", "1", "--output", str(self.folder / "out.wav"))
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertEqual(json.loads(result.stdout)["engine"], "qwen3-tts")
        self.assertEqual(len(self.qwen.bodies), before + 1)
        self.assertEqual(self.calls("colab"), [])

    def test_redo_of_a_colab_wav_does_not_fall_back(self):
        result, report = self.speak()
        self.assertEqual(report["engine"], "s2")
        colab.stop()
        (self.bin / "colab").unlink()
        result = self.invoke("redo", str(self.ssml), "--segments", "1", "--output", str(self.folder / "out.wav"))
        self.assertEqual(result.exit_code, 2)
        self.assertIn("colab command is not installed", result.stderr)
        self.assertEqual(self.qwen.bodies, [])

    def test_watcher_stops_the_vm_after_the_idle_time(self):
        colab.start(self.config_dict())
        state = colab.load()
        state["watcher_pid"] = os.getpid()  # This test plays the watcher.
        colab.save(state)
        os.utime(colab.LAST_USED, (time.time() - 120, time.time() - 120))
        colab.watch(idle=60, poll=0)
        self.assertFalse(colab.STATE.exists())
        self.assertEqual(json.loads((self.state / "sessions.json").read_text()), {})

    def test_watcher_keeps_a_vm_in_use(self):
        colab.start(self.config_dict())
        state = colab.load()
        state["watcher_pid"] = os.getpid()
        colab.save(state)
        stopper = threading.Timer(.3, lambda: colab.save({**colab.load(), "watcher_pid": -1}))
        stopper.start()
        colab.watch(idle=60, poll=.1)  # Returns once another process owns the VM.
        self.assertTrue(colab.STATE.exists())
        self.assertIn(colab.SESSION, json.loads((self.state / "sessions.json").read_text()))


if __name__ == "__main__":
    unittest.main()
