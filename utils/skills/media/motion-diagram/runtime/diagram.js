/* motion-diagram 実行系
 * 1枚の図を「ステップ」で組み立てる。見た目は今のフレームだけから決める（CSS の transition・@keyframes・タイマーは使わない）。
 * 自動再生（開くと1回流れて完成図で止まる）と、ステップ送り（クリック・→で1つずつ）を同じ描き方で動かす。
 * 書き出し用に ?render=1 で開くと再生せず、window.__diagram.seek(frame) で任意のフレームを描く。
 * 図のフォルダの index.html を開いたときは、左右に修正の列を出す（書き出した1ファイルの HTML では出さない）。
 */
(() => {
  'use strict';
  const FPS = 30;
  const LEAD = 12; // 最初のステップの前の間（フレーム）
  const errors = [];
  const api = { errors, ready: Promise.resolve() };
  window.__diagram = api;

  // 自由な動き：index.html の <script> で Diagram.custom((d) => { 準備; return (frame) => { 毎フレーム }; }) と書く
  const customs = [];
  window.Diagram = { custom: (setup) => { customs.push({ setup }); } };

  const root = document.getElementById('diagram');
  if (!root) { errors.push('<main id="diagram"> がありません'); return; }

  const q = new URLSearchParams(location.search);
  const RENDER = q.has('render');
  const BUNDLED = root.hasAttribute('data-bundled');
  document.documentElement.classList.toggle('dg-render', RENDER);

  // ?size=WxH で大きさを差し替える（テンプレートの見本帳が、同じ見本を別の大きさで見せるため）
  if (/^\d+x\d+$/.test(q.get('size') || '')) root.dataset.size = q.get('size');
  const sizeMatch = /^(\d+)x(\d+)$/.exec(root.dataset.size || '1920x1080');
  if (!sizeMatch) errors.push(`data-size="${root.dataset.size}" は 1920x1080 の形で書いてください`);
  const W = sizeMatch ? +sizeMatch[1] : 1920;
  const H = sizeMatch ? +sizeMatch[2] : 1080;
  root.style.width = W + 'px';
  root.style.height = H + 'px';
  root.dataset.shape = W / H > 1.2 ? 'wide' : W / H < 0.85 ? 'tall' : 'square'; // .flow・.split の向きに使う

  const num = (v, d) => (v == null || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const fmt = (v) => Math.round(v * 10) / 10;
  const STEP = num(root.dataset.stepFrames, 45); // 自動再生での1ステップの長さ
  const END = num(root.dataset.endHold, 60);     // 完成図で止まる長さ（GIF・MP4）

  // ───── 動きの道具 ─────
  function springCurve(t, c) {
    const { mass, damping, stiffness } = c;
    const w0 = Math.sqrt(stiffness / mass);
    const zeta = damping / (2 * Math.sqrt(stiffness * mass));
    if (t <= 0) return 0;
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
    }
    if (zeta === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    const r = Math.sqrt(zeta * zeta - 1);
    const r1 = -w0 * (zeta - r), r2 = -w0 * (zeta + r);
    return 1 + (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r1 - r2);
  }
  const EASE = {
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    'in-out': (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    linear: (t) => t,
  };
  function interpolate(x, input, output, ease) {
    let i = 1;
    while (i < input.length - 1 && x > input[i]) i++;
    const x0 = input[i - 1], x1 = input[i];
    const t = x1 === x0 ? (x < x0 ? 0 : 1) : clamp((x - x0) / (x1 - x0));
    return output[i - 1] + (ease || EASE.linear)(t) * (output[i] - output[i - 1]);
  }
  function random(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const SPRINGS = {
    up: { damping: 18, mass: 0.7, stiffness: 100 },
    down: { damping: 18, mass: 0.7, stiffness: 100 },
    left: { damping: 18, mass: 0.7, stiffness: 100 },
    right: { damping: 18, mass: 0.7, stiffness: 100 },
    fade: { damping: 30, mass: 1, stiffness: 100 },
    scale: { damping: 16, mass: 0.7, stiffness: 110 },
    pop: { damping: 9, mass: 0.6, stiffness: 120 },
  };
  const TWEENS = ['draw', 'wipe', 'wipe-left', 'grow', 'grow-y', 'count'];
  const ANIMS = [...Object.keys(SPRINGS), ...TWEENS];

  const desc = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = el.classList.length ? '.' + Array.from(el.classList).join('.') : '';
    const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    return `<${el.tagName.toLowerCase()}${id}${cls}>${text ? '「' + text + '」' : ''}`;
  };
  const stepNum = (v, el, attr) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) { errors.push(`${desc(el)} の ${attr}="${v}" は1以上の整数にしてください`); return 1; }
    return n;
  };
  /** "2"（2から最後まで）・"2..4"（4の前まで）・"..3"・""（既定の始まりから最後まで）を {from, to} に */
  function parseRange(v, el, attr, defFrom) {
    const s = String(v || '').trim();
    if (!s) return { from: defFrom, to: Infinity };
    const m = /^(\d*)(?:\.\.(\d*))?$/.exec(s);
    if (!m || (!m[1] && !m[2])) { errors.push(`${desc(el)} の ${attr}="${v}" は "2"・"2..4"・"..3" の形にしてください`); return null; }
    return { from: m[1] ? Number(m[1]) : 1, to: m[2] ? Number(m[2]) : Infinity };
  }
  const isGeom = (el) => el instanceof SVGGeometryElement;
  const SVGNS = 'http://www.w3.org/2000/svg';

  // ───── コード：行に分け、data-focus で行を強調する ─────
  // <pre class="code" data-focus="2:1-3 4:5 6:">…</pre>：ステップ2で1〜3行目、4で5行目、6で強調なし。「3-4」のように番号なしなら最初から
  const codes = Array.from(root.querySelectorAll('pre.code')).map((pre) => {
    const host = pre.querySelector('code') || pre;
    const src = host.innerHTML.replace(/^\n/, '').replace(/\s+$/, '');
    const lines = src.split('\n');
    host.innerHTML = lines.map((l) => `<span class="ln">${l || ' '}</span>`).join('');
    const spans = Array.from(host.querySelectorAll(':scope > .ln'));
    const focus = [];
    for (const part of (pre.dataset.focus || '').trim().split(/\s+/).filter(Boolean)) {
      const m = /^(?:(\d+):)?([\d,\-]*)$/.exec(part);
      if (!m) { errors.push(`${desc(pre)} の data-focus の「${part}」は「ステップ:行」（例 2:1-3,5）の形にしてください`); continue; }
      const set = new Set();
      for (const r of m[2].split(',').filter(Boolean)) {
        const [a, b] = r.split('-').map(Number);
        for (let k = a; k <= (b || a); k++) {
          if (k < 1 || k > spans.length) errors.push(`${desc(pre)} の data-focus の ${k}行目はありません（${spans.length}行）`);
          set.add(k - 1);
        }
      }
      focus.push({ step: m[1] ? Number(m[1]) : 0, set });
    }
    focus.sort((a, b) => a.step - b.step);
    return { pre, spans, focus };
  });

  // ───── 表（.matrix）：縦長の図で行をカードにするとき、各欄の前に列の見出しを出す（data-h） ─────
  root.querySelectorAll('table.matrix').forEach((t) => {
    const heads = Array.from(t.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach((tr) => Array.from(tr.children).forEach((td, i) => { if (heads[i] && !td.dataset.h) td.dataset.h = heads[i]; }));
  });

  // ───── 要素を読む ─────
  const recs = [];
  function addRec(el, at, anims, delay, extra) {
    const easeName = el.dataset.ease || 'out';
    if (!EASE[easeName]) errors.push(`${desc(el)} の data-ease="${easeName}" は ${Object.keys(EASE).join(' / ')} のどれかにしてください`);
    const springName = anims.find((a) => SPRINGS[a]);
    const r = Object.assign({
      el, at, anims, delay,
      dur: num(el.dataset.dur, 24),
      ease: EASE[easeName] || EASE.out,
      spring: springName ? SPRINGS[springName] : null,
      until: el.dataset.until != null ? stepNum(el.dataset.until, el, 'data-until') : null,
      origT: el.style.transform || '',
      draws: [],
    }, extra);
    if (r.until != null && r.until <= at) errors.push(`${desc(el)} の data-until="${r.until}" は data-at="${at}" より後のステップにしてください`);
    if (anims.includes('count')) {
      const to = el.dataset.to;
      if (to == null || !Number.isFinite(Number(to))) errors.push(`${desc(el)} の count には data-to="数値" が要ります`);
      r.count = { from: num(el.dataset.from, 0), to: num(to, 0), decimals: (String(to).split('.')[1] || '').length, plain: el.dataset.format === 'plain' };
    }
    recs.push(r);
    return r;
  }
  function readAnims(el) {
    const list = (el.dataset.anim || '').split(/\s+/).filter(Boolean);
    list.forEach((a) => { if (!ANIMS.includes(a)) errors.push(`${desc(el)} の data-anim="${a}" はありません（${ANIMS.join(' ')}）`); });
    const ok = list.filter((a) => ANIMS.includes(a));
    if (ok.length) return ok;
    if (el.classList.contains('wire')) return ['draw'];
    return el instanceof SVGElement && !(el instanceof SVGSVGElement) ? ['fade'] : ['up'];
  }
  root.querySelectorAll('[data-at]').forEach((el) => {
    const at = stepNum(el.dataset.at, el, 'data-at');
    const anims = readAnims(el);
    const delay = num(el.dataset.delay, 0);
    if (el.hasAttribute('data-stagger')) {
      const gap = num(el.dataset.stagger, 6);
      Array.from(el.children).forEach((c, i) => addRec(c, at, anims, delay + i * gap));
    } else addRec(el, at, anims, delay);
  });
  // 線を描いていない data-anim（count など）が付いていても、data-at がない要素は動かない
  root.querySelectorAll('[data-anim]:not([data-at])').forEach((el) => {
    if (!el.closest('[data-stagger][data-at]')) errors.push(`${desc(el)} に data-anim がありますが data-at がありません`);
  });
  // data-active（強調）と data-now（今の印）：そのステップの間だけクラスを付け、過ぎたら is-done
  const actives = [];
  for (const [attr, key, cls] of [['data-active', 'active', 'is-active'], ['data-now', 'now', 'is-now']]) {
    root.querySelectorAll(`[${attr}]`).forEach((el) => {
      const r = parseRange(el.dataset[key], el, attr, 1);
      if (r) actives.push({ el, from: r.from, to: r.to, cls });
    });
  }

  const N = Math.max(
    recs.reduce((n, r) => Math.max(n, r.at, r.until || 0), 0),
    codes.reduce((n, c) => Math.max(n, ...c.focus.map((f) => f.step)), 0),
    // 強調・今の印が移るだけのステップも数える（"4..5" なら 5 で外れる）
    actives.reduce((n, a) => Math.max(n, a.from, Number.isFinite(a.to) ? a.to : 0), 0),
  );
  const STATIC = root.hasAttribute('data-static') || N === 0;
  const start = (k) => LEAD + (k - 1) * STEP;
  const ANIM_TOTAL = N === 0 ? 1 : start(N) + STEP + END;
  const TOTAL = STATIC ? 1 : ANIM_TOTAL;
  const stepAt = (f) => (f < LEAD ? 0 : Math.min(N, Math.floor((f - LEAD) / STEP) + 1));
  const stepEnd = (k) => (k <= 0 ? Math.max(0, LEAD - 1) : k >= N ? ANIM_TOTAL - 1 : start(k + 1) - 1);

  // ───── 線（wire）をつなぐ ─────
  // <path class="wire" data-link="#a #b"> を2つの箱の間に引く。data-route="elbow" で縦横の折れ線、data-offset で平行にずらす。
  function boxOf(el, scale, base) {
    const r = el.getBoundingClientRect();
    return { x: (r.left - base.left) / scale, y: (r.top - base.top) / scale, w: r.width / scale, h: r.height / scale };
  }
  function edgePoint(b, dx, dy, gap) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const tx = dx ? (b.w / 2 + gap) / Math.abs(dx) : Infinity;
    const ty = dy ? (b.h / 2 + gap) / Math.abs(dy) : Infinity;
    const t = Math.min(tx, ty);
    return [cx + dx * t, cy + dy * t];
  }
  // 輪（.cycle）：中の .node を円の上に、時計回りに等間隔で置く（線を引く前に）。
  // 最初の箱は data-start の角度（度。0 が真上、90 が右。既定 0）
  function layoutCycles() {
    root.querySelectorAll('.cycle').forEach((cy) => {
      const nodes = Array.from(cy.querySelectorAll(':scope > .node'));
      const n = nodes.length;
      if (n < 2) { errors.push(`${desc(cy)} には .node を2つ以上入れてください`); return; }
      const cw = cy.clientWidth, ch = cy.clientHeight;
      const big = Math.max(...nodes.map((el) => Math.max(el.offsetWidth, el.offsetHeight)));
      const R = Math.max(40, Math.min(cw, ch) / 2 - big / 2);
      nodes.forEach((el, i) => {
        const ang = ((num(cy.dataset.start, 0) - 90) * Math.PI) / 180 + (i * 2 * Math.PI) / n;
        el.style.left = fmt(cw / 2 + R * Math.cos(ang) - el.offsetWidth / 2) + 'px';
        el.style.top = fmt(ch / 2 + R * Math.sin(ang) - el.offsetHeight / 2) + 'px';
      });
    });
  }
  function buildWires() {
    const base = root.getBoundingClientRect();
    const scale = base.width / W || 1;
    root.querySelectorAll('svg.wires').forEach((svg) => svg.setAttribute('viewBox', `0 0 ${W} ${H}`));
    const made = [];
    root.querySelectorAll('.wire[data-link]').forEach((wire) => {
      const [sa, sb] = wire.dataset.link.trim().split(/\s+/);
      let a = null, b = null;
      try { a = sa && root.querySelector(sa); b = sb && root.querySelector(sb); } catch (e) { /* 書き方の誤り */ }
      if (!a || !b) { errors.push(`${desc(wire)} の data-link="${wire.dataset.link}" の箱が見つかりません`); return; }
      const A = boxOf(a, scale, base), B = boxOf(b, scale, base);
      const gap = num(wire.dataset.gap, 10);
      const off = num(wire.dataset.offset, 0);
      let pts;
      let curve = false;
      const cyc = wire.dataset.route === 'arc' ? a.closest('.cycle') : null;
      if (wire.dataset.route === 'arc' && !cyc) errors.push(`${desc(wire)} の data-route="arc" は .cycle の中の箱どうしに使ってください`);
      if (cyc) {
        // 輪の中心から外へふくらむ弧
        const C = boxOf(cyc, scale, base);
        const cx = C.x + C.w / 2, cy = C.y + C.h / 2;
        const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2;
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        let ox = mx - cx, oy = my - cy;
        const ol = Math.hypot(ox, oy) || 1;
        const bow = Math.hypot(bx - ax, by - ay) * 0.22;
        const c = [mx + (ox / ol) * bow, my + (oy / ol) * bow];
        const dir = (px, py) => { const l = Math.hypot(c[0] - px, c[1] - py) || 1; return [(c[0] - px) / l, (c[1] - py) / l]; };
        const da = dir(ax, ay), db = dir(bx, by);
        pts = [edgePoint(A, da[0], da[1], gap), c, edgePoint(B, db[0], db[1], gap)];
        curve = true;
      } else if (wire.dataset.route === 'elbow') {
        const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2;
        if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
          const s = Math.sign(bx - ax) || 1;
          const x1 = s > 0 ? A.x + A.w + gap : A.x - gap, x2 = s > 0 ? B.x - gap : B.x + B.w + gap;
          const mx = (x1 + x2) / 2;
          pts = [[x1, ay + off], [mx, ay + off], [mx, by + off], [x2, by + off]];
        } else {
          const s = Math.sign(by - ay) || 1;
          const y1 = s > 0 ? A.y + A.h + gap : A.y - gap, y2 = s > 0 ? B.y - gap : B.y + B.h + gap;
          const my = (y1 + y2) / 2;
          pts = [[ax + off, y1], [ax + off, my], [bx + off, my], [bx + off, y2]];
        }
      } else if (Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) > 20) {
        // 縦の範囲が重なる箱どうしは、水平にまっすぐ引く
        const y = (Math.max(A.y, B.y) + Math.min(A.y + A.h, B.y + B.h)) / 2;
        const s = Math.sign(B.x - A.x) || 1;
        pts = [[s > 0 ? A.x + A.w + gap : A.x - gap, y + s * off], [s > 0 ? B.x - gap : B.x + B.w + gap, y + s * off]];
      } else if (Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) > 20) {
        // 横の範囲が重なる箱どうしは、垂直にまっすぐ引く
        const x = (Math.max(A.x, B.x) + Math.min(A.x + A.w, B.x + B.w)) / 2;
        const s = Math.sign(B.y - A.y) || 1;
        pts = [[x - s * off, s > 0 ? A.y + A.h + gap : A.y - gap], [x - s * off, s > 0 ? B.y - gap : B.y + B.h + gap]];
      } else {
        let dx = B.x + B.w / 2 - (A.x + A.w / 2), dy = B.y + B.h / 2 - (A.y + A.h / 2);
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;
        const nx = -dy * off, ny = dx * off;
        const p1 = edgePoint(A, dx, dy, gap), p2 = edgePoint(B, -dx, -dy, gap);
        pts = [[p1[0] + nx, p1[1] + ny], [p2[0] + nx, p2[1] + ny]];
      }
      const P = (p) => p.map(fmt).join(' ');
      wire.setAttribute('d', curve ? `M${P(pts[0])} Q${P(pts[1])} ${P(pts[2])}` : 'M' + pts.map(P).join(' L'));
      made.push({ wire, pts, off });
    });
    return made;
  }
  // 矢じり・ラベル・流れる点を足し、線と同じステップで出す
  const flows = [];
  function decorateWires(made) {
    for (const { wire, pts, off } of made) {
      const rec = recs.find((r) => r.el === wire);
      const extra = Array.from(wire.classList).filter((c) => c !== 'wire');
      const drawEnd = rec ? rec.delay + (rec.anims.includes('draw') ? Math.max(0, rec.dur - 4) : 0) : 0;
      const heads = wire.dataset.head === 'none' ? [] : wire.dataset.head === 'both' ? ['end', 'start'] : ['end'];
      for (const which of heads) {
        const [p, prev] = which === 'end' ? [pts[pts.length - 1], pts[pts.length - 2]] : [pts[0], pts[1]];
        const ang = Math.atan2(p[1] - prev[1], p[0] - prev[0]);
        const L = 16, Wd = 9;
        const bx = p[0] - Math.cos(ang) * L, by = p[1] - Math.sin(ang) * L;
        const head = document.createElementNS(SVGNS, 'path');
        head.setAttribute('d', `M${fmt(p[0])} ${fmt(p[1])} L${fmt(bx - Math.sin(ang) * Wd)} ${fmt(by + Math.cos(ang) * Wd)} L${fmt(bx + Math.sin(ang) * Wd)} ${fmt(by - Math.cos(ang) * Wd)} Z`);
        head.setAttribute('class', ['wire-head', ...extra].join(' '));
        head.__wire = wire;
        wire.after(head);
        if (rec) addRec(head, rec.at, ['fade'], drawEnd, { until: rec.until });
      }
      if (wire.dataset.label) {
        const label = document.createElement('div');
        label.className = ['wire-label', ...extra].join(' ');
        label.textContent = wire.dataset.label;
        label.__wire = wire;
        root.appendChild(label);
        const len = wire.getTotalLength();
        const mid = wire.getPointAtLength(len / 2);
        // ラベルは線の横に置く。平行にずらした線はずらした側の外、それ以外は横向きの線なら上・縦向きなら右
        const [p1, p2] = pts.length === 2 ? pts : [pts[1], pts[2]];
        let dx = p2[0] - p1[0], dy = p2[1] - p1[1];
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l;
        const lw = label.offsetWidth, lh = label.offsetHeight;
        let side = Math.sign(off);
        if (!side) side = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? -1 : 1) : (dy > 0 ? -1 : 1);
        const push = side * (Math.abs(dy) * lw / 2 + Math.abs(dx) * lh / 2 + 6 + (wire.dataset.gate ? 26 : 0));
        label.style.left = fmt(mid.x - dy * push - lw / 2) + 'px';
        label.style.top = fmt(mid.y + dx * push - lh / 2) + 'px';
        if (rec) addRec(label, rec.at, ['fade'], drawEnd, { until: rec.until });
      }
      // 関所：線の途中に「通る（pass）／止まる（block）」の印。block の線では流れる点が関所で止まる
      let stop = 1;
      if (wire.dataset.gate) {
        const kind = wire.dataset.gate;
        if (kind !== 'pass' && kind !== 'block') errors.push(`${desc(wire)} の data-gate="${kind}" は pass か block にしてください`);
        const at = clamp(num(wire.dataset.gatePos, 0.5), 0.05, 0.95);
        const len = wire.getTotalLength();
        const p = wire.getPointAtLength(len * at);
        const g = document.createElement('div');
        g.className = `gate ${kind === 'block' ? 'block' : 'pass'}`;
        g.textContent = kind === 'block' ? '✕' : '✓';
        g.__wire = wire;
        root.appendChild(g);
        g.style.left = fmt(p.x - g.offsetWidth / 2) + 'px';
        g.style.top = fmt(p.y - g.offsetHeight / 2) + 'px';
        if (rec) addRec(g, rec.at, ['pop'], drawEnd, { until: rec.until });
        if (kind === 'block') stop = at;
      }
      if (wire.hasAttribute('data-flow')) {
        // 線の上を点が流れる（data-flow="3" でステップ3から、"2..4" で4の前まで。値なしは線が描けてから最後まで）
        const range = parseRange(wire.dataset.flow, wire, 'data-flow', rec ? rec.at : 1);
        if (!range) continue;
        const n = Math.max(1, Math.round(num(wire.dataset.flowDots, 1)));
        const dots = Array.from({ length: n }, () => {
          const c = document.createElementNS(SVGNS, 'circle');
          c.setAttribute('r', '7');
          c.setAttribute('class', ['flow-dot', ...extra].join(' '));
          c.__wire = wire;
          wire.parentNode.appendChild(c);
          return c;
        });
        const begin = rec && range.from <= rec.at ? start(rec.at) + drawEnd : start(range.from);
        flows.push({ wire, dots, range, begin, stop, len: wire.getTotalLength(), speed: Math.max(5, num(wire.dataset.flowSpeed, 50)), until: rec ? rec.until : null });
      }
    }
  }
  function prepareDraws() {
    for (const r of recs) {
      if (!r.anims.includes('draw')) continue;
      const targets = isGeom(r.el) ? [r.el] : Array.from(r.el.querySelectorAll('path, line, polyline, polygon, circle, rect, ellipse'));
      if (!targets.length) errors.push(`${desc(r.el)} の draw は SVG の線（path など）か、それを含む要素に付けてください`);
      r.draws = targets.map((el) => ({ el, len: el.getTotalLength() }));
    }
  }

  // ───── 描く ─────
  function apply(r, f) {
    const el = r.el;
    const since = f - (start(r.at) + r.delay);
    if (since < 0) { el.style.visibility = 'hidden'; return; }
    el.style.visibility = '';
    const sp = r.spring ? springCurve(since / FPS, r.spring) : 1;
    const tp = r.ease(clamp(since / Math.max(1, r.dur)));
    let o = 1;
    const tr = [];
    let clip = '';
    for (const a of r.anims) {
      switch (a) {
        case 'up': o *= clamp(sp); tr.push(`translateY(${fmt((1 - sp) * 32)}px)`); break;
        case 'down': o *= clamp(sp); tr.push(`translateY(${fmt(-(1 - sp) * 32)}px)`); break;
        case 'left': o *= clamp(sp); tr.push(`translateX(${fmt(-(1 - sp) * 40)}px)`); break;
        case 'right': o *= clamp(sp); tr.push(`translateX(${fmt((1 - sp) * 40)}px)`); break;
        case 'fade': o *= clamp(sp); break;
        case 'scale': o *= clamp(sp * 1.4); tr.push(`scale(${(0.85 + 0.15 * sp).toFixed(4)})`); break;
        case 'pop': o *= clamp(sp * 2); tr.push(`scale(${(0.4 + 0.6 * sp).toFixed(4)})`); break;
        case 'draw':
          for (const d of r.draws) {
            if (tp >= 1) { d.el.style.strokeDasharray = ''; d.el.style.strokeDashoffset = ''; continue; }
            d.el.style.strokeDasharray = `${d.len} ${d.len}`;
            d.el.style.strokeDashoffset = String(d.len * (1 - tp));
          }
          break;
        // 左から（wipe）・右から（wipe-left）見せる。矢じりなど少しはみ出す飾りが切れないよう、ほかの3辺は広げて切る
        case 'wipe': clip = tp >= 1 ? '' : `inset(-40px ${fmt((1 - tp) * 100)}% -40px -40px)`; break;
        case 'wipe-left': clip = tp >= 1 ? '' : `inset(-40px -40px -40px ${fmt((1 - tp) * 100)}%)`; break;
        case 'grow': el.style.transformOrigin = 'left center'; tr.push(`scaleX(${tp.toFixed(4)})`); break;
        case 'grow-y': el.style.transformOrigin = 'center bottom'; tr.push(`scaleY(${tp.toFixed(4)})`); break;
        case 'count': {
          const c = r.count;
          const v = c.from + (c.to - c.from) * tp;
          el.textContent = c.plain ? v.toFixed(c.decimals) : v.toLocaleString('ja-JP', { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals });
          break;
        }
      }
    }
    if (r.until != null) {
      const u = f - start(r.until);
      if (u >= 0) o *= 1 - clamp(u / 10);
      if (o <= 0.001) { el.style.visibility = 'hidden'; return; }
    }
    el.style.opacity = o < 0.999 ? o.toFixed(4) : '';
    el.style.transform = [r.origT, ...tr].filter(Boolean).join(' ');
    el.style.clipPath = clip;
  }
  function applyFlow(fl, f, clock, step) {
    let o = step >= fl.range.from && step < fl.range.to ? clamp((f - fl.begin) / 8) : 0;
    if (fl.until != null) o *= 1 - clamp((f - start(fl.until)) / 10);
    fl.dots.forEach((d, i) => {
      if (o <= 0.001) { d.style.visibility = 'hidden'; return; }
      d.style.visibility = '';
      const phase = (((clock / fl.speed) + i / fl.dots.length) % 1 + 1) % 1;
      const p = fl.wire.getPointAtLength(phase * fl.stop * fl.len);
      d.setAttribute('cx', fmt(p.x));
      d.setAttribute('cy', fmt(p.y));
      // 端では薄くして、点が急に現れたり消えたりしないようにする
      d.style.opacity = (o * clamp(Math.min(phase, 1 - phase) / 0.08)).toFixed(3);
    });
  }
  function applyCode(c, step) {
    let cur = null;
    for (const fo of c.focus) if (fo.step <= step) cur = fo;
    const set = cur ? cur.set : null;
    c.pre.classList.toggle('has-focus', !!(set && set.size));
    c.spans.forEach((s, i) => s.classList.toggle('is-focus', !!(set && set.has(i))));
  }
  let lastFrame = null, lastClock = null;
  const customFns = [];
  function render(frame, clock) {
    const f = STATIC ? ANIM_TOTAL - 1 : frame;
    const ck = clock == null ? f : clock;
    lastFrame = frame;
    lastClock = clock;
    for (const r of recs) apply(r, f);
    const step = stepAt(f);
    for (const a of actives) {
      a.el.classList.toggle(a.cls, step >= a.from && step < a.to);
      a.el.classList.toggle('is-done', step >= a.to);
    }
    for (const c of codes) applyCode(c, step);
    for (const fl of flows) applyFlow(fl, f, ck, step);
    for (const c of customFns) {
      try { c.fn(f, ck); } catch (e) { if (!c.failed) { c.failed = true; errors.push('Diagram.custom の中でエラー: ' + e.message); } }
    }
    if (editor) editor.placePicked();
  }
  // Diagram.custom に渡す道具
  function makeCtx() {
    const ctx = {
      W, H, fps: FPS, steps: N,
      $: (s) => root.querySelector(s), $$: (s) => Array.from(root.querySelectorAll(s)),
      start, stepAt, interpolate, clamp, random, ease: EASE,
      since: (k, delay = 0) => ctx.frame - start(k) - delay,
      reached: (k, delay = 0) => ctx.frame >= start(k) + delay,
      appear: (k, o = {}) => {
        const s = ctx.frame - start(k) - (o.delay || 0);
        return s < 0 ? 0 : springCurve(s / FPS, { damping: o.damping || 18, mass: o.mass || 0.7, stiffness: o.stiffness || 100 });
      },
      progress: (k, o = {}) => (EASE[o.ease || 'out'] || EASE.out)(clamp((ctx.frame - start(k) - (o.delay || 0)) / (o.dur || 24))),
      frame: 0, clock: 0, step: 0,
    };
    return ctx;
  }
  function prepareCustoms() {
    for (const c of customs) {
      const ctx = makeCtx();
      let fn = null;
      try { fn = c.setup(ctx); } catch (e) { errors.push('Diagram.custom の準備でエラー: ' + e.message); continue; }
      if (typeof fn !== 'function') { errors.push('Diagram.custom の準備は (frame) => { … } を返してください'); continue; }
      customFns.push({ fn: (f, ck) => { ctx.frame = f; ctx.clock = ck; ctx.step = stepAt(f); fn(f, ck); } });
    }
  }

  // ───── 画面に合わせる ─────
  const COL = 300; // 修正の列の幅
  function fit() {
    if (RENDER) return;
    const barH = STATIC ? 0 : 64;
    const cols = editor && editor.open ? COL : 0;
    const availW = innerWidth - cols * 2 - 24;
    const s = Math.min(availW / W, (innerHeight - barH - 24) / H);
    root.style.left = cols + 12 + availW / 2 + 'px';
    root.style.transform = `translate(-50%, calc(-50% - ${barH / 2}px)) scale(${s})`;
    if (editor) editor.placePicked();
  }

  // ───── 再生（自動とステップ送り） ─────
  // 図の下に操作の帯を出す（書き出しには写らない）：自動再生／ステップ送りの切り替え、戻る・進む、今のステップ（点と番号）
  let mode = q.get('mode') === 'step' ? 'step' : 'auto';
  let t0 = 0, cur = 0, settled = false, raf = 0, shown = -1;
  const pageStart = performance.now();
  const clockNow = () => ((performance.now() - pageStart) / 1000) * FPS;
  const bar = document.createElement('div');
  bar.className = 'dg-bar';
  bar.innerHTML =
    '<div class="dg-modes"><button data-act="auto">自動再生</button><button data-act="step">ステップ送り</button></div>' +
    '<button class="dg-btn" data-act="prev" title="戻る（←）">◀</button>' +
    '<div class="dg-dots">' + Array.from({ length: N }, (_, i) => `<button class="dg-dot" data-step="${i + 1}" title="ステップ ${i + 1}"></button>`).join('') + '</div>' +
    '<span class="dg-count"></span>' +
    '<button class="dg-btn" data-act="next" title="進む（→）">▶</button>' +
    '<button class="dg-btn" data-act="replay" title="最初から（R）">↻</button>';
  const $bar = (sel) => bar.querySelector(sel);
  function showStep(step) {
    if (editor) editor.showStep(step);
    if (step === shown) return;
    shown = step;
    $bar('.dg-count').textContent = `ステップ ${step} / ${N}`;
    bar.querySelectorAll('.dg-dot').forEach((d) => {
      const k = Number(d.dataset.step);
      d.classList.toggle('is-done', k < step);
      d.classList.toggle('is-current', k === step);
    });
  }
  function updateBar() {
    bar.querySelectorAll('.dg-modes button').forEach((b) => b.classList.toggle('is-on', b.dataset.act === mode));
    $bar('[data-act="prev"]').disabled = mode === 'step' && cur === 0;
    $bar('[data-act="next"]').disabled = mode === 'step' && cur === N;
  }
  function frameNow() {
    const el = ((performance.now() - t0) / 1000) * FPS;
    if (STATIC) return 0;
    if (mode === 'auto') return Math.min(el, TOTAL - 1);
    if (cur === 0) return 0;
    const from = start(cur);
    return settled ? stepEnd(cur) : Math.min(from + el, stepEnd(cur));
  }
  // 流れる点と自由な動きがあるときは、完成図で止まったあとも描き続ける
  const ALWAYS = () => flows.length > 0 || customFns.length > 0;
  function loop() {
    const f = frameNow();
    if (f !== lastFrame || ALWAYS()) render(f, clockNow());
    if (!STATIC) showStep(mode === 'auto' ? stepAt(f) : cur);
    const done = STATIC || (mode === 'auto' ? f >= TOTAL - 1 : (cur === 0 || f >= stepEnd(cur)));
    raf = done && !ALWAYS() ? 0 : requestAnimationFrame(loop);
  }
  function go(fn) {
    fn();
    t0 = performance.now();
    updateBar();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  const toStep = () => { if (mode === 'auto') { cur = stepAt(lastFrame || 0); mode = 'step'; } };
  const next = () => go(() => { toStep(); if (cur < N) { cur++; settled = false; } else settled = true; });
  const prev = () => go(() => { toStep(); cur = Math.max(0, cur - 1); settled = true; });
  const jump = (k) => go(() => { mode = 'step'; settled = k !== cur + 1; cur = clamp(k, 0, N); });
  const replay = () => go(() => { if (mode === 'step') { cur = 0; settled = true; } });
  const setMode = (m) => go(() => { mode = m; cur = 0; settled = true; });
  const typing = (e) => { const t = e.target; return t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable); };

  function startPlayer() {
    if (!STATIC) {
      document.body.appendChild(bar);
      bar.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('button');
        if (!b) return;
        const act = b.dataset.act;
        if (b.dataset.step) jump(Number(b.dataset.step));
        else if (act === 'auto' || act === 'step') setMode(act);
        else if (act === 'prev') prev();
        else if (act === 'next') next();
        else if (act === 'replay') replay();
        b.blur();
      });
      addEventListener('click', (e) => {
        if (editor && (editor.inspecting || e.target.closest('.dg-col'))) return;
        if (mode === 'auto') replay(); else next();
      });
    }
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      const k = e.key;
      if (editor) {
        if (k === 'e' || k === 'E') { editor.setOpen(!editor.open); return; }
        if (k === 'i' || k === 'I') { editor.setInspect(!editor.inspecting); return; }
        if (k === 'Escape') { editor.setInspect(false); return; }
      }
      if (STATIC) return;
      if (k === 'p' || k === 'P') { setMode(mode === 'auto' ? 'step' : 'auto'); return; }
      if (k === 'r' || k === 'R') { replay(); return; }
      if (mode === 'auto') { if (k === ' ' || k === 'Enter') { e.preventDefault(); replay(); } else if (k === 'ArrowRight') next(); else if (k === 'ArrowLeft') prev(); return; }
      if (k === 'ArrowRight' || k === ' ' || k === 'PageDown' || k === 'Enter') { e.preventDefault(); next(); }
      else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); prev(); }
      else if (k === 'Home') go(() => { cur = 0; settled = true; });
      else if (k === 'End') go(() => { cur = N; settled = true; });
    });
    go(() => {});
  }

  // ───── 修正の列（左：ステップの一覧／右：DOM選択・対象と指示・溜めた指示） ─────
  // 人が図を見ながら「どこを・どう直すか」を書き溜め、まとめてコピーして Claude に貼る。
  // 指示は図のフォルダごとにブラウザへ保存する（コピーしても消えない）。
  let editor = null;
  const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
  // 見えている文字（箱の名前と補足のように行が分かれるものは空白で区切る）
  const textOf = (el) => (el.innerText != null && el instanceof HTMLElement ? el.innerText : el.textContent) || '';
  function h(tag, props, kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    (kids || []).forEach((c) => c && el.append(c));
    return el;
  }
  function figDir() {
    let p = location.pathname;
    try { p = decodeURIComponent(p); } catch (e) { /* noop */ }
    return p.replace(/\/[^/]*$/, '') || '/';
  }
  /** 図の中の要素までのセレクタ。id があればそこから（実行系が付けるクラスは除く） */
  function cssPath(el) {
    const parts = [];
    for (let n = el; n && n !== root; n = n.parentElement) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); return parts.join(' > '); }
      let s = n.tagName.toLowerCase();
      const cls = Array.from(n.classList).filter((c) => !/^(is-|has-|dg-picked)/.test(c));
      if (cls.length) s += '.' + cls.map((c) => CSS.escape(c)).join('.');
      const p = n.parentElement;
      if (p) {
        let same = [];
        try { same = Array.from(p.children).filter((c) => c.matches(s)); } catch (e) { /* noop */ }
        if (same.length !== 1) s += `:nth-child(${Array.from(p.children).indexOf(n) + 1})`;
      }
      parts.unshift(s);
    }
    return 'main#diagram' + (parts.length ? ' > ' + parts.join(' > ') : '');
  }
  const dataAttrs = (el) => Array.from(el.attributes).filter((a) => a.name.startsWith('data-')).map((a) => `${a.name}="${a.value}"`).join(' ');
  const KINDS = { element: '要素', step: 'ステップ全体', figure: '図全体' };
  // ステップごとに出るもの（左の一覧に出す）
  function stepContents(k) {
    const names = [];
    for (const r of recs) {
      if (r.at !== k || r.el.__wire || r.el.closest('.dg-col')) continue;
      const t = clip(r.el.dataset.label || textOf(r.el), 14);
      names.push(r.el.classList.contains('wire') ? `線${t ? '「' + t + '」' : ''}` : t || desc(r.el));
    }
    for (const c of codes) for (const fo of c.focus) if (fo.step === k) names.push('コードの強調');
    for (const fl of flows) if (fl.range.from === k && (!recs.find((r) => r.el === fl.wire) || recs.find((r) => r.el === fl.wire).at !== k)) names.push('流れる点');
    return names;
  }

  function buildEditor() {
    const key = 'diagram-edits:' + figDir();
    const load = () => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
    const E = editor = { open: false, inspecting: false, target: null, targetEl: null, items: load() };
    const save = () => { try { localStorage.setItem(key, JSON.stringify(E.items)); } catch (e) { /* 保存できない環境 */ } };

    // ─ 左：ステップの一覧
    const stepList = h('div', { class: 'dg-ed-list' });
    const steps = STATIC ? [] : Array.from({ length: N + 1 }, (_, k) => k);
    steps.forEach((k) => {
      const names = k === 0 ? ['最初から出ているもの'] : stepContents(k);
      const plus = h('button', { class: 'dg-chip dg-ed-plus', text: '＋', title: 'このステップ全体を指示の対象にする', onclick: (e) => { e.stopPropagation(); setTarget({ kind: 'step', step: k, contents: names.join('、') }); } });
      const row = h('div', { class: 'dg-ed-step', title: 'このステップへ', onclick: () => jump(k) }, [
        h('div', { class: 'dg-ed-num', text: String(k) }),
        h('div', { class: 'dg-ed-name', text: names.join('、') || '（なし）' }),
        k === 0 ? null : plus,
      ]);
      row.dataset.step = String(k);
      stepList.appendChild(row);
    });
    const whole = h('button', { class: 'dg-chip', text: '図全体を対象にする', onclick: () => setTarget({ kind: 'figure' }) });
    const left = h('aside', { class: 'dg-col dg-col-left' }, [
      h('div', { class: 'dg-ed-title', text: STATIC ? '動かない図' : 'ステップ' }), stepList,
      h('div', { class: 'dg-ed-actions' }, [whole]),
    ]);

    // ─ 右：DOM選択・対象と指示・溜めた指示
    const pickBtn = h('button', { class: 'dg-chip dg-ed-pick', text: '↖ DOM選択', title: '図の要素をクリックして指示の対象にする（I）。Esc でやめる', onclick: () => setInspect(!E.inspecting) });
    const targetBox = h('div', { class: 'dg-ed-target' });
    const input = h('textarea', { class: 'dg-ed-input', rows: '4', placeholder: '対象を選んで、直したいことを書く（⌘/Ctrl + Enter で追加）' });
    const addBtn = h('button', { class: 'dg-chip dg-ed-add', text: '指示を追加', onclick: () => addItem() });
    const count = h('span', { class: 'dg-ed-count' });
    const itemList = h('div', { class: 'dg-ed-items' });
    const copyBtn = h('button', { class: 'dg-chip', text: '全部コピー', onclick: () => copyItems() });
    const clearBtn = h('button', { class: 'dg-chip', text: '全部消す', onclick: () => {
      if (!E.items.length || !window.confirm('溜めた指示を全部消しますか？')) return;
      E.items = []; save(); renderItems();
    } });
    const right = h('aside', { class: 'dg-col dg-col-right' }, [
      h('div', { class: 'dg-ed-sec' }, [pickBtn, h('span', { class: 'dg-ed-hint', text: 'E で列を隠す' })]),
      h('div', { class: 'dg-ed-sec' }, [h('div', { class: 'dg-ed-title', text: '対象と指示' }), targetBox, input, h('div', { class: 'dg-ed-actions' }, [addBtn])]),
      h('div', { class: 'dg-ed-sec dg-ed-grow' }, [h('div', { class: 'dg-ed-title' }, [document.createTextNode('溜めた指示 '), count]), itemList, h('div', { class: 'dg-ed-actions' }, [copyBtn, clearBtn])]),
    ]);
    document.body.append(left, right);
    [left, right].forEach((c) => c.addEventListener('click', (e) => e.stopPropagation()));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); addItem(); } });

    // ─ 図の上の枠（乗せている要素・選んだ要素）
    const hover = h('div', { class: 'dg-ed-hl' });
    const picked = h('div', { class: 'dg-ed-hl is-picked' });
    document.body.append(hover, picked);
    const place = (box, el) => {
      if (!el || !el.isConnected) { box.style.display = 'none'; return; }
      const r = el.getBoundingClientRect();
      Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    };
    const visible = (el) => !el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    // 図の中の、見えている要素だけを選ぶ。矢じり・ラベル・流れる点は、もとの線を選ぶ
    const pickAt = (x, y) => {
      for (const el of document.elementsFromPoint(x, y)) {
        if (el === root || !root.contains(el) || el.closest('svg.wires') === el) continue;
        if (!visible(el)) continue;
        return el.__wire || el;
      }
      return null;
    };
    addEventListener('pointermove', (e) => {
      if (!E.inspecting) return;
      const el = pickAt(e.clientX, e.clientY);
      place(hover, el);
      hover.title = el ? cssPath(el) : '';
    });
    addEventListener('click', (e) => {
      if (!E.inspecting || e.target.closest('.dg-col, .dg-bar')) return;
      e.preventDefault();
      e.stopPropagation(); // 選ぶクリックでステップを進めない
      const el = pickAt(e.clientX, e.clientY);
      if (!el) return;
      selectElement(el);
      setInspect(false);
      input.focus();
    }, true);

    function selectElement(el) {
      E.targetEl = el;
      setTarget({ kind: 'element', point: STATIC ? '完成図' : `ステップ${stepAt(lastFrame || 0)}のとき`, selector: cssPath(el), attrs: dataAttrs(el), text: clip(textOf(el), 80) }, true);
    }
    function setTarget(t, keepEl) {
      if (!keepEl) E.targetEl = null;
      E.target = t;
      renderTarget();
      stepList.querySelectorAll('.dg-ed-step').forEach((r) => r.classList.toggle('is-target', !!t && t.kind === 'step' && r.dataset.step === String(t.step)));
      E.placePicked();
    }
    function renderTarget() {
      const t = E.target;
      targetBox.innerHTML = '';
      if (!t) { targetBox.appendChild(h('div', { class: 'dg-ed-empty', text: 'DOM選択・ステップの「＋」・「図全体」で対象を選ぶ' })); return; }
      const rows = [['種類', KINDS[t.kind]]];
      if (t.kind === 'element') {
        rows.push(['要素', t.selector, true]);
        if (t.attrs) rows.push(['属性', t.attrs, true]);
        if (t.text) rows.push(['文字', t.text]);
        rows.push(['見ていた画面', t.point]);
      }
      if (t.kind === 'step') rows.push(['ステップ', `${t.step}（${t.contents}）`]);
      const dl = h('dl');
      rows.forEach(([k, v, mono]) => dl.append(h('dt', { text: k }), h('dd', { class: mono ? 'dg-ed-mono' : '', text: v })));
      targetBox.appendChild(dl);
      const btns = [];
      if (t.kind === 'element' && E.targetEl) {
        const parent = E.targetEl.parentElement;
        const up = h('button', { class: 'dg-chip', text: '親へ', title: '1つ外側の要素を選び直す', onclick: () => selectElement(parent) });
        if (!parent || parent === root || !root.contains(parent)) up.disabled = true;
        btns.push(up);
      }
      btns.push(h('button', { class: 'dg-chip', text: '解除', onclick: () => setTarget(null) }));
      targetBox.appendChild(h('div', { class: 'dg-ed-actions dg-ed-inline' }, btns));
    }
    function addItem() {
      const note = input.value.trim();
      if (!E.target) { input.placeholder = '先に対象を選んでください（DOM選択・ステップの「＋」・「図全体」）'; return; }
      if (!note) { input.focus(); return; }
      E.items.push(Object.assign({}, E.target, { note }));
      save();
      input.value = '';
      renderItems();
      itemList.scrollTop = itemList.scrollHeight;
    }
    const itemHead = (it, i) => `${i + 1}. ` + (it.kind === 'element' ? it.selector.replace(/^main#diagram\s*>?\s*/, '') || '(図)' : it.kind === 'step' ? `ステップ${it.step}` : '図全体');
    function renderItems() {
      itemList.innerHTML = '';
      count.textContent = E.items.length ? `${E.items.length}件` : '';
      if (!E.items.length) { itemList.appendChild(h('div', { class: 'dg-ed-empty', text: 'まだありません' })); return; }
      E.items.forEach((it, i) => {
        itemList.appendChild(h('div', { class: 'dg-ed-item' }, [
          h('div', { class: 'dg-ed-item-head', text: itemHead(it, i) }),
          h('button', { class: 'dg-chip dg-ed-del', text: '×', title: 'この指示を消す', onclick: () => { E.items.splice(i, 1); save(); renderItems(); } }),
          h('div', { class: 'dg-ed-item-note', text: it.note }),
        ]));
      });
    }
    function copyText() {
      const ind = (s) => s.split('\n').join('\n  ');
      const out = ['motion-diagram の図を直してください。', `図: ${figDir()}`];
      if (E.items.some((it) => it.kind === 'element')) out.push('（「見ていた画面」は指示を書いたときの目安です。直すのはその時点だけでなく、要素そのものです）');
      E.items.forEach((it, i) => {
        out.push('');
        if (it.kind === 'element') {
          out.push(`## ${i + 1}. 要素`, `- 要素: ${it.selector}`);
          if (it.attrs) out.push(`  ${it.attrs}`);
          if (it.text) out.push(`  文字: 「${it.text}」`);
          out.push(`- 見ていた画面: ${it.point}`);
        } else if (it.kind === 'step') {
          out.push(`## ${i + 1}. ステップ${it.step}（ステップ全体）`, `- このステップで出るもの: ${it.contents || '（なし）'}`);
        } else {
          out.push(`## ${i + 1}. 図全体`);
        }
        out.push(`- 指示: ${ind(it.note)}`);
      });
      return out.join('\n') + '\n';
    }
    function copyItems() {
      if (!E.items.length) return;
      const text = copyText();
      const done = (ok) => { copyBtn.textContent = ok ? 'コピーしました' : 'コピーできません'; setTimeout(() => { copyBtn.textContent = '全部コピー'; }, 1600); };
      const fallback = () => {
        const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' });
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { /* noop */ }
        ta.remove();
        done(ok);
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => done(true), fallback);
      else fallback();
    }
    function setInspect(on) {
      E.inspecting = !!on;
      document.documentElement.classList.toggle('dg-inspecting', E.inspecting);
      pickBtn.classList.toggle('is-on', E.inspecting);
      hover.style.display = 'none';
      if (on && !E.open) setOpen(true);
    }
    function setOpen(on) {
      E.open = !!on;
      document.documentElement.classList.toggle('dg-edit-open', E.open);
      if (!on) setInspect(false);
      fit();
    }
    E.setOpen = setOpen;
    E.setInspect = setInspect;
    E.copyText = copyText;
    E.placePicked = () => place(picked, E.targetEl && visible(E.targetEl) ? E.targetEl : null);
    let lastShown = -1;
    E.showStep = (step) => {
      if (step === lastShown) return;
      lastShown = step;
      stepList.querySelectorAll('.dg-ed-step').forEach((r) => r.classList.toggle('is-active', r.dataset.step === String(step)));
    };
    renderTarget();
    renderItems();
    setOpen(true);
  }

  // ───── 起動 ─────
  const imagesLoaded = () => Promise.all(Array.from(root.querySelectorAll('img')).map((img) => (img.complete ? null : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }))))
    .then(() => root.querySelectorAll('img').forEach((img) => { if (!img.naturalWidth) errors.push(`画像を読めません: ${img.getAttribute('src')}`); }));
  api.ready = Promise.all([document.fonts ? document.fonts.ready : null, imagesLoaded()]).then(() => {
    layoutCycles();
    decorateWires(buildWires());
    prepareDraws();
    prepareCustoms();
    Object.assign(api, {
      W, H, fps: FPS, steps: N, static: STATIC, total: TOTAL,
      stepEnd: (k) => (STATIC ? 0 : stepEnd(k)),
      seek: (f) => { render(f); return true; },
    });
    if (!RENDER && !BUNDLED) buildEditor();
    fit();
    addEventListener('resize', fit);
    // ?render=1&frame=N（end で完成図）：その1フレームで止める（見本帳の縮小画像）
    const fq = q.get('frame');
    render(RENDER && fq ? (fq === 'end' ? (STATIC ? 0 : TOTAL - 1) : num(fq, 0)) : 0, 0);
    if (!RENDER) startPlayer();
    // check が操作を確かめるための窓口
    window.__diagramPlayer = {
      get mode() { return mode; }, get step() { return mode === 'auto' ? stepAt(lastFrame || 0) : cur; },
      get bar() { return !!bar.isConnected; }, get dots() { return bar.querySelectorAll('.dg-dot').length; },
      get editor() { return !!editor; }, get editOpen() { return !!(editor && editor.open); }, get inspecting() { return !!(editor && editor.inspecting); },
      copyText: () => (editor ? editor.copyText() : ''),
    };
    api.ok = true;
  }).catch((e) => { errors.push('起動に失敗しました: ' + (e && e.message)); });
})();
