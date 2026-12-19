// 連携：ほかのゲームの保存データを読んで、抽選に加える称号を決める
// lencie040.github.io 上のゲームは同じドメインなので localStorage をそのまま読める。
// claude.ai のアーティファクトは別ドメインなので「連携コード」で受け取る。
import { TITLES, GAME } from './data.js';

const J = (k) => { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch { return null; } };
const keysWith = (prefix) => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(prefix)) out.push(k); } } catch { /* 読めない環境 */ } return out; };
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const fmt = (v) => Number(v || 0).toLocaleString('ja-JP');

// 各ゲームの判定。found: 遊んだ形跡があるか / t: 条件を満たした称号ID / info: 画面に出す要約
export const SCANNERS = {
  kasane() {
    const best = J('kt.best') || {}, played = J('kt.played') || {}, dan = J('kt.danBest') || {};
    const crowns = Object.values(best).map((b) => b && b.crown).filter(Boolean);
    const has = (list) => crowns.some((c) => list.includes(c));
    const plays = Object.values(played).reduce((s, p) => s + n(p && p.n), 0);
    const found = plays > 0 || Object.keys(best).length > 0;
    const t = [];
    if (found) t.push('kt1');
    if (has(['fc', 'zenryo', 'zentoku'])) t.push('kt2');
    if (Object.values(dan).some(Boolean)) t.push('kt3');
    if (has(['zenryo', 'zentoku'])) t.push('kt4');
    if (has(['zentoku'])) t.push('kt5');
    const fc = crowns.filter((c) => c !== 'clear').length;
    return { found, t, info: found ? `演奏 ${fmt(plays)}回・フルコンボ以上 ${fc}譜面・段位 ${Object.keys(dan).length}` : '' };
  },
  zukan() {
    const g = J('oc_game');
    if (!g) return { found: false, t: [] };
    const pulls = n(g.pulls), own = Object.keys(g.own || {}).filter((k) => g.own[k] > 0).length, tower = n(g.tower);
    const found = pulls > 0 || own > 0 || !!g.ts;
    const t = [];
    if (pulls >= 1 || own > 0) t.push('zk1');
    if (pulls >= 300) t.push('zk2');
    if (own >= 100) t.push('zk3');
    if (tower >= 100) t.push('zk4');
    return { found, t, info: `ガチャ ${fmt(pulls)}回・所持 ${own}種・塔 ${tower}階` };
  },
  multiverse() {
    const save = J('oc-multiverse-save-v1'), set = J('oc-multiverse-settings') || {}, board = J('oc-multiverse-sugoroku-v1');
    const found = !!save || !!board;
    const t = [];
    if (save) t.push('mv1');
    const oshi = Array.isArray(set.oshi) ? set.oshi.length : 0;
    if (oshi > 0) t.push('mv2');
    if (board && Array.isArray(board.players) && board.players.length > 0) t.push('mv3');
    const ev = save && Array.isArray(save.events) ? save.events.length : 0;
    if (ev >= 200) t.push('mv4');
    return { found, t, info: found ? `推し ${oshi}人・出来事 ${ev}件${board ? '・すごろくあり' : ''}` : '' };
  },
  pokapoka() {
    const s = J('pokapoka-railway-save-v1');
    if (!s) return { found: false, t: [] };
    const st = (s.stations || []).length, goal = n(s.goalIdx), pax = n(s.stats && s.stats.totalPassengers);
    const t = [];
    if (st >= 1) t.push('pk1');
    if (goal >= 12) t.push('pk2');
    if (pax >= 300000) t.push('pk3');
    if (goal >= 27) t.push('pk4');
    return { found: true, t, info: `駅 ${st}・目標 ${goal}/27・累計乗客 ${fmt(pax)}人` };
  },
  ekiyomi() {
    const sc = J('ekiyomi-scores') || {};
    const ent = Object.entries(sc);
    if (!ent.length) return { found: false, t: [] };
    const perfect = ent.filter(([, v]) => v && v.count >= 10).map(([k]) => +k.split('-')[0]);
    const t = ['ey1'];
    if (perfect.length) t.push('ey2');
    if (perfect.some((m) => m >= 2)) t.push('ey3');
    if (perfect.includes(6)) t.push('ey4');
    return { found: true, t, info: `記録 ${ent.length}件・全問正解 ${perfect.length}モード` };
  },
  rpg() {
    const s = J('zenkai-rpg-save-v1');
    if (!s) return { found: false, t: [] };
    const lv = n(s.lv), st = s.stats || {};
    const t = [];
    if (lv >= 2) t.push('rp1');
    if (lv >= 30) t.push('rp2');
    if (n(st.bossKills) >= 1) t.push('rp3');
    if (n(st.towerBest) >= 30) t.push('rp4');
    if (lv >= 100) t.push('rp5');
    return { found: true, t, info: `Lv${lv}・ボス撃破 ${n(st.bossKills)}・塔 ${n(st.towerBest)}階` };
  },
  feather() {
    const recs = keysWith('sf:best:').map((k) => J(k)).filter(Boolean);
    if (!recs.length) return { found: false, t: [] };
    const t = ['sf1'];
    if (recs.some((r) => r.fc)) t.push('sf2');
    if (recs.some((r) => r.ap)) t.push('sf3');
    if (recs.some((r) => r.app)) t.push('sf4');
    return { found: true, t, info: `記録 ${recs.length}譜面・FC ${recs.filter((r) => r.fc).length}・AP ${recs.filter((r) => r.ap).length}` };
  },
  at() {
    const s = J('zenkai_kiseki_at_save_v1');
    if (!s) return { found: false, t: [] };
    const recs = Object.values(s.stages || {});
    const normal = recs.filter((r) => r && r.n).length, hard = recs.filter((r) => r && r.h).length, hard3 = recs.filter((r) => r && r.h >= 3).length;
    const t = ['at1'];
    if (normal >= 20) t.push('at2');
    if (hard >= 15) t.push('at3');
    if (hard3 >= 30) t.push('at4');
    return { found: true, t, info: `クリア ${normal}・ハード ${hard}（★3 ${hard3}）` };
  },
  dungeon() {
    const s = J('ocdungeon_save_v1');
    if (!s) return { found: false, t: [] };
    const cl = s.cleared || {};
    const t = ['dg1'];
    if (cl.forest) t.push('dg2');
    if (cl.trench) t.push('dg3');
    if (Object.values(cl).some((d) => d && d[6])) t.push('dg4');
    if (cl.end) t.push('dg5');
    return { found: true, t, info: `踏破 ${Object.keys(cl).length}ダンジョン・探検 ${n(s.stats && s.stats.runs)}回` };
  },
  cclass() {
    const s = J('ccgacha_save_v1'), q = J('ccgacha_quiz_v1');
    const pulls = n(s && s.pulls), owned = s ? Object.keys(s.owned || {}).filter((k) => s.owned[k] > 0).length : 0;
    const quiz = q && q.best && Object.keys(q.best).length > 0;
    const found = pulls > 0 || !!quiz;
    const t = [];
    if (pulls >= 1) t.push('cc1');
    if (pulls >= 200) t.push('cc2');
    if (quiz) t.push('cc3');
    if (owned >= 100) t.push('cc4');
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
  const t = (Array.isArray(data.t) ? data.t : []).filter((id) => valid.has(id));
  return { game, t };
}
