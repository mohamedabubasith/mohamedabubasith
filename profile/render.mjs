// Draws every profile card twice (light + dark) into profile/cards/ and writes README.md.
// Cards are plain SVG with CSS keyframe animation only (GitHub shows README images with no JavaScript).
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as si from 'simple-icons';

const dir = path.dirname(new URL(import.meta.url).pathname);
const root = path.dirname(dir);
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
const dataFile = path.join(dir, 'data', 'github.json');
const real = fs.existsSync(dataFile);
const outDir = path.join(dir, 'cards');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// ---------- colours ----------
const THEMES = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', lv: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'] },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', lv: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'] },
};
if (cfg.theme) Object.assign(THEMES, cfg.theme);
const ACCENT = cfg.accent || '#E1141A';
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const ramp = (stops, n) => [...Array(n)].map((_, i) => {
  const x = (i / (n - 1)) * (stops.length - 1), k = Math.min(Math.floor(x), stops.length - 2);
  return mix(stops[k], stops[k + 1], x - k);
});

// ---------- data (real or sample) ----------
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function sampleData() {
  const days = [], end = new Date();
  for (let i = 370; i >= 0; i--) {
    const d = new Date(end); d.setUTCDate(d.getUTCDate() - i);
    days.push({ date: d.toISOString().slice(0, 10), count: rnd() < 0.3 ? 0 : Math.floor(rnd() * 12) });
  }
  return { commits: 1240, prs: 86, issues: 31, stars: 12, repos: 55, followers: 0,
    totalContributions: days.reduce((a, d) => a + d.count, 0), days,
    languages: { Python: 52, TypeScript: 21, JavaScript: 15, Dart: 6, HTML: 4, Shell: 2 } };
}
const data = real ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : sampleData();

// ---------- font (JetBrains Mono, subset per card, base64 inside the SVG) ----------
const fontDir = path.join(root, 'node_modules/@fontsource/jetbrains-mono/files');
const FONT = { 400: fs.readFileSync(path.join(fontDir, 'jetbrains-mono-latin-400-normal.woff2')),
  700: fs.readFileSync(path.join(fontDir, 'jetbrains-mono-latin-700-normal.woff2')) };
async function fontCss(text) {
  const chars = [...new Set(text + ' ')].join('');
  let css = '';
  for (const w of [400, 700]) {
    const sub = await subsetFont(FONT[w], chars, { targetFormat: 'woff2' });
    css += `@font-face{font-family:JB;font-weight:${w};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  return css;
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CW = 0.6; // JetBrains Mono advance width, in em

// ---------- card shell + shared animation ----------
const PERIOD = 12;
async function card(name, w, h, draw) {
  for (const mode of ['light', 'dark']) {
    const T = THEMES[mode];
    const texts = [];
    const t = (x, y, s, { size = 18, weight = 400, fill = T.text, anchor = 'start', cls = '', delay } = {}) => {
      texts.push(String(s));
      const st = delay !== undefined ? ` style="animation-delay:${delay.toFixed(2)}s"` : '';
      return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" class="t ${cls}"${st}>${esc(s)}</text>`;
    };
    const body = draw(T, t, mode);
    const sample = real ? '' : t(w - 24, 34, 'Sample data', { size: 13, fill: T.sub, anchor: 'end' });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<style>${await fontCss(texts.join('') + 'Sample data')}
.t{font-family:JB,ui-monospace,monospace}
.pop,.fade,.flip,.drop{animation-duration:${PERIOD}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:ease-out;transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.fade{animation-name:fade}.flip{animation-name:flip}.drop{animation-name:drop}
@keyframes pop{0%{opacity:0;transform:scale(.2)}3%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0}4%{opacity:1}86%{opacity:1}92%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}4%{opacity:1;transform:scaleX(1)}86%{opacity:1;transform:scaleX(1)}92%,100%{opacity:0;transform:scaleX(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-60px)}4%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}92%,100%{opacity:0;transform:translateY(-60px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${T.card}" stroke="${T.border}" stroke-width="2"/>
${body}
${sample}
</svg>`;
    fs.writeFileSync(path.join(outDir, `${name}-${mode}.svg`), svg);
  }
}
const sq = (x, y, s, fill, cls = '', delay, r = 2) =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s}" height="${s}" rx="${r}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${delay !== undefined ? ` style="animation-delay:${delay.toFixed(2)}s"` : ''}/>`;

// ---------- 5x7 pixel font ----------
const PX = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01111 10000 10000 10011 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
};

// ---------- icons ----------
const ICON_KEYS = { Python: 'siPython', TypeScript: 'siTypescript', JavaScript: 'siJavascript', React: 'siReact',
  'Next.js': 'siNextdotjs', 'Node.js': 'siNodedotjs', FastAPI: 'siFastapi', Docker: 'siDocker', PostgreSQL: 'siPostgresql',
  Redis: 'siRedis', 'Three.js': 'siThreedotjs', n8n: 'siN8n', Claude: 'siClaude', 'Hugging Face': 'siHuggingface',
  LangChain: 'siLangchain', 'GitHub Actions': 'siGithubactions', instagram: 'siInstagram', github: 'siGithub', gmail: 'siGmail' };
// Line icons drawn by hand where simple-icons has no logo (24x24 box, stroked).
const LINE_ICONS = {
  AWS: 'M7 17h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.3 3.9 3.9 0 0 0 7 17z',
  linkedin: 'M4 4h16v16H4z M8 10v6 M8 7.2v.1 M12 16v-6 M12 12.5a2.5 2.5 0 0 1 5 0V16',
};
function icon(name, x, y, size, color) {
  const k = ICON_KEYS[name] || ICON_KEYS[name.toLowerCase?.()];
  const s = size / 24;
  if (k && si[k]) return `<path transform="translate(${x} ${y}) scale(${s})" d="${si[k].path}" fill="${color}"/>`;
  const d = LINE_ICONS[name] || LINE_ICONS[name.toLowerCase()] || 'M4 4h16v16H4z';
  return `<path transform="translate(${x} ${y}) scale(${s})" d="${d}" fill="none" stroke="${color}" stroke-width="${2 / 1}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const LANG_COLOR = { Python: '#3572A5', TypeScript: '#3178C6', JavaScript: '#F1E05A', Dart: '#00B4AB', HTML: '#E34C26', Shell: '#89E051' };

// ---------- 1. header ----------
const ph = cfg.photo;
const N = ph.grid || 96, LV = 12;
const crop = { left: ph.left, top: ph.top, width: ph.size, height: ph.size };
// Gentle: a median filter removes beard/skin noise, a mild local contrast keeps eyes and glasses readable.
// tone "max" (drawn art): brightness = the brightest colour channel, so dark line art stands out from flat colour fills.
const base = () => sharp(path.join(dir, ph.file)).flatten({ background: '#ffffff' }).extract(crop);
const toned = ph.tone === 'max'
  ? await base().median(3).resize(N, N, { kernel: 'lanczos3' }).raw().toBuffer()
      .then(b => Buffer.from([...Array(N * N)].map((_, i) => Math.max(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]))))
  : null;
const { data: grey } = toned ? { data: toned } : await base().greyscale()
  .median(3).clahe({ width: 40, height: 40, maxSlope: 2 })
  .resize(N, N, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
const { data: alpha } = await sharp(path.join(dir, ph.file)).extract(crop).resize(N, N).ensureAlpha().extractChannel(3)
  .raw().toBuffer({ resolveWithObject: true });
let cells = [...grey].map((v, i) => (alpha[i] < 110 ? null : v / 255));
// Optional: blank out squares whose colour is close to the picture's plain background (sampled at its top-left corner).
const { data: rgb } = await sharp(path.join(dir, ph.file)).flatten({ background: '#ffffff' }).extract(crop)
  .median(3).resize(N, N, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
if (ph.keyBackground) {
  // also any extra flat colours to drop (e.g. big title letters behind the subject): "keyColors": [["#faa70b", 40], ...]
  const keys = [[[rgb[0], rgb[1], rgb[2]], ph.keyTolerance || 60],
    ...(ph.keyColors || []).map(([c, t]) => [[1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), t])];
  cells = cells.map((v, i) => (keys.some(([c, t]) => Math.hypot(rgb[i * 3] - c[0], rgb[i * 3 + 1] - c[1], rgb[i * 3 + 2] - c[2]) < t) ? null : v));
}
// Stretch the face's own range to full contrast (2nd to 98th percentile), so eyes, glasses and beard read.
const ls = cells.filter(v => v !== null).sort((a, b) => a - b);
const lo = ls[Math.floor(ls.length * 0.02)], hi = ls[Math.floor(ls.length * 0.98)];
cells = cells.map(v => (v === null ? null : Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1)))));
const photoJpeg = ph.embed ? (await sharp(path.join(dir, ph.file)).extract(crop).resize(736, 736).webp({ quality: 82, alphaQuality: 90 }).toBuffer()).toString('base64') : '';
await card('header', 1280, 420, (T, t, mode) => {
  const shades = ramp(mode === 'light' ? ['#F6E4DE', ...T.lv.slice(1), '#3A0507'] : ['#2A1112', ...T.lv.slice(1), '#FFB3B0'], LV);
  let s = '';
  const area = 368, cell = area / N, size = cell * 0.84, ox = 40, oy = 26;
  if (ph.embed) {
    // "embed": the real picture, sharp; square tiles pop in as a mask, so it still builds up pixel by pixel.
    const G = 24, c = area / G;
    let m = '';
    for (let i = 0; i < G * G; i++) m += sq(ox + (i % G) * c, oy + Math.floor(i / G) * c, c + 2, '#fff', 'pop', ((i % G) + Math.floor(i / G)) * (2.2 / (2 * G)), 0);
    return s + `<defs><mask id="tiles" style="shape-rendering:crispEdges">${m}</mask><clipPath id="round"><rect x="${ox}" y="${oy}" width="${area}" height="${area}" rx="14"/></clipPath></defs>`
      + `<g clip-path="url(#round)"><image href="data:image/webp;base64,${photoJpeg}" x="${ox}" y="${oy}" width="${area}" height="${area}" mask="url(#tiles)"/></g>` + rest(T, t, mode);
  }
  cells.forEach((lum, i) => {
    const x = ox + (i % N) * cell, y = oy + Math.floor(i / N) * cell;
    if (lum === null) { s += sq(x, y, size, T.lv[0], '', undefined, 1); return; }
    const level = 1 + Math.round((mode === 'light' ? 1 - lum : lum ** 1.1) * (LV - 2));
    // colour "image": each square keeps the picture's own colour (clearer for drawn art); otherwise accent shades.
    const fill = ph.color === 'image' ? '#' + [0, 1, 2].map(k => rgb[i * 3 + k].toString(16).padStart(2, '0')).join('') : shades[level];
    s += sq(x, y, size, fill, 'pop', ((i % N) + Math.floor(i / N)) * (2.6 / (2 * N)), 1);
  });
  return s + rest(T, t, mode);
});
function rest(T, t, mode) {
  let s = '';
  // name: random contribution graph, then the letters light up left to right, then a soft light sweeps across
  const letters = cfg.name.toUpperCase().split('');
  const cols = letters.length * 6 - 1, gx = 470, gy = 60, gc = Math.min(22, Math.floor(760 / (cols + 2))), gs = gc - 4;
  const on = new Set();
  letters.forEach((ch, li) => (PX[ch] || PX[' ']).split(' ').forEach((row, ry) =>
    [...row].forEach((v, rx) => v === '1' && on.add(`${li * 6 + rx + 1},${ry + 1}`))));
  seed = 42;
  for (let c = 0; c < cols + 2; c++) for (let r = 0; r < 9; r++) {
    const x = gx + c * gc, y = gy + r * gc;
    s += sq(x, y, gs, T.lv[rnd() < 0.55 ? 0 : 1 + Math.floor(rnd() * 2)]);
    if (on.has(`${c},${r}`)) s += sq(x, y, gs, T.lv[mode === 'light' ? 3 : 4], 'pop', 0.6 + c * 0.09);
  }
  const sw = (cols + 2) * gc;
  s += `<defs><linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="nameclip"><rect x="${gx}" y="${gy}" width="${sw}" height="${9 * gc}"/></clipPath></defs>
<style>.sweep{animation:sweep ${PERIOD}s linear infinite;animation-delay:${(0.6 + cols * 0.09 + 0.3).toFixed(2)}s}@keyframes sweep{0%{transform:translateX(-160px)}18%,100%{transform:translateX(${sw + 160}px)}}</style>
<g clip-path="url(#nameclip)"><rect class="sweep" x="${gx}" y="${gy}" width="140" height="${9 * gc}" fill="url(#sweep)"/></g>`;
  const ty = gy + 9 * gc + 52;
  s += t(gx, ty, cfg.role, { size: 30, weight: 700, cls: 'fade', delay: 1.2 });
  s += t(gx, ty + 44, `${cfg.location}  ·  github.com/${cfg.username}`, { size: 20, fill: T.sub, cls: 'fade', delay: 1.5 });
  return s;
}

// ---------- 2. about (git log --graph) ----------
const shortHash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7); };
const ROW = 54;
const aboutH = 96 + cfg.about.length * ROW;
await card('about', 1280, aboutH, (T, t) => {
  let s = t(40, 52, '$ git log --graph --oneline', { size: 20, weight: 700, fill: T.sub });
  const x0 = 60, y0 = 100, L = (cfg.about.length - 1) * ROW;
  s += `<style>.branch{stroke-dasharray:${L};animation:branch ${PERIOD}s ease-out infinite}@keyframes branch{0%{stroke-dashoffset:${L}}25%,86%{stroke-dashoffset:0}92%,100%{stroke-dashoffset:${L}}}@media (prefers-reduced-motion:reduce){.branch{animation:none;stroke-dashoffset:0}}</style>`;
  s += `<path class="branch" d="M${x0} ${y0} V${y0 + L}" stroke="${ACCENT}" stroke-width="4" stroke-linecap="round"/>`;
  cfg.about.forEach((c, i) => {
    const y = y0 + i * ROW, d = 0.2 + i * 0.6;
    s += sq(x0 - 9, y - 9, 18, ACCENT, 'pop', d, 4);
    s += t(x0 + 30, y + 7, shortHash(c.message), { size: 20, weight: 700, fill: ACCENT, cls: 'fade', delay: d });
    let mx = x0 + 30 + 8 * 20 * CW + 14;
    if (i === 0) { s += t(mx, y + 7, '(HEAD -> main)', { size: 20, weight: 700, fill: T.text, cls: 'fade', delay: d }); mx += 15 * 20 * CW; }
    s += t(mx, y + 7, c.message, { size: 20, cls: 'fade', delay: d });
    s += t(1240, y + 7, c.date, { size: 18, fill: T.sub, anchor: 'end', cls: 'fade', delay: d });
  });
  return s;
});

// ---------- 3. stack ----------
const tiles = cfg.stack.slice(0, 16), perRow = 8, tw = 140, tg = 10.5;
const stackH = 84 + Math.ceil(tiles.length / perRow) * (tw + tg) + 16;
await card('stack', 1280, stackH, (T, t) => {
  let s = t(40, 52, '$ ls ~/stack', { size: 20, weight: 700, fill: T.sub });
  tiles.forEach((name, i) => {
    const x = 40 + (i % perRow) * (tw + tg), y = 76 + Math.floor(i / perRow) * (tw + tg), d = i * 0.18;
    s += `<g class="flip" style="animation-delay:${d.toFixed(2)}s"><rect x="${x}" y="${y}" width="${tw}" height="${tw}" rx="12" fill="${T.lv[0]}" stroke="${T.border}" stroke-width="2"/>`;
    s += icon(name, x + tw / 2 - 22, y + 26, 44, T.text);
    s += t(x + tw / 2, y + tw - 24, name, { size: name.length > 12 ? 13 : 15, weight: 700, anchor: 'middle' }) + '</g>';
  });
  return s;
});

// ---------- 4. stats (half) ----------
const STATS = [['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
const maxLog = Math.log10(Math.max(...STATS.map(x => x[1])) + 1);
await card('stats', 630, 400, (T, t) => {
  let s = t(30, 48, '$ git stats', { size: 20, weight: 700, fill: T.sub });
  STATS.forEach(([label, v], i) => {
    const x = 50 + i * 112, base = 330, blocks = Math.max(1, Math.round((Math.log10(v + 1) / maxLog) * 10));
    for (let b = 0; b < blocks; b++)
      s += sq(x, base - (b + 1) * 21, 70, T.lv[Math.min(4, 1 + Math.floor((b / 10) * 4))], 'drop', i * 0.4 + b * 0.08, 4).replace('height="70"', 'height="17"');
    s += t(x + 35, base - blocks * 21 - 14, v.toLocaleString('en-US'), { size: 22, weight: 700, anchor: 'middle', cls: 'fade', delay: i * 0.4 + blocks * 0.08 });
    s += t(x + 35, base + 34, label, { size: 16, fill: T.sub, anchor: 'middle' });
  });
  return s;
});

// ---------- 5. languages (half) ----------
const langTotal = Object.values(data.languages).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
const top = langs.slice(0, 5).map(([n, v]) => [n, v / langTotal * 100]);
const otherPct = Math.max(0, 100 - top.reduce((a, x) => a + x[1], 0));
if (otherPct >= 0.5) top.push(['Other', otherPct]);
let counts = top.map(x => Math.floor(x[1]));
let left = 100 - counts.reduce((a, b) => a + b, 0);
top.map((x, i) => [x[1] - Math.floor(x[1]), i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => counts[i]++);
await card('languages', 630, 400, (T, t) => {
  const pal = [T.lv[3], T.lv[4], T.lv[2], T.lv[1], mix(T.lv[2], T.sub, 0.5), T.lv[0]];
  let s = t(30, 48, '$ git languages', { size: 20, weight: 700, fill: T.sub });
  let k = 0;
  counts.forEach((c, li) => { for (let j = 0; j < c; j++, k++)
    s += sq(30 + (k % 10) * 28, 74 + Math.floor(k / 10) * 28, 24, pal[li], 'pop', k * 0.035, 3); });
  top.forEach(([n, p], li) => {
    const y = 96 + li * 46;
    s += sq(352, y - 16, 18, pal[li], '', undefined, 3);
    s += t(382, y, n, { size: 18, weight: 700 });
    s += t(600, y, `${p.toFixed(1)}%`, { size: 18, fill: T.sub, anchor: 'end' });
  });
  return s;
});

// ---------- 6. streak ----------
const days = data.days.slice(-371);
let longest = { len: 0, start: 0 }, run = 0;
days.forEach((d, i) => { run = d.count > 0 ? run + 1 : 0; if (run > longest.len) longest = { len: run, start: i - run + 1 }; });
let cur = 0;
for (let i = days.length - 1; i >= 0; i--) { if (days[i].count > 0) cur++; else if (i === days.length - 1) continue; else break; }
const nz = days.map(d => d.count).filter(Boolean).sort((a, b) => a - b);
const q = p => nz[Math.floor(p * (nz.length - 1))] || 1;
const lvl = c => (c === 0 ? 0 : c <= q(0.25) ? 1 : c <= q(0.5) ? 2 : c <= q(0.75) ? 3 : 4);
const fmt = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
await card('streak', 1280, 330, (T, t) => {
  let s = t(40, 52, '$ git streak', { size: 20, weight: 700, fill: T.sub });
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const pos = i => { const k = i + firstDow; return [40 + Math.floor(k / 7) * 15.4, 84 + (k % 7) * 15.4]; };
  days.forEach((d, i) => { const [x, y] = pos(i); s += sq(x, y, 12, T.lv[lvl(d.count)]); });
  for (let j = 0; j < longest.len; j++) {
    const [x, y] = pos(longest.start + j);
    s += `<rect x="${x - 1.5}" y="${y - 1.5}" width="15" height="15" rx="3" fill="${mode2acc(T)}" stroke="${T.text}" stroke-width="1.5" class="pop" style="animation-delay:${(0.3 + j * Math.min(0.12, 5 / longest.len)).toFixed(2)}s"/>`;
  }
  const X = 900;
  const st = (y, big, label, sub, d) => t(X, y, big, { size: 40, weight: 700, cls: 'fade', delay: d }) +
    t(X, y + 26, label, { size: 16, weight: 700, fill: ACCENT, cls: 'fade', delay: d }) + (sub ? t(X, y + 48, sub, { size: 14, fill: T.sub, cls: 'fade', delay: d }) : '');
  s += st(110, data.totalContributions.toLocaleString('en-US'), 'contributions, last year', '', 0.2);
  s += st(190, `${cur} day${cur === 1 ? "" : "s"}`, 'current streak', '', 0.5);
  s += st(260, `${longest.len} day${longest.len === 1 ? "" : "s"}`, 'longest streak', longest.len ? `${fmt(days[longest.start].date)} - ${fmt(days[longest.start + longest.len - 1].date)}` : '', 0.8);
  return s;
});
function mode2acc(T) { return T.lv[3]; }

// ---------- 7. projects ----------
await card('projects', 1280, 110, (T, t) =>
  t(40, 52, '$ ls ~/projects', { size: 20, weight: 700, fill: T.sub }) + t(40, 84, 'Four things I built. Each card opens the repo.', { size: 18, cls: 'fade', delay: 0.2 }));
const wrap = (s, n) => s.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; (l + ' ' + w).trim().length > n ? ls.push(w) : (ls[ls.length - 1] = (l + ' ' + w).trim()); return ls; }, ['']);
for (const [i, p] of cfg.projects.slice(0, 4).entries()) {
  await card(`project-${i + 1}`, 630, 230, (T, t) => {
    let s = sq(30, 30, 18, ACCENT, 'pop', 0.1, 4) + t(60, 45, p.name, { size: p.name.length > 24 ? 19 : 22, weight: 700, cls: 'fade', delay: 0.2 });
    wrap(p.description, 50).forEach((l, j) => { s += t(30, 92 + j * 28, l, { size: 18, fill: T.sub, cls: 'fade', delay: 0.4 + j * 0.15 }); });
    s += `<circle cx="38" cy="190" r="8" fill="${LANG_COLOR[p.language] || T.sub}"/>` + t(54, 196, p.language, { size: 16 });
    let x = 70 + p.language.length * 16 * CW + 24;
    for (const tag of p.tags) {
      const w = tag.length * 15 * CW + 24;
      s += `<g class="pop" style="animation-delay:0.8s"><rect x="${x}" y="176" width="${w}" height="28" rx="14" fill="${T.lv[0]}" stroke="${T.border}"/>` + t(x + w / 2, 195, tag, { size: 15, anchor: 'middle' }) + '</g>';
      x += w + 10;
    }
    return s;
  });
}

// ---------- 8. links ----------
for (const [i, l] of cfg.links.slice(0, 4).entries()) {
  await card(`link-${i + 1}`, 300, 96, (T, t) =>
    `<g class="pop" style="animation-delay:${(i * 0.2).toFixed(2)}s">${icon(l.icon, 34, 30, 36, ACCENT)}${t(88, 58, l.label, { size: 22, weight: 700 })}</g>`);
}

// ---------- 9. footer ----------
await card('footer', 1280, 210, (T, t) => {
  let s = t(40, 56, '$ git push origin main', { size: 22, weight: 700, cls: 'fade', delay: 0.1 });
  s += t(40, 96, 'Writing objects:', { size: 18, fill: T.sub, cls: 'fade', delay: 0.6 });
  for (let k = 0; k < 40; k++) s += sq(260 + k * 24, 80, 18, T.lv[Math.min(4, 1 + Math.floor(k / 10))], 'pop', 0.8 + k * 0.07, 3);
  s += t(40, 160, 'Everything up-to-date', { size: 22, weight: 700, fill: ACCENT, cls: 'fade', delay: 0.8 + 40 * 0.07 + 0.2 });
  return s;
});

// ---------- README ----------
// Direct raw links: GitHub's relative /raw/ links redirect there and drop ?v=, so browsers kept old copies.
const RAW = `https://raw.githubusercontent.com/${cfg.username}/${cfg.username}/main/profile/cards`;
const pic = (name, alt, width, href) => {
  // ?v=<content hash>: a changed card gets a new link, so browsers never show an old cached copy.
  const v = m => crypto.createHash('sha1').update(fs.readFileSync(path.join(outDir, `${name}-${m}.svg`))).digest('hex').slice(0, 8);
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="${RAW}/${name}-dark.svg?v=${v('dark')}"><img src="${RAW}/${name}-light.svg?v=${v('light')}" alt="${esc(alt)}" width="${width}"></picture>`;
  return href ? `<a href="${esc(href)}">${img}</a>` : img;
};
const readme = `<!-- Built by profile/render.mjs from profile/config.json. Edit the config, not this file. -->
<p align="center">
${pic('header', `${cfg.fullName}: ${cfg.role}, ${cfg.location}`, '100%')}
${pic('about', 'About me, as a git log: ' + cfg.about.map(a => `${a.message} (${a.date})`).join('; '), '100%')}
${pic('stack', 'My stack: ' + cfg.stack.join(', '), '100%')}
${pic('stats', `GitHub stats: ${STATS.map(([l, v]) => `${v} ${l}`).join(', ')}`, '49%')} ${pic('languages', 'Languages: ' + top.map(([n, p]) => `${n} ${p.toFixed(1)}%`).join(', '), '49%')}
${pic('streak', `${data.totalContributions} contributions in the last year; current streak ${cur} days, longest ${longest.len} days`, '100%')}
${pic('projects', 'Projects', '100%')}
${cfg.projects.slice(0, 4).map((p, i) => pic(`project-${i + 1}`, `${p.name}: ${p.description}`, '49%', p.url)).join(' ')}
${cfg.links.slice(0, 4).map((l, i) => pic(`link-${i + 1}`, l.label, '23%', l.url)).join(' ')}
${pic('footer', 'git push origin main: Everything up-to-date', '100%')}
</p>
`;
fs.writeFileSync(path.join(root, 'README.md'), readme);
console.log(`rendered ${fs.readdirSync(outDir).length} cards (${real ? 'real' : 'sample'} data)`);
