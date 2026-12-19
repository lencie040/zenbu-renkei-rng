// 封印級の見た目
// 重ね太鼓の「封印ノーツ」「封印連打」と同じ作り：黒い地・赤い粒・揺れる赤い縁・縁に貼られた封印の札（黒地に赤枠の四角）。
// 札は 200ms ごと（毎秒5回）に位置と形を引き直し、縁は常にゆらゆら揺れる。
// <canvas class="seal-fx"> を置くだけで、見えている間はここが描き続ける。
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sealCanvas = (cls = '') => `<canvas class="seal-fx ${cls}" aria-hidden="true"></canvas>`;

const rng = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };

// 角の丸い長方形の縁を細かい点の列にする（時計回り。法線は外向き）
function outline(x, y, w, h, r) {
  const pts = [], arc = (cx, cy, a0) => { for (let k = 0; k <= 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI);
  pts.push(pts[0]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, len, total: len[len.length - 1] };
}
function at(o, u) {
  const d = ((u % 1) + 1) % 1 * o.total;
  let i = 1; while (i < o.len.length - 1 && o.len[i] < d) i++;
  const [ax, ay] = o.pts[i - 1], [bx, by] = o.pts[i], seg = o.len[i] - o.len[i - 1] || 1, k = (d - o.len[i - 1]) / seg;
  const tx = (bx - ax) / seg, ty = (by - ay) / seg;
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, nx: ty, ny: -tx, a: Math.atan2(ty, tx) };
}

function paint(c, now) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c._o = null; }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const big = c.classList.contains('big'), pad = big ? 18 : 8, sq = big ? 2.2 : 1;
  const o = c._o || (c._o = outline(pad, pad, W - pad * 2, H - pad * 2, Math.min(big ? 26 : 14, (H - pad * 2) / 2)));
  const salt = c._salt || (c._salt = 1 + Math.floor(Math.random() * 9999));
  const t = REDUCED ? 0 : now;
  const time = t * 0.0025;

  // 赤い粒（縁の内側でちらつく）
  const fr0 = rng((Math.floor(t / 85) + 17) * 97 + salt);
  g.save(); g.shadowColor = '#ff1034'; g.shadowBlur = 4;
  const specks = Math.round(o.total / (big ? 7 : 9));
  for (let i = 0; i < specks; i++) {
    const p = at(o, fr0()), inward = 2 + fr0() * (big ? 26 : 12), s = 0.8 + fr0() * (big ? 3 : 1.8);
    g.fillStyle = i % 4 ? '#e51029' : '#ff8790';
    g.fillRect(p.x - p.nx * inward, p.y - p.ny * inward, s, s);
  }
  g.restore();

  // 揺れる赤い縁
  const n = Math.max(40, Math.round(o.total / 6));
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = at(o, i / n), wob = (Math.sin(i * 1.7 + time * 2) * 1.6 + Math.sin(i * 0.71 - time * 3) * 1.2) * sq;
    const x = p.x + p.nx * wob, y = p.y + p.ny * wob;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
  g.save(); g.shadowColor = '#ff1744'; g.shadowBlur = big ? 22 : 10; g.strokeStyle = '#ee1741'; g.lineWidth = big ? 3.5 : 2; g.stroke(); g.restore();
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#ff5376'; g.lineWidth = 1; g.stroke(); g.restore();

  // 封印の札：200msごとに位置と形を引き直す
  const fr = rng((REDUCED ? 12345 : Math.floor(t / 200) * 997) + salt * 131);
  const count = Math.max(8, Math.round(o.total / (big ? 70 : 46)));
  for (let i = 0; i < count; i++) {
    const p = at(o, (i + 0.5 + (fr() - 0.5) * 0.65) / count), drift = (fr() - 0.5) * 4 * sq;
    const size = (6.5 + fr() * 4) * sq, kind = Math.floor(fr() * 3), w = kind === 0 ? size * 1.8 : size, h = kind === 1 ? size * 1.8 : size;
    g.save(); g.translate(p.x + p.nx * drift, p.y + p.ny * drift); g.rotate(p.a);
    g.fillStyle = '#24000c'; g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = i % 4 === 0 ? '#ff5376' : '#ff234f'; g.lineWidth = 1.6 * Math.sqrt(sq); g.strokeRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
}

let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (now - last < 50) return; // 毎秒20回で十分
  last = now;
  if (document.hidden) return;
  for (const c of document.querySelectorAll('canvas.seal-fx')) {
    if (!c.getClientRects().length) continue; // 見えていないものは描かない
    paint(c, now);
  }
}
requestAnimationFrame(loop);
