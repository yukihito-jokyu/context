#!/usr/bin/env node
// motion-diagram：アニメーションでわかる1枚の図（HTML）を作り、検査して、PNG・GIF・MP4・1ファイルのHTMLに書き出す。
//   node diagram.mjs init    <フォルダ> [--template clean] [--layout flow] [--size 16:9|1:1|4:5|9:16|1920x1080] [--static] [--title "題名"]
//   node diagram.mjs check   <フォルダ>
//   node diagram.mjs export  <フォルダ> [--png] [--gif] [--mp4] [--html] [--steps] [--scale 2] [--gif-width 960]
//   node diagram.mjs update  <フォルダ>                 実行系とテンプレートの CSS を配り直す（index.html は触らない）
//   node diagram.mjs catalog <作業フォルダ> [--template clean] [--sizes 16:9,1:1]   見本をその場で検査し、見本帳（template/<名前>/index.html）を画像に撮る
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SIZES = { '16:9': '1920x1080', '1:1': '1080x1080', '4:5': '1080x1350', '9:16': '1080x1920' };

class UserError extends Error {}
const fail = (msg) => { throw new UserError(msg); };
const log = (msg) => console.log(msg);
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const which = (cmd) => { const r = spawnSync('which', [cmd], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };

function parseArgs(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opt[k] = argv[++i];
      else opt[k] = true;
    } else pos.push(a);
  }
  return { pos, opt };
}

function figPaths(dir) {
  if (!dir) fail('図のフォルダを指定してください');
  const root = path.resolve(dir);
  return { root, index: path.join(root, 'index.html'), out: path.join(root, 'out'), name: path.basename(root) };
}

// ───────────────────────── init ─────────────────────────

function templateNames() {
  return fs.readdirSync(path.join(SKILL, 'template')).filter((n) => exists(path.join(SKILL, 'template', n, 'motion', 'kit.css')));
}
function templateDir(tpl) {
  const tdir = path.join(SKILL, 'template', tpl);
  if (!exists(path.join(tdir, 'motion', 'kit.css'))) fail(`テンプレート「${tpl}」がありません（${templateNames().join(', ')}）`);
  return tdir;
}
function layoutNames(tpl) {
  return fs.readdirSync(path.join(templateDir(tpl), 'layouts')).filter((n) => n.endsWith('.html')).map((n) => n.slice(0, -5));
}
function parseSize(arg) {
  const v = String(arg || '16:9');
  const size = SIZES[v] || (/^\d+x\d+$/.test(v) ? v : null);
  if (!size) fail(`--size は ${Object.keys(SIZES).join(' / ')} か 1920x1080 の形で指定してください`);
  return size;
}

// 動きの属性（時間で見た目が変わるもの）。--static ではこれを外して data-static を付ける
const MOTION_ATTRS = ['data-at', 'data-anim', 'data-delay', 'data-dur', 'data-ease', 'data-until', 'data-active', 'data-now', 'data-stagger', 'data-flow', 'data-flow-dots', 'data-flow-speed', 'data-focus'];
function toStatic(html) {
  let out = html;
  for (const a of MOTION_ATTRS) out = out.replace(new RegExp(`\\s${a}(="[^"]*")?(?=[\\s>/])`, 'g'), '');
  if (!/<main id="diagram"[^>]*\sdata-static/.test(out)) out = out.replace(/<main id="diagram"/, '<main id="diagram" data-static');
  return out;
}

// 見本（layouts/*.html）の読み込み先 → 図（index.html）での読み込み先
const LAYOUT_PATHS = [
  ['../../../runtime/diagram.css', 'diagram/diagram.css'],
  ['../../base/player.css', 'diagram/player.css'],
  ['../motion/kit.css', 'diagram/kit.css'],
  ['../../../runtime/diagram.js', 'diagram/diagram.js'],
];

function makeFigure(P, { tpl, layout, size, isStatic, title, force }) {
  const tdir = templateDir(tpl);
  const src = path.join(tdir, 'layouts', `${layout}.html`);
  if (!exists(src)) fail(`構図「${layout}」がありません（${layoutNames(tpl).join(', ')}）`);
  if (exists(P.index) && !force) fail(`${P.index} があります。作り直すなら --force を付けてください`);
  fs.mkdirSync(P.root, { recursive: true });
  copyRuntime(P, tpl);
  let html = fs.readFileSync(src, 'utf8');
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // 見本はテンプレートの中でそのまま開ける書き方（実行系・外枠・見た目を相対の場所で読む）。図では diagram/ から読む
  for (const [from, to] of LAYOUT_PATHS) html = html.replaceAll(`"${from}"`, `"${to}"`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<h1 class="dg-title">)[^<]*(<\/h1>)/, `$1${esc(title)}$2`)
    .replace(/(<main id="diagram"[^>]*\sdata-size=")[^"]*"/, `$1${size}"`);
  if (isStatic) html = toStatic(html);
  fs.writeFileSync(P.index, html);
  // 見本が使う画像（layouts/images/）を写す
  const imgs = path.join(tdir, 'layouts', 'images');
  if (html.includes('images/') && exists(imgs)) copyDir(imgs, path.join(P.root, 'images'));
}

function cmdInit(pos, opt) {
  const P = figPaths(pos[0]);
  const tpl = opt.template || 'clean';
  const layout = opt.layout || 'flow';
  const size = parseSize(opt.size);
  makeFigure(P, { tpl, layout, size, isStatic: !!opt.static, title: String(opt.title || '図の題名'), force: !!opt.force });
  log(`作りました: ${P.index}（テンプレート ${tpl}、構図 ${layout}、${size}${opt.static ? '、動かない図' : ''}）`);
  log(`見る: open "${P.index}"`);
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const n of fs.readdirSync(src)) {
    const a = path.join(src, n), b = path.join(dst, n);
    if (fs.statSync(a).isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}

function copyRuntime(P, tpl) {
  const dst = path.join(P.root, 'diagram');
  fs.mkdirSync(dst, { recursive: true });
  fs.copyFileSync(path.join(SKILL, 'runtime', 'diagram.js'), path.join(dst, 'diagram.js'));
  fs.copyFileSync(path.join(SKILL, 'runtime', 'diagram.css'), path.join(dst, 'diagram.css'));
  fs.copyFileSync(path.join(SKILL, 'template', 'base', 'player.css'), path.join(dst, 'player.css'));
  fs.copyFileSync(path.join(SKILL, 'template', tpl, 'motion', 'kit.css'), path.join(dst, 'kit.css'));
  // テンプレートの絵（kit.css から url("assets/…") で読む）
  const assets = path.join(SKILL, 'template', tpl, 'motion', 'assets');
  if (exists(assets)) copyDir(assets, path.join(dst, 'assets'));
}

function cmdUpdate(pos) {
  const P = figPaths(pos[0]);
  if (!exists(P.index)) fail(`${P.index} がありません`);
  const m = /<main id="diagram"[^>]*data-template="([^"]+)"/.exec(fs.readFileSync(P.index, 'utf8'));
  const tpl = m ? m[1] : 'clean';
  templateDir(tpl);
  copyRuntime(P, tpl);
  // 外枠の見た目（player.css）を読んでいない古い図に、読み込みを足す
  const html = fs.readFileSync(P.index, 'utf8');
  if (!html.includes('diagram/player.css')) {
    fs.writeFileSync(P.index, html.replace(/(<link rel="stylesheet" href="diagram\/diagram\.css">)/, '$1\n<link rel="stylesheet" href="diagram/player.css">'));
    log('index.html に diagram/player.css の読み込みを足しました');
  }
  log(`配り直しました: ${path.join(P.root, 'diagram')}（テンプレート ${tpl}）`);
}

// ───────────────────────── ブラウザ ─────────────────────────

function findChrome() {
  const env = process.env.CHROME_PATH;
  if (env && exists(env)) return env;
  const cands = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : [];
  for (const c of cands) if (exists(c)) return c;
  for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) { const p = which(c); if (p) return p; }
  return null;
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.seq = 0; this.pending = new Map(); this.handlers = new Set();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, method } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`)); else resolve(msg.result);
      } else this.handlers.forEach((h) => h(msg));
    });
    ws.addEventListener('close', () => { for (const p of this.pending.values()) p.reject(new Error('ブラウザとの接続が切れました')); this.pending.clear(); });
  }
  static connect(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.addEventListener('open', () => resolve(new CDP(ws)), { once: true });
      ws.addEventListener('error', () => reject(new Error('ブラウザに接続できません')), { once: true });
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject, method }));
  }
}

async function launchBrowser() {
  if (typeof WebSocket === 'undefined') fail('Node 22 以上が必要です（WebSocket）');
  const exe = findChrome();
  if (!exe) fail('Chrome / Chromium / Edge が見つかりません。CHROME_PATH で場所を指定してください');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'diagram-chrome-'));
  const proc = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${userDir}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--allow-file-access-from-files', '--force-color-profile=srgb', '--disable-extensions', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('ブラウザが起動しません:\n' + buf.slice(-800))), 30000);
    proc.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(timer); resolve(m[1]); } });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`ブラウザが終了しました（${code}）\n${buf.slice(-800)}`)); });
  });
  const cdp = await CDP.connect(wsUrl);
  return {
    cdp,
    async close() {
      try { await Promise.race([cdp.send('Browser.close'), new Promise((r) => setTimeout(r, 2000))]); } catch { /* noop */ }
      try { proc.kill(); } catch { /* noop */ }
      try { fs.rmSync(userDir, { recursive: true, force: true }); } catch { /* noop */ }
    },
  };
}

/** ページを人が見るのと同じ形で開く（check の操作の確認用） */
async function openPage(browser, url, width, height) {
  const { cdp } = browser;
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => cdp.send(m, p, sessionId);
  const errs = [];
  cdp.handlers.add((msg) => {
    if (msg.sessionId === sessionId && msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errs.push(`${(d.exception && d.exception.description) || d.text}`.split('\n')[0]);
    }
  });
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await s('Page.navigate', { url });
  const evaluate = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    evaluate,
    async waitFor(expr, ms = 15000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        try { if (await evaluate(`document.readyState === "complete" && !!(${expr})`)) return true; } catch { /* 遷移中 */ }
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    },
    async key(k) {
      const code = k.length === 1 ? 'Key' + k.toUpperCase() : k;
      await s('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code });
      await s('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code });
    },
    async shot(width, height) {
      await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await new Promise((r) => setTimeout(r, 300));
      const r = await s('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: true });
      return Buffer.from(r.data, 'base64');
    },
    errors: async () => errs.concat(await evaluate('window.__diagram ? window.__diagram.errors.slice() : []').catch(() => [])),
    close: () => cdp.send('Target.closeTarget', { targetId }).catch(() => {}),
  };
}

/** 図を書き出し用（?render=1）で開く。size が分かるまで仮の大きさで開き、分かったら合わせて開き直す */
async function openFigure(browser, P, scale = 1) {
  if (!exists(P.index)) fail(`${P.index} がありません（init で作ってください）`);
  const { cdp } = browser;
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => cdp.send(m, p, sessionId);
  const pageErrors = [];
  cdp.handlers.add((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      pageErrors.push(`${(d.exception && d.exception.description) || d.text}`.split('\n')[0] + (d.url ? ` (${path.basename(d.url)}:${d.lineNumber + 1})` : ''));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') pageErrors.push(`${msg.params.entry.text}${msg.params.entry.url ? ' ' + msg.params.entry.url : ''}`);
  });
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Log.enable');
  const evaluate = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const html = fs.readFileSync(P.index, 'utf8');
  const m = /(\d+)x(\d+)/.exec(P.size || '') || /data-size="(\d+)x(\d+)"/.exec(html);
  const W = m ? +m[1] : 1920, H = m ? +m[2] : 1080;
  await s('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: scale, mobile: false });
  await s('Page.navigate', { url: pathToFileURL(P.index).href + '?render=1' + (P.query || '') });
  const deadline = Date.now() + 30000;
  for (;;) {
    let ok = false;
    try { ok = await evaluate('document.readyState === "complete" && !!window.__diagram'); } catch { /* 遷移中 */ }
    if (ok) break;
    if (Date.now() > deadline) fail(`図を開けません（window.__diagram ができません）\n${pageErrors.join('\n')}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  await evaluate('window.__diagram.ready');
  const info = await evaluate('({ ok: !!window.__diagram.ok, W: window.__diagram.W, H: window.__diagram.H, total: window.__diagram.total, steps: window.__diagram.steps, static: window.__diagram.static, errors: window.__diagram.errors.slice() })');
  return {
    info, evaluate, pageErrors,
    seek: (f) => evaluate(`window.__diagram.seek(${f})`),
    stepEnd: (k) => evaluate(`window.__diagram.stepEnd(${k})`),
    close: () => cdp.send('Target.closeTarget', { targetId }).catch(() => {}),
    capture: async (format = 'png', quality = 92) => {
      const r = await s('Page.captureScreenshot', { format, quality: format === 'jpeg' ? quality : undefined, clip: { x: 0, y: 0, width: info.W, height: info.H, scale: 1 }, captureBeyondViewport: false });
      return Buffer.from(r.data, 'base64');
    },
  };
}

// ───────────────────────── check ─────────────────────────

// 今の画面で、はみ出し・文字の切れ・箱の重なりを調べる（ページの中で実行）
const INSPECT = `(() => {
  const root = document.getElementById('diagram');
  const R = root.getBoundingClientRect();
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const name = (el) => { const id = el.id ? '#' + el.id : ''; const c = el.classList && el.classList.length ? '.' + Array.from(el.classList).join('.') : ''; const t = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 16); return '<' + el.tagName.toLowerCase() + id + c + '>' + (t ? '「' + t + '」' : ''); };
  const out = [];
  const all = Array.from(root.querySelectorAll('*')).filter((el) => !el.closest('svg') || el.matches('svg.wires .wire, svg.wires .wire-head'));
  for (const el of all) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.left < R.left - 1 || r.top < R.top - 1 || r.right > R.right + 1 || r.bottom > R.bottom + 1) out.push('画面の外にはみ出しています: ' + name(el));
    if (!(el instanceof SVGElement) && getComputedStyle(el).overflow !== 'visible' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) out.push('文字が箱に収まっていません: ' + name(el));
  }
  const boxes = Array.from(root.querySelectorAll('.node, .wire-label, .tag, .dg-title, .big, .gate, .card, .tile, .thing > b, .thing > .sub, .term, .file, .folder-name, .group-label')).filter(shown);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.contains(b) || b.contains(a)) continue;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 2 && h > 2) out.push('重なっています: ' + name(a) + ' と ' + name(b));
  }
  return out;
})()`;

// CSS のアニメーション・transition の混入（フレームの関数で描く決まりを破る）
const CSS_MOTION = `(() => Array.from(document.querySelectorAll('#diagram, #diagram *')).filter((el) => {
  const cs = getComputedStyle(el);
  return (cs.animationName && cs.animationName !== 'none') || cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0);
}).map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + Array.from(el.classList).join('.') : '')))()`;

/** 人が開くのと同じ形で開き、帯・キー・修正の列が動くかを確かめる */
async function checkPlayer(browser, P, info) {
  const out = [];
  const pg = await openPage(browser, pathToFileURL(P.index).href + '?mode=step' + (P.query || ''), 1600, 1000);
  try {
    const ok = await pg.waitFor('window.__diagramPlayer');
    if (!ok) return ['再生の画面が起動しません（window.__diagramPlayer ができません）'];
    const st = () => pg.evaluate('({ mode: __diagramPlayer.mode, step: __diagramPlayer.step, bar: __diagramPlayer.bar, dots: __diagramPlayer.dots, editor: __diagramPlayer.editor, open: __diagramPlayer.editOpen, ins: __diagramPlayer.inspecting })');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const expect = async (what, cond) => { await wait(120); const v = await st(); if (!cond(v)) out.push(`再生の操作: ${what}（今 ${JSON.stringify(v)}）`); };
    const s0 = await st();
    if (!s0.editor) out.push('修正の列がありません');
    if (!s0.open) out.push('修正の列が最初から開いていません');
    if (!info.static) {
      if (!s0.bar) out.push('操作の帯がありません');
      if (s0.dots !== info.steps) out.push(`操作の帯の点が ${s0.dots} 個です（ステップは ${info.steps}）`);
      await expect('?mode=step で開くとステップ送りの0から', (v) => v.mode === 'step' && v.step === 0);
      await pg.key('ArrowRight'); await expect('→ で1へ進む', (v) => v.step === 1);
      await pg.key('ArrowLeft'); await expect('← で0へ戻る', (v) => v.step === 0);
      await pg.key('End'); await expect('End で最後へ', (v) => v.step === info.steps);
      await pg.key('p'); await expect('P で自動再生へ', (v) => v.mode === 'auto');
      await pg.key('p'); await expect('P でステップ送りへ', (v) => v.mode === 'step');
    } else if (s0.bar) out.push('動かない図に操作の帯が出ています');
    await pg.key('e'); await expect('E で修正の列を隠す', (v) => !v.open);
    await pg.key('i'); await expect('I で DOM選択を始め、列も開く', (v) => v.ins && v.open);
    await pg.key('Escape'); await expect('Esc で DOM選択をやめる', (v) => !v.ins);
    out.push(...(await pg.errors()).map((e) => '再生の画面のエラー: ' + e));
  } finally {
    await pg.close();
  }
  return out;
}

/** 1つの図を検査する（書き出し用の画面で各ステップを見たあと、人が見る画面で操作を確かめる） */
async function checkFigure(browser, P) {
  const problems = [];
  const page = await openFigure(browser, P);
  const { info } = page;
  try {
    problems.push(...info.errors, ...page.pageErrors.map((e) => 'ページのエラー: ' + e));
    if (!info.ok) problems.push('実行系が起動していません');
    const css = await page.evaluate(CSS_MOTION);
    if (css.length) problems.push('CSS の animation・transition は使わないでください（data-anim で動かす）: ' + [...new Set(css)].join(', '));
    const stops = info.static ? [{ label: '完成図', f: 0 }] : Array.from({ length: info.steps + 1 }, (_, k) => ({ label: k === 0 ? 'ステップ0（最初）' : `ステップ${k}`, k }));
    const seen = new Set();
    for (const st of stops) {
      await page.seek(st.f != null ? st.f : await page.stepEnd(st.k));
      for (const p of await page.evaluate(INSPECT)) {
        if (seen.has(p)) continue;
        seen.add(p);
        problems.push(`${st.label}: ${p}`);
      }
    }
    await page.seek(info.static ? 0 : info.total - 1);
    const png = await page.capture('png');
    // 描いている間に出たエラー（Diagram.custom の例外など）
    for (const e of await page.evaluate('window.__diagram.errors.slice()')) if (!info.errors.includes(e)) problems.push(e);
    problems.push(...(await checkPlayer(browser, P, info)));
    return { info, problems, png };
  } finally {
    await page.close();
  }
}

const describeInfo = (info) => `${info.W}x${info.H}、${info.static ? '動かない図' : `${info.steps}ステップ、${(info.total / 30).toFixed(1)}秒`}`;

async function cmdCheck(pos) {
  const P = figPaths(pos[0]);
  const browser = await launchBrowser();
  let res;
  try {
    res = await checkFigure(browser, P);
  } finally {
    await browser.close();
  }
  log(`${P.index}：${describeInfo(res.info)}`);
  if (res.problems.length) {
    log(`エラー ${res.problems.length}件`);
    res.problems.forEach((p) => log('  - ' + p));
    process.exitCode = 1;
  } else log('エラー 0件');
}

// ───────────────────────── catalog ─────────────────────────
// テンプレートの見本（layouts/*.html）を、その場で指定の大きさにして検査し、見本帳（template/<名前>/index.html）を撮る。
// 部品の見本（parts）は最初の大きさだけ。見本帳に載っていない見本があればエラーにする。

async function cmdCatalog(pos, opt) {
  if (!pos[0]) fail('見本帳の画像を置く作業フォルダを指定してください（スキルの外に）');
  const dir = path.resolve(pos[0]);
  const tpl = opt.template || 'clean';
  const tdir = templateDir(tpl);
  const sizes = String(opt.sizes || '16:9,1:1,9:16').split(',').map((v) => v.trim()).filter(Boolean).map(parseSize);
  const layouts = layoutNames(tpl).sort((x, y) => (x === 'parts') - (y === 'parts'));
  const book = path.join(tdir, 'index.html');
  const problems = [];
  if (!exists(book)) problems.push(`見本帳 ${book} がありません`);
  else {
    const listed = [...fs.readFileSync(book, 'utf8').matchAll(/\bid:\s*'([^']+)'/g)].map((m) => m[1]);
    for (const l of layouts) if (!listed.includes(l)) problems.push(`見本帳（index.html の LAYOUTS）に「${l}」がありません`);
    for (const l of listed) if (!layouts.includes(l)) problems.push(`見本帳（index.html の LAYOUTS）の「${l}」に当たる layouts/${l}.html がありません`);
  }
  fs.mkdirSync(dir, { recursive: true });
  let bad = 0;
  const browser = await launchBrowser();
  try {
    for (const layout of layouts) {
      for (const size of layout === 'parts' ? sizes.slice(0, 1) : sizes) {
        const P = { root: path.join(tdir, 'layouts'), index: path.join(tdir, 'layouts', `${layout}.html`), size, query: `&size=${size}` };
        const res = await checkFigure(browser, P);
        if (res.problems.length) bad++;
        log(`${layout} ${size}：${describeInfo(res.info)}、エラー ${res.problems.length}件`);
        res.problems.forEach((p) => log('  - ' + p));
      }
    }
    if (exists(book)) {
      const pg = await openPage(browser, pathToFileURL(book).href, 1440, 900);
      try {
        await pg.waitFor('window.__catalogReady === true', 60000);
        const hgt = await pg.evaluate('document.documentElement.scrollHeight');
        fs.writeFileSync(path.join(dir, 'catalog.png'), await pg.shot(1440, hgt));
      } finally {
        await pg.close();
      }
    }
  } finally {
    await browser.close();
  }
  problems.forEach((p) => log('  - ' + p));
  log(`見本帳: ${book}`);
  if (exists(path.join(dir, 'catalog.png'))) log(`見本帳の画像: ${path.join(dir, 'catalog.png')}`);
  log(bad || problems.length ? `エラーのある見本: ${bad}個${problems.length ? `、見本帳のエラー ${problems.length}件` : ''}` : 'すべての見本でエラー 0件');
  if (bad || problems.length) process.exitCode = 1;
}

// ───────────────────────── export ─────────────────────────

function inlineHtml(P) {
  let html = fs.readFileSync(P.index, 'utf8');
  const read = (rel) => {
    const file = path.resolve(P.root, rel);
    if (!exists(file)) fail(`${rel} がありません`);
    return fs.readFileSync(file, 'utf8');
  };
  const MIME0 = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
  const inlineUrls = (css, dir) => css.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/g, (all, u) => {
    const mime = MIME0[path.extname(u).toLowerCase()];
    const file = path.resolve(dir, u);
    if (/^(data|https?):/i.test(u) || !mime || !exists(file)) return all;
    return `url("data:${mime};base64,${fs.readFileSync(file).toString('base64')}")`;
  });
  html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/g, (all, href) => (/^[a-z]+:/i.test(href) ? all : `<style>\n${inlineUrls(read(href), path.dirname(path.resolve(P.root, href)))}\n</style>`));
  html = html.replace(/<main id="diagram"/, '<main id="diagram" data-bundled');
  html = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (all, src) => (/^[a-z]+:/i.test(src) ? all : `<script>\n${read(src).replace(/<\/script/gi, '<\\/script')}\n</script>`));
  const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  html = html.replace(/(<img\b[^>]*\bsrc=")([^"]+)(")/g, (all, a, src, b) => {
    const mime = MIME[path.extname(src).toLowerCase()];
    if (/^[a-z]+:/i.test(src) || !mime) return all;
    return a + `data:${mime};base64,` + fs.readFileSync(path.resolve(P.root, src)).toString('base64') + b;
  });
  return html;
}

function ffmpeg(args, what) {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) fail(`${what}に失敗しました（ffmpeg）:\n${(r.stderr || '').slice(-1500)}`);
}

async function cmdExport(pos, opt) {
  const P = figPaths(pos[0]);
  let want = ['png', 'gif', 'mp4', 'html'].filter((k) => opt[k]);
  const all = !want.length;
  if (all) want = ['png', 'gif', 'mp4', 'html'];
  const scale = Number(opt.scale || 1);
  fs.mkdirSync(P.out, { recursive: true });
  const browser = await launchBrowser();
  const made = [];
  try {
    const page = await openFigure(browser, P, scale);
    const { info } = page;
    const errs = [...info.errors, ...page.pageErrors];
    if (errs.length) fail('図にエラーがあります。check で直してから書き出してください:\n  ' + errs.join('\n  '));
    if (info.static && (want.includes('gif') || want.includes('mp4'))) {
      if (!all) fail('動かない図は GIF・MP4 に書き出せません（--png か --html）');
      want = want.filter((k) => k !== 'gif' && k !== 'mp4');
    }
    if (want.includes('png')) {
      await page.seek(info.static ? 0 : info.total - 1);
      const file = path.join(P.out, `${P.name}.png`);
      fs.writeFileSync(file, await page.capture('png'));
      made.push(file);
      if (opt.steps && !info.static) {
        const dir = path.join(P.out, 'steps');
        fs.mkdirSync(dir, { recursive: true });
        for (let k = 0; k <= info.steps; k++) {
          await page.seek(await page.stepEnd(k));
          fs.writeFileSync(path.join(dir, `step-${k}.png`), await page.capture('png'));
        }
        made.push(dir + '/step-0〜' + info.steps + '.png');
      }
    }
    if (want.includes('gif') || want.includes('mp4')) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diagram-frames-'));
      try {
        log(`コマ撮り: ${info.total}フレーム（${(info.total / 30).toFixed(1)}秒）`);
        for (let f = 0; f < info.total; f++) {
          await page.seek(f);
          fs.writeFileSync(path.join(tmp, `${String(f).padStart(5, '0')}.png`), await page.capture('png'));
        }
        if (!which('ffmpeg')) fail('ffmpeg が見つかりません（brew install ffmpeg）');
        const input = ['-framerate', '30', '-i', path.join(tmp, '%05d.png')];
        if (want.includes('mp4')) {
          const file = path.join(P.out, `${P.name}.mp4`);
          ffmpeg([...input, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], 'MP4 の書き出し');
          made.push(file);
        }
        if (want.includes('gif')) {
          const file = path.join(P.out, `${P.name}.gif`);
          const gw = Number(opt['gif-width'] || Math.min(960, info.W));
          ffmpeg([...input, '-vf', `fps=15,scale=${gw}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, '-loop', '0', file], 'GIF の書き出し');
          made.push(file);
        }
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
  } finally {
    await browser.close();
  }
  if (want.includes('html')) {
    const file = path.join(P.out, `${P.name}.html`);
    fs.writeFileSync(file, inlineHtml(P));
    made.push(file);
  }
  log('書き出しました:');
  made.forEach((f) => log('  ' + f));
}

// ───────────────────────── main ─────────────────────────

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, opt } = parseArgs(rest);
  if (cmd === 'init') cmdInit(pos, opt);
  else if (cmd === 'check') await cmdCheck(pos, opt);
  else if (cmd === 'export') await cmdExport(pos, opt);
  else if (cmd === 'update') cmdUpdate(pos, opt);
  else if (cmd === 'catalog') await cmdCatalog(pos, opt);
  else {
    log('使い方:\n  diagram.mjs init <フォルダ> [--template clean] [--layout flow] [--size 16:9|1:1|4:5|9:16|WxH] [--static] [--title 題名] [--force]\n  diagram.mjs check <フォルダ>\n  diagram.mjs export <フォルダ> [--png] [--gif] [--mp4] [--html] [--steps] [--scale 2] [--gif-width 960]\n  diagram.mjs update <フォルダ>\n  diagram.mjs catalog <作業フォルダ> [--template clean] [--sizes 16:9,1:1]');
    if (cmd && cmd !== 'help') process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e instanceof UserError ? 'エラー: ' + e.message : e);
  process.exit(1);
});
