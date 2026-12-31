// ```chart
// type: bar | line | pie
// title: Sales
// Jan: 12, 9
// Feb: 15, 11
// ```
const NS = 'http://www.w3.org/2000/svg';
const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];
const make = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };

/** The number in a value like "12 people", "-$5", "1 200 €" or "1e3". NaN if there is none, or more than one. */
function number(v) {
  if (!v.trim()) return 0;
  const m = /([-+]?)[\s\p{Sc}]*(\d(?:[\s'’_]*\d)*(?:\.\d*)?|\.\d+)(e[-+]?\d+(?![\p{L}\d]))?/iu.exec(v);
  if (!m || /(?<!\p{L})\d/u.test(v.slice(m.index + m[0].length))) return NaN;
  return Number(m[1] + m[2].replace(/[\s'’_]/g, '') + (m[3] ?? ''));
}
function read(text) {
  const c = { type: 'bar', title: '', names: [], rows: [] };
  for (const line of text.split('\n')) {
    // A time can be the label. Keep the first colon for directives like "title: Lunch: a survey".
    const m = /^\s*(\d{1,2}:\d{2}(?::\d{2})?|.+?)\s*:\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'type') c.type = m[2].toLowerCase();
    else if (key === 'title') c.title = m[2];
    else if (key === 'names') c.names = m[2].split(',').map((s) => s.trim());
    else {
      if (/\d,\d{3}(?!\d)/.test(m[2])) throw new Error(`Write "1200" for one number or "1, 200" for two. Check this line: "${line.trim()}"`);
      c.rows.push({ label: m[1], values: m[2].split(',').map(number), line: line.trim() });
    }
  }
  if (!c.rows.length) throw new Error('Write one line for each label, like "Jan: 12".');
  const bad = c.rows.find((r) => r.values.some((v) => !Number.isFinite(v)));
  if (bad) throw new Error(`Every value must be a number. Check this line: "${bad.line}"`);
  if (!['bar', 'line', 'pie'].includes(c.type)) throw new Error('The type can be bar, line or pie.');
  return c;
}
const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max || 1)); return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((v) => v >= max) ?? max; };
const show = (n) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

function draw(el, text) {
  const c = read(text);
  const W = 680; const H = c.type === 'pie' ? Math.max(320, 75 + (c.rows.length - 1) * 27) : 320;
  const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${c.title || 'Chart'}: ${c.rows.map((r) => `${r.label} ${r.values.join(', ')}`).join('; ')}` });
  const series = Math.max(...c.rows.map((r) => r.values.length));
  if (c.type === 'pie') {
    const total = c.rows.reduce((a, r) => a + Math.max(0, r.values[0]), 0);
    let at = -Math.PI / 2;
    c.rows.forEach((r, i) => {
      const part = Math.max(0, r.values[0]) / (total || 1);
      const end = at + part * Math.PI * 2;
      const cy = H / 2;
      const p = (a) => `${160 + 130 * Math.cos(a)} ${cy + 130 * Math.sin(a)}`;
      const s = part > 0.9999 ? make('circle', { cx: 160, cy, r: 130 }) : make('path', { d: `M160 ${cy}L${p(at)}A130 130 0 ${part > 0.5 ? 1 : 0} 1 ${p(end)}Z` });
      s.style.fill = COLORS[i % COLORS.length];
      // Colors repeat every six slices; fade each later round so repeats can be told apart.
      s.style.opacity = [1, 0.62, 0.38][Math.floor(i / COLORS.length) % 3];
      s.setAttribute('class', 'chart-slice');
      s.append(make('title', {}, `${r.label}: ${show(r.values[0])}`));
      svg.append(s);
      const y = 60 + i * 27;
      const k = make('rect', { x: 340, y: y - 11, width: 12, height: 12 });
      k.style.fill = COLORS[i % COLORS.length];
      k.style.opacity = s.style.opacity;
      svg.append(k, make('text', { x: 361, y, class: 'chart-label' }, `${r.label}  ${show(r.values[0])} (${Math.round(part * 100)}%)`));
      at = end;
    });
  } else {
    const all = c.rows.flatMap((r) => r.values);
    const top = nice(Math.max(0, ...all));
    const low = Math.min(0, ...all) < 0 ? -nice(-Math.min(...all)) : 0;
    const L = 56; const B = 34; const T = 14;
    const y = (v) => T + (1 - (v - low) / (top - low || 1)) * (H - T - B);
    for (let i = 0; i <= 4; i++) { const v = low + ((top - low) * i) / 4; svg.append(make('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: 'chart-grid' }), make('text', { x: L - 9, y: y(v) + 4, 'text-anchor': 'end', class: 'chart-tick' }, show(v))); }
    const step = (W - L) / c.rows.length;
    const every = Math.ceil(c.rows.length / 14);
    c.rows.forEach((r, i) => {
      if (i % every === 0) svg.append(make('text', { x: L + step * (i + 0.5), y: H - 11, 'text-anchor': 'middle', class: 'chart-tick' }, r.label));
      if (c.type === 'bar') r.values.forEach((v, s) => {
        const w = Math.min(64, (step * 0.72) / series);
        const b = make('rect', { x: L + step * (i + 0.5) - (w * series) / 2 + w * s + 1, y: Math.min(y(0), y(v)), width: Math.max(1, w - 2), height: Math.max(1, Math.abs(y(v) - y(0))) });
        b.style.fill = COLORS[s % COLORS.length];
        b.append(make('title', {}, `${r.label}${c.names[s] ? `, ${c.names[s]}` : ''}: ${show(v)}`));
        svg.append(b);
      });
    });
    if (c.type === 'line') for (let s = 0; s < series; s++) {
      const points = c.rows.map((r, i) => [L + step * (i + 0.5), r.values[s], r.label]).filter((p) => p[1] !== undefined);
      const l = make('polyline', { points: points.map(([x, v]) => `${x},${y(v)}`).join(' '), class: 'chart-line' });
      l.style.stroke = COLORS[s % COLORS.length];
      svg.append(l);
      for (const [x, v, label] of points) { const d = make('circle', { cx: x, cy: y(v), r: 3.5 }); d.style.fill = COLORS[s % COLORS.length]; d.append(make('title', {}, `${label}: ${show(v)}`)); svg.append(d); }
    }
  }
  if (c.title) { const h = document.createElement('p'); h.className = 'chart-title'; h.textContent = c.title; el.append(h); }
  if (c.names.length && c.type !== 'pie') { const k = document.createElement('p'); k.className = 'chart-key'; c.names.forEach((n, i) => { const s = document.createElement('span'); s.textContent = n; s.style.setProperty('--c', COLORS[i % COLORS.length]); k.append(s); }); el.append(k); }
  el.append(svg);
}
export default (wikeep) => wikeep.block('chart', { title: 'Chart', detail: 'Bar, line or pie', sample: 'type: bar\ntitle: Visitors\nMon: 120\nTue: 180\nWed: 150', draw });
