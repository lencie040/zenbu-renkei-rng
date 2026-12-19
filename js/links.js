// 連携：ほかのゲームの保存データを読んで、抽選に加える称号を決める
// lencie040.github.io 上のゲームは同じドメインなので localStorage をそのまま読める。
// claude.ai のアーティファクトは別ドメインなので「連携コード」で受け取る。
import { TITLES, GAME } from './data.js?v=1.16.0';
import { fullMarks } from './achievements.js';

const drumTitles = TITLES.filter(t => t.game === 'kasane' && t.stars);

const J = (k) => { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch { return null; } };
const keysWith = (prefix) => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(prefix)) out.push(k); } } catch { /* 読めない環境 */ } return out; };
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const fmt = (v) => Number(v || 0).toLocaleString('ja-JP');

// 各ゲームの判定。found: 遊んだ形跡があるか / t: 条件を満たした称号ID / info: 画面に出す要約
const len = (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);
const ownCount = (o) => (o && typeof o === 'object' ? Object.keys(o).filter((k) => o[k] > 0 || (o[k] && typeof o[k] === 'object')).length : 0);
const add = (t, cond, id) => { if (cond) t.push(id); };

export const SCANNERS = {
  kasane() {
    const best = J('kt.best') || {}, played = J('kt.played') || {}, dan = J('kt.danBest') || {}, senki = J('kt.senki') || {};
    const marks = fullMarks(best);
    const crowns = Object.values(best).map((b) => b && b.crown).filter(Boolean);
    const has = (list) => crowns.some((c) => list.includes(c));
    const plays = Object.values(played).reduce((s, p) => s + n(p && p.n), 0);
    const fc = crowns.filter((c) => c !== 'clear').length;
    const found = plays > 0 || Object.keys(best).length > 0 || n(senki.kills) > 0;
    const t = [];
    add(t, found, 'kt1');
    add(t, plays >= 100, 'kt6');
    add(t, has(['fc', 'zenryo', 'zentoku']), 'kt2');
    add(t, n(senki.kills) >= 100, 'kt8');
    add(t, Object.values(dan).some(Boolean), 'kt3');
    add(t, fc >= 10, 'kt9');
    add(t, has(['zenryo', 'zentoku']), 'kt4');
    add(t, Object.values(dan).includes('gold'), 'kt7');
    add(t, has(['zentoku']), 'kt5');
    for (const title of drumTitles) add(t, marks.highest >= title.stars, title.id);
    add(t, plays >= 500, 'kt15');
    add(t, fc >= 50, 'kt16');
    add(t, marks.perfect >= 10, 'kt17');
    add(t, marks.perfect >= 30, 'kt18');
    add(t, n(senki.kills) >= 1000, 'kt19');
    // 全良以上の譜面ID（封印級の解放条件で、特定の曲を見るのに使う）
    const zen = Object.keys(best).filter((uid) => ['zenryo', 'zentoku'].includes(best[uid]?.crown));
    return { found, t, ...marks, zen, info: found ? `演奏 ${fmt(plays)}回・フルコンボ以上 ${fc}譜面・段位 ${Object.keys(dan).length}・戦記 ${fmt(n(senki.kills))}体` : '' };
  },
  zukan() {
    const g = J('oc_game');
    if (!g) return { found: false, t: [] };
    const pulls = n(g.pulls), own = ownCount(g.own), tower = n(g.tower);
    const found = pulls > 0 || own > 0 || !!g.ts;
    const t = [];
    add(t, pulls >= 1 || own > 0, 'zk1');
    add(t, pulls >= 300, 'zk2');
    add(t, pulls >= 1000, 'zk5');
    add(t, own >= 100, 'zk3');
    add(t, own >= 200, 'zk6');
    add(t, tower >= 100, 'zk4');
    add(t, tower >= 200, 'zk7');
    add(t, own >= 50, 'zk8');
    add(t, tower >= 50, 'zk9');
    add(t, pulls >= 3000, 'zk10');
    return { found, t, info: `ガチャ ${fmt(pulls)}回・所持 ${own}種・塔 ${tower}階` };
  },
  multiverse() {
    const save = J('oc-multiverse-save-v1'), set = J('oc-multiverse-settings') || {}, board = J('oc-multiverse-sugoroku-v1');
    const found = !!save || !!board;
    const t = [];
    add(t, !!save, 'mv1');
    const oshi = Array.isArray(set.oshi) ? set.oshi.length : 0;
    add(t, oshi > 0, 'mv2');
    add(t, oshi >= 5, 'mv5');
    add(t, board && Array.isArray(board.players) && board.players.length > 0, 'mv3');
    const ev = save && Array.isArray(save.events) ? save.events.length : 0;
    add(t, ev >= 200, 'mv4');
    add(t, oshi >= 3, 'mv6');
    add(t, ev >= 50, 'mv7');
    add(t, ev >= 1000, 'mv8');
    return { found, t, info: found ? `推し ${oshi}人・出来事 ${ev}件${board ? '・すごろくあり' : ''}` : '' };
  },
  pokapoka() {
    const s = J('pokapoka-railway-save-v1');
    if (!s) return { found: false, t: [] };
    const st = len(s.stations), tr = len(s.trains), goal = n(s.goalIdx), pax = n(s.stats && s.stats.totalPassengers), money = n(s.money);
    const t = [];
    add(t, st >= 1, 'pk1');
    add(t, st >= 10, 'pk5');
    add(t, goal >= 12, 'pk2');
    add(t, tr >= 20, 'pk6');
    add(t, pax >= 300000, 'pk3');
    add(t, money >= 1e9, 'pk7');
    add(t, goal >= 27, 'pk4');
    add(t, pax >= 1000000, 'pk8');
    add(t, st >= 25, 'pk9');
    add(t, tr >= 50, 'pk10');
    add(t, pax >= 100000, 'pk11');
    add(t, money >= 1e8, 'pk12');
    return { found: true, t, info: `駅 ${st}・列車 ${tr}・目標 ${goal}/27・累計乗客 ${fmt(pax)}人` };
  },
  ekiyomi() {
    const sc = J('ekiyomi-scores') || {};
    const ent = Object.entries(sc);
    if (!ent.length) return { found: false, t: [] };
    const perfect = new Set(ent.filter(([, v]) => v && v.count >= 10).map(([k]) => +k.split('-')[0]));
    const t = ['ey1'];
    add(t, perfect.size > 0, 'ey2');
    add(t, [...perfect].some((m) => m >= 2), 'ey3');
    add(t, [...perfect].some((m) => m >= 3), 'ey5');
    add(t, perfect.has(6), 'ey4');
    add(t, [0, 1, 2, 3, 4, 5, 6].every((m) => perfect.has(m)), 'ey6');
    add(t, ent.length >= 10, 'ey7');
    add(t, perfect.size >= 5, 'ey8');
    return { found: true, t, info: `記録 ${ent.length}件・全問正解 ${perfect.size}/7モード` };
  },
  rpg() {
    const s = J('zenkai-rpg-save-v1');
    if (!s) return { found: false, t: [] };
    const lv = n(s.lv), st = s.stats || {}, visited = len(s.visited), used = len(s.usedChars);
    const t = [];
    add(t, lv >= 2, 'rp1');
    add(t, lv >= 30, 'rp2');
    add(t, n(st.bossKills) >= 1, 'rp3');
    add(t, n(st.kills) >= 1000, 'rp7');
    add(t, visited >= 60, 'rp6');
    add(t, used >= 50, 'rp8');
    add(t, n(st.towerBest) >= 30, 'rp4');
    add(t, lv >= 100, 'rp5');
    add(t, n(st.bossKills) >= 50, 'rp9');
    add(t, lv >= 60, 'rp10');
    add(t, n(st.kills) >= 5000, 'rp11');
    add(t, n(st.bossKills) >= 10, 'rp12');
    add(t, n(st.towerBest) >= 10, 'rp13');
    return { found: true, t, info: `Lv${lv}・撃破 ${fmt(n(st.kills))}・ボス ${n(st.bossKills)}・塔 ${n(st.towerBest)}階・世界線 ${visited}` };
  },
  feather() {
    const recs = keysWith('sf:best:').map((k) => J(k)).filter(Boolean);
    if (!recs.length) return { found: false, t: [] };
    const fc = recs.filter((r) => r.fc || r.ap || r.app).length;
    const t = ['sf1'];
    add(t, recs.length >= 20, 'sf6');
    add(t, fc > 0, 'sf2');
    add(t, recs.some((r) => r.ap || r.app), 'sf3');
    add(t, fc >= 10, 'sf5');
    add(t, recs.some((r) => r.app), 'sf4');
    add(t, recs.filter(r => r.ap || r.app).length >= 5, 'sf7');
    add(t, recs.length >= 10, 'sf8');
    add(t, fc >= 5, 'sf9');
    add(t, recs.filter(r => r.ap || r.app).length >= 3, 'sf10');
    return { found: true, t, info: `記録 ${recs.length}譜面・FC ${fc}・AP ${recs.filter((r) => r.ap || r.app).length}` };
  },
  at() {
    const s = J('zenkai_kiseki_at_save_v1');
    if (!s) return { found: false, t: [] };
    const recs = Object.values(s.stages || {});
    const normal = recs.filter((r) => r && r.n).length, hard = recs.filter((r) => r && r.h).length, hard3 = recs.filter((r) => r && r.h >= 3).length;
    const chars = len(s.chars), gacha = n(s.counters && s.counters.gacha);
    const t = ['at1'];
    add(t, normal >= 20, 'at2');
    add(t, gacha >= 300, 'at6');
    add(t, chars >= 30, 'at5');
    add(t, hard >= 15, 'at3');
    add(t, hard3 >= 30, 'at4');
    add(t, normal >= 10, 'at7');
    add(t, chars >= 15, 'at8');
    add(t, gacha >= 100, 'at9');
    return { found: true, t, info: `クリア ${normal}・ハード ${hard}（★3 ${hard3}）・仲間 ${chars}・ガチャ ${fmt(gacha)}回` };
  },
  dungeon() {
    const s = J('ocdungeon_save_v1');
    if (!s) return { found: false, t: [] };
    const cl = s.cleared || {}, st = s.stats || {}, roster = len(s.roster);
    const t = ['dg1'];
    add(t, cl.forest, 'dg2');
    add(t, roster >= 20, 'dg6');
    add(t, cl.trench, 'dg3');
    add(t, n(st.clears) >= 50, 'dg7');
    add(t, Object.values(cl).some((d) => d && d[6]), 'dg4');
    add(t, cl.end, 'dg5');
    add(t, n(st.clears) >= 100, 'dg8');
    add(t, n(st.clears) >= 10, 'dg9');
    add(t, roster >= 10, 'dg10');
    add(t, Object.values(cl).filter(Boolean).length >= 3, 'dg11');
    return { found: true, t, info: `踏破 ${Object.keys(cl).length}ダンジョン・クリア ${n(st.clears)}回・仲間 ${roster}` };
  },
  cclass() {
    const s = J('ccgacha_save_v1'), q = J('ccgacha_quiz_v1');
    const pulls = n(s && s.pulls), owned = s ? ownCount(s.owned) : 0;
    const quiz = q && q.best && Object.keys(q.best).length > 0;
    const found = pulls > 0 || !!quiz;
    const t = [];
    add(t, pulls >= 1, 'cc1');
    add(t, pulls >= 200, 'cc2');
    add(t, quiz, 'cc3');
    add(t, owned >= 100, 'cc4');
    add(t, pulls >= 1000, 'cc5');
    add(t, owned >= 200, 'cc6');
    add(t, pulls >= 500, 'cc7');
    add(t, owned >= 50, 'cc8');
    add(t, pulls >= 3000, 'cc9');
    return { found, t, info: found ? `ガチャ ${fmt(pulls)}回・所持 ${owned}種${quiz ? '・名前当て記録あり' : ''}` : '' };
  },
};

// すべてのローカル連携をまとめて調べる
export function scanAll() {
  const out = {};
  for (const [id, fn] of Object.entries(SCANNERS)) {
    try { out[id] = fn(); } catch (e) { out[id] = { found: false, t: [], info: '読み取りエラー' }; }
  }
  return out;
}

// ---------- 連携コード（アーティファクト用） ----------
// 形式: ZRNG1-<ゲームID>-<base64url(JSON)>-<署名8桁>
// JSON: { t: [称号ID...], at: 発行時刻 }
const SALT = 'zenbu-renkei-rng/lencie040/v1';
function fnv(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
export const signOf = (game, body) => fnv(SALT + '|' + game + '|' + body, 2166136261);
export const b64d = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); };
export const b64e = (str) => { const u = new TextEncoder().encode(str); let s = ''; u.forEach((b) => (s += String.fromCharCode(b))); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

export function makeLinkCode(game, ids) {
  const body = b64e(JSON.stringify({ t: ids, at: Date.now() }));
  return `ZRNG1-${game}-${body}-${signOf(game, body)}`;
}

// 返り値: { game, t } または例外
export function readLinkCode(code) {
  const m = String(code || '').trim().match(/^ZRNG1-([a-z]+)-([A-Za-z0-9_-]+)-([0-9a-f]{8})$/);
  if (!m) throw new Error('連携コードの形式が違います');
  const [, game, body, sig] = m;
  if (!GAME[game] || GAME[game].kind !== 'code') throw new Error('知らないゲームのコードです');
  if (signOf(game, body) !== sig) throw new Error('コードが壊れているか、書き換えられています');
  let data;
  try { data = JSON.parse(b64d(body)); } catch { throw new Error('コードの中身が読めません'); }
  const valid = new Set(TITLES.filter((t) => t.game === game).map((t) => t.id));
  const t = [...new Set((Array.isArray(data?.t) ? data.t : []).filter((id) => valid.has(id)))];
  return { game, t };
}
