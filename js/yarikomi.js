// やり込み要素：実績（勲章）・称号の熟練度・デイリーミッション
// 画面は main.js。ここはデータと計算だけ。
import { AREAS, TITLES } from './data.js?v=1.10.0';
const c0 = (area) => TITLES.filter((t) => t.area === area).length; // エリア限定の称号の数

// ---- 称号の熟練度（同じ称号を引いた回数で★が上がる） ----
export const STAR_AT = [1, 3, 10, 30, 100, 300]; // ★0〜★5 に必要な所持数
export const STAR_BONUS = 0.04;                     // 装備中のメイン称号：★1つにつき HP・攻撃・防御 +4%
export const starOf = (count) => { let s = -1; STAR_AT.forEach((n, i) => { if ((count || 0) >= n) s = i; }); return Math.max(0, s); };
export const nextStarAt = (count) => STAR_AT.find((n) => (count || 0) < n) ?? null;
export const stars = (s) => '★'.repeat(s) + '☆'.repeat(5 - s);

// ---- 勲章（実績を受け取るともらえる。1個につき Luck +1%、上限 +60%） ----
export const MEDAL_LUCK = 0.01, MEDAL_CAP = 100;
export const medalLuck = (sv) => Math.min(MEDAL_CAP, sv.medals || 0) * MEDAL_LUCK;

// 実績。v(ctx) が今の値、goal が目標。段階ごとに別の実績にしている
const steps = (id, group, name, unit, v, goals, coin) => goals.map((g, i) => ({
  id: `${id}${i + 1}`, group, name: `${name} ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i]}`,
  desc: `${unit.replace('{n}', g.toLocaleString('ja-JP'))}`, v, goal: g, coins: coin(g, i),
}));
export const ACHIEVEMENTS = [
  ...steps('roll', 'ロール', 'ロールの求道者', '累計 {n} 回ロールする', (c) => c.rolls, [100, 1000, 5000, 20000, 100000], (g, i) => 50 * 4 ** i),
  ...steps('own', '図鑑', '称号コレクター', '{n} 種類の称号を集める', (c) => c.owned, [10, 25, 50, 80, 110, 140, 180, 220, 260], (g, i) => Math.round(80 * 3 ** Math.min(i, 6) * (1 + Math.max(0, i - 6)))),
  ...steps('epic', '図鑑', '紫の輝き', 'エピック以上を {n} 種類集める', (c) => c.ownedAtLeast(3), [1, 5, 15, 30], (g, i) => 150 * 4 ** i),
  ...steps('legend', '図鑑', '伝説の目撃者', 'レジェンド以上を {n} 種類集める', (c) => c.ownedAtLeast(4), [1, 5, 15], (g, i) => 600 * 4 ** i),
  ...steps('myth', '図鑑', '神話の担い手', 'ミシック以上を {n} 種類集める', (c) => c.ownedAtLeast(5), [1, 5], (g, i) => 3000 * 5 ** i),
  ...steps('exalt', '図鑑', '全界に至る', '全界級以上を {n} 種類集める', (c) => c.ownedAtLeast(6), [1, 3], (g, i) => 20000 * 5 ** i),
  ...steps('trans', '図鑑', '超越者', '超越級を {n} 種類集める', (c) => c.ownedAtLeast(7), [1], () => 200000),
  ...steps('star', '熟練', '熟練の証', '★5の称号を {n} 種類にする', (c) => c.star5, [1, 3, 10, 25], (g, i) => 300 * 4 ** i),
  ...steps('dup', '熟練', '重ね引き', '★3以上の称号を {n} 種類にする', (c) => c.star3, [5, 15, 40], (g, i) => 200 * 4 ** i),
  ...steps('coin', 'コイン', 'コイン長者', '累計 {n} コイン稼ぐ', (c) => c.coinsEarned, [1000, 10000, 100000, 1000000], (g, i) => Math.round(g / 10)),
  ...steps('pve', 'バトル', 'ステージ制覇', 'PvE を合計 {n} ステージ初クリア', (c) => c.pveCleared, [5, 15, 30, 50], (g, i) => 200 * 3 ** i),
  ...steps('boss', 'バトル', 'ボスハンター', 'エリアのボスを {n} 体倒す（初クリア）', (c) => c.bossCleared, [1, 3, 5], (g, i) => 800 * 4 ** i),
  ...steps('pvp', 'バトル', '対戦の覇者', 'PvP で {n} 勝する', (c) => c.pvpW, [1, 10, 50], (g, i) => 300 * 4 ** i),
  ...steps('link', '連携', '全部連携', '連携称号を {n} 種類ロールに追加する', (c) => c.linked, [1, 10, 30, 60, 90], (g, i) => 150 * 3 ** i),
  ...steps('daily', '毎日', '皆勤賞', 'デイリーミッションを {n} 日コンプリート', (c) => c.dailyDays, [1, 7, 30, 100], (g, i) => 200 * 3 ** i),
  ...steps('kill', 'バトル', '魔物退治', '冒険で敵を累計 {n} 体倒す', (c) => c.kills, [100, 1000, 5000, 20000, 100000], (g, i) => 150 * 4 ** i),
  ...steps('potu', 'コイン', '薬の常連', 'ポーションを累計 {n} 個使う', (c) => c.potUsed, [10, 50, 200, 1000], (g, i) => 120 * 4 ** i),
  ...steps('tree', 'ロール', '大樹を育てる', 'スキルツリーのノードを {n} 個取る', (c) => c.nodes, [10, 25, 40, 57], (g, i) => 300 * 4 ** i),
  // エリア図鑑：そのエリアでしか出ない称号を半分・全部集める
  ...AREAS.flatMap((A) => steps('zone_' + A.id, 'エリア図鑑', `${A.short}の図鑑`, `${A.name}限定の称号を {n} 種類集める`, (c) => c.areaOwn(A.id), [Math.ceil(c0(A.id) / 2), c0(A.id)], (g, i) => Math.round(200 * Math.max(1, A.m0) * (i ? 5 : 1)))),
];
export const ACH = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// ---- デイリーミッション（日付で決まる3つ。全員同じ内容） ----
export const MISSIONS = [
  { id: 'roll50', key: 'roll', goal: 50, text: '50回ロールする', coins: 60 },
  { id: 'roll300', key: 'roll', goal: 300, text: '300回ロールする', coins: 180 },
  { id: 'rare3', key: 'rare', goal: 3, text: 'レア以上を3回引く', coins: 80 },
  { id: 'epic1', key: 'epic', goal: 1, text: 'エピック以上を1回引く', coins: 150 },
  { id: 'new1', key: 'new', goal: 1, text: '新しい称号を1つ手に入れる', coins: 120 },
  { id: 'pve3', key: 'pve', goal: 3, text: 'PvE で3回勝つ', coins: 120 },
  { id: 'pve1', key: 'pve', goal: 1, text: 'PvE で1回勝つ', coins: 50 },
  { id: 'boss1', key: 'boss', goal: 1, text: 'ボスステージで勝つ', coins: 200 },
  { id: 'ghost1', key: 'ghost', goal: 1, text: 'ゴーストか PvP で1回戦う', coins: 100 },
  { id: 'potion1', key: 'potion', goal: 1, text: 'ポーションを1つ使う', coins: 70 },
  { id: 'coin500', key: 'coin', goal: 500, text: 'コインを500枚稼ぐ', coins: 100 },
];
export const DAILY_BONUS = 300; // 3つ全部達成したときの追加コイン
function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
export function missionsFor(day) {
  const out = [], used = new Set();
  for (let i = 0; out.length < 3 && i < 50; i++) {
    const m = MISSIONS[hash(day + '#' + i) % MISSIONS.length];
    if (!used.has(m.key)) { used.add(m.key); out.push(m); }
  }
  return out;
}
// 今日のデイリーを用意（日付が変わっていたら作り直す）
export function dailyOf(sv, day) {
  if (!sv.daily || sv.daily.day !== day) sv.daily = { day, p: {}, got: {}, bonus: false };
  return sv.daily;
}
