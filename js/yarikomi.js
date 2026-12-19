// やり込み要素：実績（勲章）・称号の熟練度・デイリーミッション
// 画面は main.js。ここはデータと計算だけ。
import { AREAS, TITLES, TREE } from './data.js?v=1.18.1';
const c0 = (area) => TITLES.filter((t) => t.area === area).length; // エリア限定の称号の数

// ---- 称号の熟練度（同じ称号を引いた回数で★が上がる） ----
export const STAR_AT = [1, 3, 10, 30, 100, 300, 1000, 3000]; // ★0〜★7 に必要な所持数（★6・★7 はツリーの「限界突破」で解禁）
export const STAR_BONUS = 0.04;                     // 装備中のメイン称号：★1つにつき HP・攻撃・防御 +4%
export const starOf = (count, max = 5) => { let s = 0; STAR_AT.forEach((n, i) => { if (i <= max && (count || 0) >= n) s = i; }); return s; };
export const nextStarAt = (count, max = 5) => STAR_AT.slice(0, max + 1).find((n) => (count || 0) < n) ?? null;
export const stars = (s, max = 5) => '★'.repeat(s) + '☆'.repeat(Math.max(0, max - s));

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
  ...steps('star7', '熟練', '限界の先へ', '★7の称号を {n} 種類にする（ツリーの「限界突破」が必要）', (c) => c.star7, [1, 5, 20], (g, i) => 5000 * 5 ** i),
  ...steps('dup', '熟練', '重ね引き', '★3以上の称号を {n} 種類にする', (c) => c.star3, [5, 15, 40], (g, i) => 200 * 4 ** i),
  ...steps('coin', 'コイン', 'コイン長者', '累計 {n} コイン稼ぐ', (c) => c.coinsEarned, [1000, 10000, 100000, 1000000], (g, i) => Math.round(g / 10)),
  ...steps('pve', 'バトル', 'ステージ制覇', 'PvE を合計 {n} ステージ初クリア', (c) => c.pveCleared, [5, 15, 30, 50], (g, i) => 200 * 3 ** i),
  ...steps('boss', 'バトル', 'ボスハンター', 'エリアのボスを {n} 体倒す（初クリア）', (c) => c.bossCleared, [1, 3, 5], (g, i) => 800 * 4 ** i),
  ...steps('pvp', 'バトル', '対戦の覇者', 'PvP で {n} 勝する', (c) => c.pvpW, [1, 10, 50], (g, i) => 300 * 4 ** i),
  ...steps('link', '連携', '全部連携', '連携称号を {n} 種類ロールに追加する', (c) => c.linked, [1, 10, 30, 60, 90], (g, i) => 150 * 3 ** i),
  ...steps('daily', '毎日', '皆勤賞', 'デイリーミッションを {n} 日コンプリート', (c) => c.dailyDays, [1, 7, 30, 100], (g, i) => 200 * 3 ** i),
  ...steps('tower', 'バトル', '塔の踏破者', '挑戦の塔で {n} 階を突破する', (c) => c.towerBest, [5, 10, 20, 30, 50, 75, 100], (g, i) => 300 * 4 ** Math.min(i, 5) * (1 + Math.max(0, i - 5))),
  ...steps('gold', 'バトル', '黄金ハンター', '黄金の敵を {n} 体倒す', (c) => c.golden, [1, 10, 50, 200], (g, i) => 500 * 4 ** i),
  ...steps('ev_xmas', 'イベント', '聖夜祭の思い出', '聖夜祭（12/18〜12/26）の称号を {n} 種類集める', (c) => c.evOwn('xmas'), [3, 6, 8], (g, i) => 1000 * 5 ** i),
  ...steps('ev_newyear', 'イベント', '新春祭の思い出', '新春祭（1/1〜1/7）の称号を {n} 種類集める', (c) => c.evOwn('newyear'), [3, 6, 8], (g, i) => 1000 * 5 ** i),
  ...steps('kill', 'バトル', '魔物退治', '冒険で敵を累計 {n} 体倒す', (c) => c.kills, [100, 1000, 5000, 20000, 100000], (g, i) => 150 * 4 ** i),
  ...steps('shop', 'コイン', 'お得意さま', 'ショップでポーションを {n} 個買う', (c) => c.shopBuy, [10, 100, 500], (g, i) => 500 * 5 ** i),
  ...steps('potu', 'コイン', '薬の常連', 'ポーションを累計 {n} 個使う', (c) => c.potUsed, [10, 50, 200, 1000], (g, i) => 120 * 4 ** i),
  ...steps('tree', 'ロール', '大樹を育てる', 'スキルツリーのノードを {n} 個取る', (c) => c.nodes, [10, 25, 40, TREE.length], (g, i) => 300 * 4 ** i),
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
  { id: 'tower5', key: 'tower', goal: 5, text: '挑戦の塔で5階ぶん突破する', coins: 150 },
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
  if (!sv.daily.ids) sv.daily.ids = missionsFor(day).map((m) => m.id); // その日の内容を覚えておく（後でミッションが増えても変わらない）
  return sv.daily;
}
export const dailyMissions = (d) => d.ids.map((id) => MISSIONS.find((m) => m.id === id)).filter(Boolean);

// ---- ウィークリーミッション（月曜0時に入れ替わる3つ。全員同じ内容） ----
export const WEEKLY = [
  { id: 'wroll', key: 'roll', goal: 3000, text: '3,000回ロールする', coins: 2000 },
  { id: 'wpve', key: 'pve', goal: 300, text: '冒険で敵を300体倒す', coins: 2500 },
  { id: 'wboss', key: 'boss', goal: 10, text: 'ボスを10体倒す', coins: 3000 },
  { id: 'wepic', key: 'epic', goal: 20, text: 'エピック以上を20回引く', coins: 2000 },
  { id: 'wnew', key: 'new', goal: 5, text: '新しい称号を5つ手に入れる', coins: 2500 },
  { id: 'wpot', key: 'potion', goal: 15, text: 'ポーションを15個使う', coins: 1500 },
  { id: 'wcoin', key: 'coin', goal: 50000, text: 'コインを50,000枚稼ぐ', coins: 3000 },
  { id: 'wghost', key: 'ghost', goal: 5, text: 'ゴーストか PvP で5回戦う', coins: 2000 },
  { id: 'wdaily', key: 'dailyc', goal: 4, text: 'デイリーを4日コンプリートする', coins: 3000 },
  { id: 'wtower', key: 'tower', goal: 40, text: '挑戦の塔で合計40階ぶん突破する', coins: 3000 },
];
export const WEEKLY_BONUS = 8000; // 3つ全部で追加コイン＋勲章2＋幸運の一投 II
export const WEEKLY_POTION = 'once2';
export function weekOf(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // その週の月曜日
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
export function weeklyFor(week) {
  const out = [], used = new Set();
  for (let i = 0; out.length < 3 && i < 50; i++) {
    const m = WEEKLY[hash('W' + week + '#' + i) % WEEKLY.length];
    if (!used.has(m.key)) { used.add(m.key); out.push(m); }
  }
  return out;
}
export function weeklyOf(sv, week) {
  if (!sv.weekly || sv.weekly.week !== week) sv.weekly = { week, p: {}, got: {}, bonus: false };
  if (!sv.weekly.ids) sv.weekly.ids = weeklyFor(week).map((m) => m.id);
  return sv.weekly;
}
export const weeklyMissions = (w) => w.ids.map((id) => WEEKLY.find((m) => m.id === id)).filter(Boolean);

// ---- ログインボーナス（7日で1周。続けて来るほど豪華。1日あくと1日目から） ----
export const LOGIN = [
  { coins: 100 },
  { coins: 200 },
  { coins: 300, pot: 'luck1' },
  { coins: 500 },
  { coins: 800, pot: 'coin2' },
  { coins: 1200, pot: 'luck2' },
  { coins: 2000, pot: 'once1', medal: 1 },
];

// ---- 討伐図鑑（敵の種類ごとの討伐数で★。★の合計で冒険が少し有利に） ----
export const BEAST_AT = [1, 10, 50, 200], BOSS_AT = [1, 3, 10, 30];
export const BEAST_RANK = ['未発見', '発見', '討伐 I', '討伐 II', '討伐 III'];
export const BEAST_COIN = 0.005, BEAST_STAT = 0.001; // ★1つにつき：敵のコイン +0.5%・HP/攻撃/防御 +0.1%
export const BEASTS = AREAS.flatMap((A) => [
  ...A.enemies.map(([name, shape, skill]) => ({ name, area: A.id, boss: false, shape, skill })),
  { name: A.bossE[0], area: A.id, boss: true, shape: A.bossE[1], skill: A.bossE[2] },
]);
export const beastStar = (n, boss) => (boss ? BOSS_AT : BEAST_AT).filter((x) => (n || 0) >= x).length;
export const beastStars = (sv) => BEASTS.reduce((s, b) => s + beastStar(sv.beast?.[b.name], b.boss), 0);
export const BEAST_MAX = BEASTS.length * 4;
// ★が上がったときのごほうび（その敵がいるエリアの強さで増える）
export const beastPrize = (A, boss, star) => Math.round(2.5 * Math.pow(A.m1, 1.5) * [5, 20, 60, 200][star - 1] * (boss ? 3 : 1));

// ---- 日替わりボーナス（曜日で変わる。全員同じ） ----
// coin: ロールのコイン / luck: Luck（足し算） / kill: 敵のコイン / pot: ポーションが出る確率 / tower: 塔のコイン / gold: 黄金の敵の出やすさ
export const DAY_BONUS = [
  { icon: '☀️', name: 'のんびりの日', text: 'ロールのコイン +25%・Luck +10%', coin: 0.25, luck: 0.1 },
  { icon: '🪙', name: 'コインの日', text: 'ロールのコイン +50%', coin: 0.5 },
  { icon: '⚔️', name: '狩りの日', text: '冒険で敵から得るコイン ×2', kill: 1 },
  { icon: '🧪', name: 'ポーションの日', text: 'ポーションが出る確率 ×2', pot: 1 },
  { icon: '🗼', name: '塔の日', text: '挑戦の塔のコイン ×2', tower: 1 },
  { icon: '🍀', name: '幸運の日', text: 'Luck +25%', luck: 0.25 },
  { icon: '✨', name: '黄金の日', text: '黄金の敵が3倍出やすい・ロールのコイン +25%', gold: 2, coin: 0.25 },
];
export const dayBonus = (date = new Date()) => DAY_BONUS[date.getDay()];
export const GOLD_RATE = 0.015; // 黄金の敵が出る確率（通常の敵1体ごと）
export const GOLD_PREFIX = '✨黄金の';
