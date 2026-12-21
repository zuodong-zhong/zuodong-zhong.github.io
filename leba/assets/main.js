/* LeBA project page. No dependencies (KaTeX is optional, for the one equation). */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const C = {
    leba: '#d96500', lebaDeep: '#9a3f00', mean: '#2f6fd6', dense: '#8e8e93',
    grid: '#e8e8ed', axis: '#c7c7cc', ink: '#1d1d1f', ink2: '#6e6e73', ink3: '#86868b', surface: '#ffffff',
  };

  /* ---------------------------------------------------------------- helpers */
  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function txt(parent, x, y, s, attrs = {}) {
    const t = el('text', { x, y, ...attrs }, parent);
    t.textContent = s;
    return t;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // shared tooltip
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'status');
  document.body.appendChild(tip);
  function showTip(html, x, y) {
    tip.innerHTML = html;
    tip.style.opacity = 1;
    const r = tip.getBoundingClientRect();
    let left = x + 16, top = y - r.height - 14;
    if (left + r.width > innerWidth - 8) left = x - r.width - 16;
    if (left < 8) left = 8;
    if (top < 8) top = y + 18;
    tip.style.transform = `translate(${left}px, ${top}px)`;
  }
  const hideTip = () => { tip.style.opacity = 0; };
  const tipRow = (color, name, value, dashed) =>
    `<div class="tip-row"><span class="tip-key" style="background:${dashed ? 'transparent' : color};${dashed ? `border:1.5px dashed ${color};` : ''}"></span>${esc(name)}<b>${esc(value)}</b></div>`;

  // re-render a chart whenever its container width changes
  function responsive(box, render) {
    if (!box) return;
    let w = 0;
    const draw = () => {
      const nw = Math.floor(box.clientWidth);
      if (nw < 220 || Math.abs(nw - w) < 2) return;
      w = nw;
      box.innerHTML = '';
      render(box, nw);
    };
    if ('ResizeObserver' in window) new ResizeObserver(draw).observe(box);
    else { window.addEventListener('resize', draw); }
    draw();
  }

  // bar with 4px rounded data-end, square at the baseline (horizontal)
  function hbarPath(x0, x1, y, h, r = 4) {
    const dir = x1 >= x0 ? 1 : -1;
    const len = Math.abs(x1 - x0);
    r = Math.min(r, len, h / 2);
    const xe = x1 - dir * r;
    return `M${x0},${y} H${xe} Q${x1},${y} ${x1},${y + r} V${y + h - r} Q${x1},${y + h} ${xe},${y + h} H${x0} Z`;
  }

  /* ---------------------------------------------------------------- line chart */
  function lineChart(box, W, o) {
    const narrow = W < 520;
    const H = o.height || Math.round(Math.max(250, Math.min(360, W * 0.52)));
    const m = { t: 18, r: narrow ? (o.rightNarrow ?? 64) : (o.right ?? 84), b: o.xTitle ? 52 : 34, l: o.left ?? 46 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const n = o.x.length;
    const xs = (i) => m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
    const ys = (v) => m.t + ih - ((v - o.yMin) / (o.yMax - o.yMin)) * ih;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria }, box);

    o.yTicks.forEach((v) => {
      el('line', { x1: m.l, x2: m.l + iw, y1: ys(v), y2: ys(v), stroke: C.grid, 'stroke-width': 1 }, svg);
      txt(svg, m.l - 10, ys(v) + 4, o.yFmt ? o.yFmt(v) : v, { class: 'tick', 'text-anchor': 'end' });
    });
    o.x.forEach((lab, i) => txt(svg, xs(i), m.t + ih + 22, lab, { class: 'tick', 'text-anchor': 'middle' }));
    if (o.xTitle) txt(svg, m.l + iw / 2, H - 6, o.xTitle, { class: 'axis-title', 'text-anchor': 'middle' });

    (o.refs || []).forEach((r) => {
      el('line', { x1: m.l, x2: m.l + iw, y1: ys(r.y), y2: ys(r.y), stroke: r.color, 'stroke-width': 1.5, 'stroke-dasharray': r.dash || '5 4' }, svg);
      const lx = r.anchor === 'start' ? m.l + 6 : m.l + iw;
      txt(svg, lx, ys(r.y) + (r.below ? 17 : -8), r.label, { class: 'ref-label', 'text-anchor': r.anchor === 'start' ? 'start' : 'end' });
    });

    o.series.forEach((s) => {
      const pts = s.values.map((v, i) => (v == null ? null : [xs(i), ys(v)])).filter(Boolean);
      el('path', {
        d: 'M' + pts.map((p) => p.join(',')).join('L'), fill: 'none', stroke: s.color,
        'stroke-width': s.width || 2.25, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dash,
      }, svg);
      if (s.marker !== false) pts.forEach((p) => el('circle', { cx: p[0], cy: p[1], r: 4.5, fill: s.color, stroke: C.surface, 'stroke-width': 2 }, svg));
      if (s.endLabel) {
        const p = pts[pts.length - 1];
        txt(svg, p[0] + 10, p[1] + 4 + (s.endDy || 0), s.endLabel, { class: 'end-label' });
      }
    });

    // hover: crosshair + tooltip
    const cross = el('line', { y1: m.t, y2: m.t + ih, stroke: C.axis, 'stroke-width': 1, opacity: 0 }, svg);
    const hit = el('rect', { x: m.l - 16, y: 0, width: iw + 32, height: m.t + ih + 10, fill: 'transparent' }, svg);
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      let i = Math.round(((e.clientX - r.left - m.l) / iw) * (n - 1));
      i = Math.max(0, Math.min(n - 1, i));
      cross.setAttribute('x1', xs(i)); cross.setAttribute('x2', xs(i)); cross.setAttribute('opacity', 1);
      const rows = o.series.filter((s) => s.values[i] != null)
        .map((s) => tipRow(s.color, s.name, o.vFmt ? o.vFmt(s.values[i], s) : s.values[i], !!s.dash)).join('');
      const refs = (o.refs || []).filter((r) => r.tip).map((r) => tipRow(r.color, r.tip, r.y, true)).join('');
      showTip(`<div class="tip-title">${esc(o.tipTitle ? o.tipTitle(o.x[i]) : o.x[i])}</div>${rows}${refs}`, e.clientX, e.clientY);
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { cross.setAttribute('opacity', 0); hideTip(); });
  }

  /* ---------------------------------------------------------------- diverging bars */
  function divergingBars(box, W, o) {
    // on narrow screens the row label sits above its bars, so bars get the full width
    const stacked = W < 560;
    const labelH = stacked ? 24 : 0;
    const m = { t: 8, r: 46, b: 34, l: stacked ? 36 : 160 };
    const barH = 16, inner = 5, rowPad = stacked ? 18 : 22;
    const rowsH = o.rows.map((r) => labelH + r.items.length * barH + (r.items.length - 1) * inner);
    const H = m.t + m.b + rowsH.reduce((a, b) => a + b, 0) + rowPad * o.rows.length;
    const iw = W - m.l - m.r;
    const [d0, d1] = o.domain;
    const xs = (v) => m.l + ((v - d0) / (d1 - d0)) * iw;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria }, box);
    const plotBottom = H - m.b;

    o.ticks.forEach((v) => {
      el('line', { x1: xs(v), x2: xs(v), y1: m.t, y2: plotBottom, stroke: v === 0 ? C.ink3 : C.grid, 'stroke-width': v === 0 ? 1.25 : 1 }, svg);
      txt(svg, xs(v), plotBottom + 22, v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0', { class: 'tick', 'text-anchor': 'middle' });
    });

    let y = m.t + rowPad / 2;
    o.rows.forEach((row, ri) => {
      const h = rowsH[ri];
      if (stacked) txt(svg, 0, y + 14, row.label, { class: 'row-label strong' });
      else txt(svg, 0, y + h / 2 + 5, row.label, { class: 'row-label' });
      row.items.forEach((it, k) => {
        const by = y + labelH + k * (barH + inner);
        const x0 = xs(0), x1 = xs(it.delta);
        el('path', { d: hbarPath(x0, x1, by, barH), fill: it.color }, svg);
        const sign = it.delta > 0 ? '+' : '−';
        const label = `${sign}${Math.abs(it.delta).toFixed(1)}`;
        txt(svg, it.delta >= 0 ? x1 + 7 : x1 - 7, by + barH / 2 + 4.5, label, {
          class: 'val-label', 'text-anchor': it.delta >= 0 ? 'start' : 'end',
        });
        const hit = el('rect', { x: Math.min(x0, x1) - 6, y: by - 3, width: Math.abs(x1 - x0) + 44, height: barH + 6, fill: 'transparent' }, svg);
        const show = (e) => showTip(
          `<div class="tip-title">${esc(row.label)}</div>` +
          tipRow(it.color, `${it.name} (25%)`, it.value.toFixed(1)) +
          tipRow(C.dense, 'Dense SFT (100%)', row.dense.toFixed(1)) +
          `<div class="tip-row" style="color:var(--ink)">Change<b>${label}</b></div>`, e.clientX, e.clientY);
        hit.addEventListener('pointermove', show);
        hit.addEventListener('pointerdown', show);
        hit.addEventListener('pointerleave', hideTip);
      });
      y += h + rowPad;
    });
  }

  /* ---------------------------------------------------------------- dot plot */
  function dotPlot(box, W, o) {
    const narrow = W < 460;
    const lw = narrow ? 128 : 172;
    const rowH = 42;
    const m = { t: 6, r: 52, b: 34, l: lw };
    const H = m.t + m.b + rowH * o.rows.length;
    const iw = W - m.l - m.r;
    const [d0, d1] = o.domain;
    const xs = (v) => m.l + ((v - d0) / (d1 - d0)) * iw;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.aria }, box);
    const bottom = H - m.b;

    o.ticks.forEach((v) => {
      el('line', { x1: xs(v), x2: xs(v), y1: m.t, y2: bottom, stroke: C.grid, 'stroke-width': 1 }, svg);
      txt(svg, xs(v), bottom + 22, v, { class: 'tick', 'text-anchor': 'middle' });
    });

    o.rows.forEach((r, i) => {
      const cy = m.t + i * rowH + rowH / 2;
      txt(svg, 0, cy + 5, r.label, { class: 'row-label' + (r.hi ? ' strong' : '') });
      el('line', { x1: m.l, x2: m.l + iw, y1: cy, y2: cy, stroke: C.grid, 'stroke-width': 1 }, svg);
      if (r.err) el('line', { x1: xs(r.value - r.err), x2: xs(r.value + r.err), y1: cy, y2: cy, stroke: C.dense, 'stroke-width': 3, 'stroke-linecap': 'round' }, svg);
      el('circle', { cx: xs(r.value), cy, r: r.hi ? 7 : 6, fill: r.hi ? C.leba : C.dense, stroke: C.surface, 'stroke-width': 2 }, svg);
      txt(svg, xs(r.value) + 13, cy + 4.5, r.display || r.value.toFixed(2), { class: 'val-label' + (r.hi ? '' : ' soft') });
      const hit = el('rect', { x: 0, y: cy - rowH / 2, width: W, height: rowH, fill: 'transparent' }, svg);
      const show = (e) => showTip(`<div class="tip-title">${esc(r.label)}</div>` +
        tipRow(r.hi ? C.leba : C.dense, o.metric, r.display || r.value.toFixed(2)) +
        (r.note ? `<div class="tip-row">${esc(r.note)}</div>` : ''), e.clientX, e.clientY);
      hit.addEventListener('pointermove', show);
      hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', hideTip);
    });
  }

  /* ================================================================ HERO STRIP */
  (function heroStrip() {
    const grid = $('#stripGrid'), q = $('#stripQ'), count = $('#stripRead');
    if (!grid) return;
    const N = 128;
    const cells = [];
    for (let i = 0; i < N; i++) { const c = document.createElement('i'); grid.appendChild(c); cells.push(c); }

    const span = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
    // Each query keeps 32 of 128 blocks (25%), always including the most recent ones.
    const scenes = [
      { q: 'How many times does the abseiling scene appear?', on: [...span(37, 45), ...span(69, 79), ...span(103, 111), ...span(125, 127)], key: [41, 74, 107] },
      { q: 'What happens after the helicopter takes off?', on: [...span(9, 26), ...span(52, 62), ...span(125, 127)], key: [17] },
      { q: 'What color is the small square in the corner?', on: [...span(86, 90), ...span(14, 19), ...span(48, 53), ...span(64, 69), ...span(110, 115), ...span(125, 127)], key: [88] },
      { q: 'Why does the woman get off the truck?', on: [...span(0, 15), ...span(30, 37), ...span(94, 98), ...span(125, 127)], key: [6] },
    ];

    let idx = 0, timer = null;
    function apply(s) {
      const on = new Set(s.on), key = new Set(s.key);
      cells.forEach((c, i) => {
        c.style.transitionDelay = reduceMotion ? '0ms' : `${(i % 32) * 9 + Math.floor(i / 32) * 14}ms`;
        c.classList.toggle('on', on.has(i));
        c.classList.toggle('ev', key.has(i));
      });
      count.textContent = on.size;
    }
    function next() {
      idx = (idx + 1) % scenes.length;
      q.classList.add('fade');
      setTimeout(() => { q.textContent = scenes[idx].q; q.classList.remove('fade'); apply(scenes[idx]); }, 320);
    }
    apply(scenes[0]);
    const start = () => { if (!timer) timer = setInterval(next, 3800); };
    const stop = () => { clearInterval(timer); timer = null; };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? start() : stop())), { threshold: 0.2 }).observe(grid);
    } else start();
  })();

  /* ================================================================ RESULTS */
  responsive($('#chartDelta'), (box, W) => divergingBars(box, W, {
    aria: 'Change in six-benchmark average versus dense fine-tuning. LeBA: +0.9, +0.4, +0.6, +2.1 points. MoBA: −0.9 and −1.7 points.',
    domain: [-2.2, 2.6], ticks: [-2, -1, 0, 1, 2],
    rows: [
      { label: 'Qwen2.5-VL-3B', dense: 52.7, items: [
        { name: 'LeBA', color: C.leba, value: 53.6, delta: 0.9 },
        { name: 'MoBA', color: C.mean, value: 51.8, delta: -0.9 } ] },
      { label: 'Qwen2.5-VL-7B', dense: 56.9, items: [
        { name: 'LeBA', color: C.leba, value: 57.3, delta: 0.4 },
        { name: 'MoBA', color: C.mean, value: 55.2, delta: -1.7 } ] },
      { label: 'Qwen3-VL-8B', dense: 64.4, items: [ { name: 'LeBA', color: C.leba, value: 65.0, delta: 0.6 } ] },
      { label: 'InternVL2-2B', dense: 41.6, items: [ { name: 'LeBA', color: C.leba, value: 43.7, delta: 2.1 } ] },
    ],
  }));

  // full benchmark breakdown (Table 1 of the paper)
  const BENCH = ['MLVU', 'VideoMME', 'LongVideoBench', 'LVBench', 'MVBench', 'VSIBench', 'Avg.'];
  const GROUPS = {
    'Qwen2.5-VL-3B': {
      rows: [
        ['Dense SFT', 'dense', [65.2, 60.3, 53.6, 43.1, 64.9, 29.3, 52.7]],
        ['+ FastV', 'token reduction', [64.4, 62.9, 50.9, 44.5, 65.1, 28.7, 52.7]],
        ['+ ToMe', 'token reduction', [63.7, 61.9, 51.8, 43.6, 64.2, 29.6, 52.5]],
        ['+ FrameFusion', 'token reduction', [64.4, 62.5, 51.4, 44.0, 63.4, 28.5, 52.4]],
        ['+ VideoNSA', 'sparse', [64.6, 62.2, 51.8, 44.2, 65.5, 28.3, 52.8]],
        ['+ MoBA', 'sparse 25%', [62.7, 62.2, 50.6, 43.2, 65.3, 26.7, 51.8]],
        ['+ LeBA (ours)', 'sparse 25%', [66.7, 62.0, 54.8, 44.3, 65.6, 28.2, 53.6], true],
      ],
      note: 'VideoNSA is post-trained with the same data and recipe as LeBA. MoBA and LeBA share data, recipe, block size and budget.',
    },
    'Qwen2.5-VL-7B': {
      rows: [
        ['Dense SFT', 'dense', [68.1, 64.7, 59.8, 45.2, 67.0, 36.7, 56.9]],
        ['+ FastV', 'token reduction', [65.7, 66.0, 60.8, 43.3, 67.0, 39.2, 57.0]],
        ['+ ToMe', 'token reduction', [66.1, 65.8, 60.8, 43.1, 67.2, 38.7, 57.0]],
        ['+ FrameFusion', 'token reduction', [66.3, 66.1, 61.1, 42.8, 66.8, 39.3, 57.1]],
        ['+ MoBA', 'sparse 25%', [64.7, 63.4, 58.3, 42.3, 67.5, 34.8, 55.2]],
        ['+ LeBA (ours)', 'sparse 25%', [69.1, 66.3, 59.8, 46.5, 65.6, 36.8, 57.3], true],
      ],
      note: 'VideoNSA (reported on the MLVU test split, without a six-benchmark average) is omitted here; see the paper.',
    },
    'Qwen3-VL-8B': {
      rows: [
        ['Dense SFT', 'dense', [74.7, 70.1, 61.8, 51.2, 70.2, 58.3, 64.4]],
        ['+ LeBA (ours)', 'sparse 25%', [76.4, 69.6, 65.1, 51.4, 68.2, 59.0, 65.0], true],
      ],
      note: 'Same post-training data, recipe and number of steps for both rows.',
    },
    'InternVL2-2B': {
      rows: [
        ['Dense SFT', 'dense', [49.5, 43.2, 44.6, 33.4, 57.3, 21.4, 41.6]],
        ['+ LeBA (ours)', 'sparse 25%', [51.3, 45.9, 47.3, 37.6, 56.8, 23.4, 43.7], true],
      ],
      note: 'Each frame is split into 16 blocks of 16 tokens; frame labels and markers stay always visible.',
    },
  };
  (function benchTable() {
    const tabs = $('#backboneTabs'), table = $('#benchTable'), note = $('#benchNote');
    if (!tabs) return;
    const names = Object.keys(GROUPS);
    function render(name) {
      const g = GROUPS[name];
      const best = BENCH.map((_, j) => Math.max(...g.rows.map((r) => r[2][j]).filter((v) => v != null)));
      let h = '<thead><tr><th>Method</th>' + BENCH.map((b, j) => `<th class="${j === 6 ? 'avg' : ''}">${b}</th>`).join('') + '</tr></thead><tbody>';
      g.rows.forEach(([label, tag, vals, ours]) => {
        h += `<tr class="${ours ? 'ours' : ''}"><td>${esc(label)}<span class="tag">${esc(tag)}</span></td>` +
          vals.map((v, j) => v == null ? '<td class="na">–</td>'
            : `<td class="${v === best[j] ? 'best' : ''} ${j === 6 ? 'avg' : ''}">${v.toFixed(1)}</td>`).join('') + '</tr>';
      });
      table.innerHTML = h + '</tbody>';
      note.textContent = g.note;
      [...tabs.children].forEach((b) => b.setAttribute('aria-selected', b.dataset.name === name));
    }
    names.forEach((n) => {
      const b = document.createElement('button');
      b.type = 'button'; b.role = 'tab'; b.dataset.name = n; b.textContent = n;
      b.addEventListener('click', () => render(n));
      tabs.appendChild(b);
    });
    render(names[0]);
  })();

  /* ================================================================ NEEDLE */
  function meters(box, rows) {
    if (!box) return;
    box.innerHTML = rows.map((r) => `
      <div class="meter-row">
        <span class="meter-name ${r.hi ? 'strong' : ''}">${r.name}</span>
        <span class="meter-track">
          <i class="meter-fill" style="background:${r.color}" data-w="${r.value}"></i>
          <span class="meter-chance" style="left:25%">${r.first ? '<span>chance</span>' : ''}</span>
        </span>
        <span class="meter-val ${r.hi ? '' : 'soft'}">${r.value.toFixed(1)}%</span>
      </div>`).join('');
  }
  meters($('#meterNative'), [
    { name: 'MoBA', value: 58.5, color: C.mean, first: true },
    { name: 'LeBA', value: 80.8, color: C.leba, hi: true },
  ]);
  meters($('#meterIndex'), [
    { name: 'MoBA', value: 23.0, color: C.mean, first: true },
    { name: 'LeBA', value: 55.1, color: C.leba, hi: true },
  ]);

  responsive($('#chartNiah'), (box, W) => lineChart(box, W, {
    aria: 'V-NIAH accuracy from 7K to 221K visual tokens. Clue Token leads mean pooling at every length.',
    x: ['7K', '14K', '28K', '55K', '110K', '221K'], xTitle: 'Visual context length (tokens)',
    yMin: 20, yMax: 80, yTicks: [20, 40, 60, 80], yFmt: (v) => `${v}%`,
    tipTitle: (x) => `${x} visual tokens`, vFmt: (v) => `${v.toFixed(1)}%`,
    right: 70, rightNarrow: 50,
    series: [
      { name: 'Dense SFT', color: C.dense, dash: '5 4', values: [55.5, 45.3, 41.4, 32.8, 28.5, 25.4], marker: false, width: 2 },
      { name: 'Mean pooling', color: C.mean, values: [67.2, 66.8, 63.3, 57.0, 41.4, 36.7], endLabel: '36.7', endDy: 6 },
      { name: 'Clue Token (LeBA)', color: C.leba, values: [75.4, 69.1, 70.7, 59.4, 48.8, 38.7], endLabel: '38.7', endDy: -6 },
    ],
  }));

  /* ================================================================ EFFICIENCY */
  responsive($('#chartTrain'), (box, W) => lineChart(box, W, {
    aria: 'Training attention latency per layer. At 128K: dense 1573 ms, LeBA g=16 154 ms, LeBA g=128 34 ms.',
    x: ['8K', '16K', '32K', '64K', '128K'], xTitle: 'Context length',
    yMin: 0, yMax: 1600, yTicks: [0, 400, 800, 1200, 1600], yFmt: (v) => v.toLocaleString('en-US'),
    tipTitle: (x) => `${x} context`, vFmt: (v) => `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ms`,
    left: 50, right: 92, rightNarrow: 80, height: 300,
    series: [
      { name: 'Dense FA2', color: C.dense, values: [7.65, 25.03, 96.75, 387.88, 1573.44], endLabel: '1,573 ms' },
      { name: 'LeBA g=16', color: C.leba, values: [1.88, 4.49, 13.08, 42.42, 154.48], endLabel: '10.2×', endDy: -5 },
      { name: 'LeBA g=128', color: C.lebaDeep, values: [1.53, 2.75, 5.82, 13.2, 33.97], endLabel: '46.3×', endDy: 6 },
    ],
  }));

  responsive($('#chartPrefill'), (box, W) => lineChart(box, W, {
    aria: 'Prefill operator latency per layer at a 25% budget. At 128K: dense 333 ms, LeBA g=16 246 ms, LeBA g=128 181 ms.',
    x: ['32K', '64K', '128K'], xTitle: 'Context length',
    yMin: 0, yMax: 350, yTicks: [0, 100, 200, 300], yFmt: (v) => v,
    tipTitle: (x) => `${x} context`, vFmt: (v) => `${v.toFixed(2)} ms`,
    left: 44, right: 82, rightNarrow: 72, height: 300,
    series: [
      { name: 'Dense FA2', color: C.dense, values: [20.79, 80.41, 333.25], endLabel: '333 ms' },
      { name: 'LeBA g=16', color: C.leba, values: [17.21, 60.42, 246.16], endLabel: '1.35×' },
      { name: 'LeBA g=128', color: C.lebaDeep, values: [12.47, 46.37, 181.24], endLabel: '1.84×' },
    ],
  }));

  responsive($('#chartBudget'), (box, W) => lineChart(box, W, {
    aria: 'Six-benchmark average versus selection budget: 49.03 at 1.56%, 50.3 at 3.13%, 51.36 at 6.25%, 52.30 at 12.5%, 52.67 at 25%.',
    x: ['1.56%', '3.13%', '6.25%', '12.5%', '25%'], xTitle: 'Nominal selection budget (share of visual tokens each query reads)',
    yMin: 48, yMax: 54, yTicks: [48, 49, 50, 51, 52, 53, 54],
    tipTitle: (x) => `${x} budget`, vFmt: (v) => v.toString(),
    right: 64, rightNarrow: 52,
    refs: [
      { y: 53.17, color: C.ink3, dash: '2 4', label: 'Dense attention, same LeBA weights · 53.17', anchor: 'start', tip: 'Dense, same weights' },
      { y: 51.08, color: C.dense, dash: '6 4', label: 'Dense SFT · 51.08', below: true, tip: 'Dense SFT' },
    ],
    series: [
      { name: 'LeBA', color: C.leba, values: [49.03, 50.3, 51.36, 52.3, 52.67], endLabel: '52.67' },
    ],
  }));

  /* ================================================================ INSIGHTS */
  const EXAMPLES = [
    {
      tab: 'Abseiling', task: 'MLVU · Count', img: 'assets/img/ex_abseiling.webp',
      q: "In this video, how many times does the scene of the 'abseiling' action appear in total?",
      a: 'Answer (C) 3 · LeBA predicts (C) 3',
      clue: [['绳', 'rope', 0.95], ['␣ropes', '', 0.01], ['缆', 'cable', 0.01]],
      mean: [['绳', 'rope', 0.03], ['缰', 'rein', 0.02], ['␣vue', '', 0.01]],
    },
    {
      tab: 'Javelin', task: 'MLVU · Count', img: 'assets/img/ex_javelin.webp',
      q: "Throughout this video, what is the total count of occurrences for the scene featuring the 'javelin throw' action?",
      clue: [['␣jav', 'javelin', 0.92], ['掷', 'throw', 0.03], ['Ⓡ', '', 0.01]],
      mean: [['␣Throws', '', 0.04], ['␣jav', '', 0.02], ['Ⓡ', '', 0.01]],
    },
    {
      tab: 'Cabinet', task: 'MLVU · Plot QA', img: 'assets/img/ex_cabinet.webp',
      q: 'Why are the two men in the video looking for a cabinet shop?',
      clue: [['柜', 'cabinet', 0.78], ['橱柜', 'cupboard', 0.06], ['Drawer', '', 0.04]],
      mean: [['␣lesb', '', 0.01], ['␣coraz', '', 0.01], ['␣urz', '', 0.01]],
    },
    {
      tab: 'Toad', task: 'MLVU · Needle QA', img: 'assets/img/ex_frog.webp',
      q: 'What is the state of movement of the American toad at the mouth of the den in the video?',
      clue: [['蛙', 'frog', 0.74], ['␣potrà', '', 0.06], ['␣frog', '', 0.01]],
      mean: [['(LP', '', 0.01], ['␣retal', '', 0.01], ['␣生命周期', 'life cycle', 0.01]],
    },
  ];
  (function examples() {
    const tabs = $('#exampleTabs'), box = $('#example');
    if (!tabs) return;
    const words = (list, color, strong) => list.map(([w, g, p], i) => `
      <div class="word-row">
        <span class="word ${strong && i === 0 ? '' : 'dim'}" title="${esc(w)}">${esc(w)}${g ? `<span class="gloss">(${esc(g)})</span>` : ''}</span>
        <span class="word-bar"><i style="background:${color}" data-w="${Math.max(p * 100, 1.5)}"></i></span>
        <span class="word-p ${strong && i === 0 ? '' : 'dim'}">${p.toFixed(2)}</span>
      </div>`).join('');
    function render(i) {
      const e = EXAMPLES[i];
      box.innerHTML = `
        <div>
          <div class="example-media">
            <img src="${e.img}" alt="Video frame with the decoded block outlined in red" width="420" height="323">
            <span class="example-task">${esc(e.task)}</span>
          </div>
          <p class="example-q"><span class="q">Q</span>${esc(e.q)}</p>
          ${e.a ? `<p class="example-a">${esc(e.a)}</p>` : ''}
        </div>
        <div class="decode">
          <div class="decode-group"><h4><span class="dot" style="background:${C.leba}"></span>Clue Token</h4>${words(e.clue, C.leba, true)}</div>
          <div class="decode-group"><h4><span class="dot" style="background:${C.mean}"></span>Block mean, same block</h4>${words(e.mean, C.mean, false)}</div>
        </div>`;
      requestAnimationFrame(() => requestAnimationFrame(() =>
        box.querySelectorAll('.word-bar i').forEach((b) => { b.style.width = b.dataset.w + '%'; })));
      [...tabs.children].forEach((b, k) => b.setAttribute('aria-selected', k === i));
    }
    EXAMPLES.forEach((e, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.role = 'tab'; b.textContent = e.tab;
      b.addEventListener('click', () => render(i));
      tabs.appendChild(b);
    });
    render(0);
  })();

  /* ================================================================ ABLATIONS */
  responsive($('#chartTraining'), (box, W) => dotPlot(box, W, {
    aria: 'Five-benchmark average by post-training strategy. Clue Bottleneck Learning 50.20; the alternatives score 47.50 to 48.59.',
    metric: 'Avg. (5 benchmarks)', domain: [46.5, 51], ticks: [47, 48, 49, 50, 51],
    rows: [
      { label: 'Clue Bottleneck (LeBA)', value: 50.2, hi: true, note: 'Raw tokens of earlier blocks: never' },
      { label: 'Layer-wise mixing', value: 48.59, note: 'Raw access: in half of the layers' },
      { label: 'Gated branches', value: 48.46, note: 'Raw access: throughout (NSA-style)' },
      { label: 'Two-stage training', value: 47.87, note: 'Raw access: last 30% of steps' },
      { label: 'Joint softmax', value: 47.66, note: 'Raw access: throughout' },
      { label: 'Hard top-k training', value: 47.5, note: 'Raw access: throughout' },
    ],
  }));

  responsive($('#chartRouter'), (box, W) => dotPlot(box, W, {
    aria: 'Six-benchmark average by block selection rule. Clue routing 52.7, random 51.4, uniform 51.2, recent 47.9.',
    metric: 'Avg. (6 benchmarks)', domain: [47, 53.5], ticks: [47, 49, 51, 53],
    rows: [
      { label: 'Clue routing (LeBA)', value: 52.7, hi: true, display: '52.7' },
      { label: 'Random', value: 51.4, err: 0.1, display: '51.4', note: 'Mean ± std over three seeds' },
      { label: 'Uniform', value: 51.2, display: '51.2', note: 'Evenly spaced blocks' },
      { label: 'Recent', value: 47.9, display: '47.9', note: 'The blocks just before the query' },
    ],
  }));

  /* ================================================================ PAGE CHROME */
  // reveal on scroll (+ start meter animations)
  const fillMeters = (root) => root.querySelectorAll('.meter-fill').forEach((f) => { f.style.width = f.dataset.w + '%'; });
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        fillMeters(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach((r) => io.observe(r));
  } else {
    reveals.forEach((r) => { r.classList.add('in'); fillMeters(r); });
  }

  // nav: hairline on scroll + active section
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const links = [...document.querySelectorAll('.nav-links a')];
  if ('IntersectionObserver' in window) {
    const map = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const so = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.remove('active'));
        const a = map.get(e.target.id);
        if (a) a.classList.add('active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) so.observe(s); });
  }

  // BibTeX copy
  const copyBtn = $('#copyBib');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const text = $('#bibtex').textContent;
    try { await navigator.clipboard.writeText(text); copyBtn.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents($('#bibtex')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copyBtn.textContent = 'Selected'; }
    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
  });

})();
