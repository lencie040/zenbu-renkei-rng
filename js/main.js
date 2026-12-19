// 全部連携RNG — 本体
import {
  USERS, RARITY, TITLES, TITLE, GAMES, GAME, AREAS, AREA, TREE, NODE, POTIONS, ROMAN,
  SKILL_TYPES, PASSIVES, SHAPES, titleStats, dupCoins, BASE_ROLL_TIME, skillParams, EVENTS, EVENT, EVENT_LUCK, eventOn, eventSpan, SHOP_PRICE, SHOP_LIMIT,
} from './data.js?v=1.18.2';
import { refreshLevels } from './achievements.js';
import { journal } from './journal.js';
import { medal } from './festival.js';
import { scanAll, readLinkCode, makeLinkCode, signOf, b64e, b64d } from './links.js?v=1.18.2';
import { playerFighter, fighterPower, enemyFighter } from './battle.js?v=1.18.2';
import { FieldNet } from './field/net.js?v=1.18.2';
import { MAPS, HUB, ARENA, TOWER, portalPos, arrivePos } from './field/maps.js?v=1.18.2';
import { ACHIEVEMENTS, ACH, starOf, nextStarAt, stars, STAR_BONUS, MEDAL_CAP, missionsFor, dailyOf, dailyMissions, DAILY_BONUS,
  weekOf, weeklyFor, weeklyOf, weeklyMissions, WEEKLY_BONUS, WEEKLY_POTION, LOGIN, BEASTS, BEAST_AT, BOSS_AT, BEAST_RANK, BEAST_COIN, BEAST_STAT, BEAST_MAX, beastStar, beastStars, beastPrize, DAY_BONUS, dayBonus, GOLD_RATE, GOLD_PREFIX } from './yarikomi.js?v=1.18.2';

import { crest, scatter, initArt, icon } from './astral.js?v=1.18.2';
import { sealCanvas } from './seal.js?v=1.18.2';
initArt();
const VERSION = '1.18.2';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n || 0).toLocaleString('ja-JP');
const odds = (n) => '1 / ' + fmt(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const colorOf = (tier) => (tier >= 8 ? '#ff3155' : tier >= 7 ? '#fff1b8' : tier >= 6 ? '#e9e2ff' : RARITY[tier].color);
const USER_COLOR = { Lencie: '#ffcb3d', Goyo_Ota: '#52b0ff', tamakomugi: '#ff8fc0', guest: '#9aa3c7' };
const dispName = (u) => (u === 'guest' ? 'ゲスト' : u);

// ================= セーブ =================
const SESSION_KEY = 'zrng:session';
const saveKey = (u) => 'zrng:save:' + u;
let USER = null, SV = null, LINKSCAN = {};
function freshSave() {
  return {
    v: 1, coins: 0, rolls: 0, inv: {}, first: {}, equip: [null, null], tree: { root: true },
    potions: {}, buffs: [], area: 'grass', pve: {}, pvp: { w: 0, l: 0 }, ghost: {}, linked: {}, codes: {},
    recent: [], best: null, pity: 0, bankAt: 0, map: 'hub', kills: {}, sealPending: [], medals: 0, ach: {}, daily: null, dailyDays: 0, earned: 0, settings: { sound: true, cutMin: 1000, auto: false, autoEquip: true, autoBattle: false, multi: true, hideRoll: false, showLucky: false }, created: Date.now(),
  };
}
function loadSave(u) {
  try {
    const o = JSON.parse(localStorage.getItem(saveKey(u)));
    if (o && o.v === 1) { const f = freshSave(); return fixPotions(Object.assign(f, o, { settings: Object.assign(f.settings, o.settings || {}) })); }
  } catch { /* 壊れていたら新規 */ }
  return freshSave();
}
// なくなった段階のポーション（幸運の一投 IV・V など）は、いちばん上の段階に置き換える
function fixPotions(s) {
  const P = s.potions || {};
  for (const key of Object.keys(P)) {
    const m = /^([a-z]+)(\d+)$/.exec(key), kind = m && POTIONS[m[1]];
    if (!kind || +m[2] <= kind.tiers.length) continue;
    const top = m[1] + kind.tiers.length;
    P[top] = (P[top] || 0) + (P[key] || 0); delete P[key];
  }
  for (const b of s.buffs || []) { const kind = POTIONS[b.kind]; if (kind && b.tier > kind.tiers.length) b.tier = kind.tiers.length; }
  return s;
}
let saveTimer = 0, PAUSED = false;
function save(now) {
  clearTimeout(saveTimer);
  if (PAUSED || !SV) return;
  const w = () => { try { localStorage.setItem(saveKey(USER), JSON.stringify(SV)); } catch { toast('保存できませんでした', '#ff6b7d'); } };
  if (now) w(); else saveTimer = setTimeout(w, 600);
}
addEventListener('pagehide', () => { if (SV) save(true); });

// 同じユーザーを2つのタブで開くと保存が混ざるので、古いほうのタブは一時停止する
const TAB_ID = Math.random().toString(36).slice(2);
const activeKey = (u) => 'zrng:active:' + u;
function claimTab() { try { localStorage.setItem(activeKey(USER), TAB_ID + ':' + Date.now()); } catch { /* */ } }
addEventListener('storage', (e) => {
  if (!USER || PAUSED || e.key !== activeKey(USER) || !e.newValue || e.newValue.startsWith(TAB_ID + ':')) return;
  pauseTab();
});
function pauseTab() {
  stopAuto(); leaveMap(); clearTimeout(saveTimer); PAUSED = true;
  openModal(`<h3 class="m-title">別のタブで開かれました</h3><p class="m-desc">データが混ざらないように、このタブは一時停止しています。</p><div class="m-actions"><button class="btn primary" data-resume>このタブで続ける</button></div>`);
  $('#modalBody').onclick = (e) => { if (e.target.closest('[data-resume]')) resumeTab(); };
}
function resumeTab() {
  PAUSED = false; closeModal();
  SV = loadSave(USER); claimTab();
  applyTheme(); updateHeader(); show(currentTab); enterMap(SV.map || HUB);
}

// ================= 計算 =================
const has = (id) => !!(SV && SV.tree[id]);
const treeSum = (k) => TREE.filter((n) => SV.tree[n.id] && n.fx && n.fx[k]).reduce((s, n) => s + n.fx[k], 0);
const treeLuck = () => Math.min(4, 1 + treeSum('luck'));
function buffVal(kind) {
  const now = Date.now(); let v = 0;
  for (const b of SV.buffs) if (b.kind === kind && b.until > now) v = Math.max(v, POTIONS[kind].tiers[b.tier - 1].v);
  return v;
}
// 天井の気配：ミシック未満が続いた回数ぶん Luck が上がる
const pityLuck = () => (has('pity') ? Math.min(treeSum('pityCap'), (SV.pity || 0) * treeSum('pityRate')) : 0);
const autoLuck = () => (autoOn ? treeSum('autoLuck') : 0);
const medalL = () => Math.min(MEDAL_CAP + treeSum('medalCap'), SV.medals || 0) * 0.01; // 勲章の Luck（上限はツリーで上がる）
const SMAX = () => (has('star6') ? 7 : 5); // 熟練度★の上限
const beastMul = () => 1 + treeSum('beastMul');
const dayB = (k) => dayBonus()[k] || 0; // 日替わりボーナス
const nowEvent = () => EVENTS.find((e) => eventOn(e)); // 開催中のイベント
const evLuck = () => (nowEvent() ? EVENT_LUCK : 0);
function luckBase() { return treeLuck() + medalL() + buffVal('luck') + autoLuck() + pityLuck() + dayB('luck') + evLuck(); }
// その回だけ Luck を掛け算するもの（[表示, 倍率]）
function luckMults(rollNo) {
  const m = [];
  if (has('lucky10') && rollNo % 10 === 0) m.push(['🔟ラッキー', 2]);
  if (has('lucky7') && rollNo % 7 === 0) m.push(['7️⃣セブン', 1.5]);
  if (has('miracle') && rollNo % 100 === 0) m.push(['💯奇跡', 10]);
  const once = buffVal('once'); if (once) m.push([`🎲×${once.toLocaleString("ja-JP")}`, once]);
  return m;
}
function luckFor(rollNo) { let l = luckBase(); for (const [, x] of luckMults(rollNo)) l *= x; return l; }
// 回数で効く秘薬を1回ぶん使う（一番強いものから）
function useCharge(kind) {
  const now = Date.now();
  const b = SV.buffs.filter((x) => x.kind === kind && x.until > now && x.left > 0).sort((x, y) => y.tier - x.tier)[0];
  if (b && --b.left <= 0) b.until = 0;
}
// 戦闘ポーションの合計（stat ごと）
const potStat = (stat) => Object.keys(POTIONS).filter((k) => POTIONS[k].stat === stat).reduce((s, k) => s + buffVal(k), 0);
function rollTime() {
  let t = BASE_ROLL_TIME;
  for (const id of ['q4', 'q3', 'q2', 'q1']) if (has(id)) { t = NODE[id].fx.rollTime; break; }
  return t / (buffVal('speed') || 1);
}
function equipped() { return [SV.equip[0], has('sub') && !TITLE[SV.equip[1]]?.sealed ? SV.equip[1] : null].map((id) => TITLE[id]).filter(Boolean); }
function coinMult() {
  const eq = equipped().reduce((s, t) => s + (t.passive && t.passive.type === 'coin' ? t.passive.v / 100 : 0), 0);
  return (1 + treeSum('coin') + eq + dayB('coin')) * (buffVal('coin') || 1);
}
const areaOpen = (id) => id === 'grass' || TREE.some((n) => SV.tree[n.id] && n.fx && n.fx.area === id);
const linkedSet = () => new Set(Object.values(SV.linked).flat());
// そのゲーム自体と連携できているか（遊んだ記録が読めた／連携コードを受け取った／称号を1つでも解放した）
const gameLinked = (gid) => !!(LINKSCAN[gid]?.found || SV.codes?.[gid] || SV.linked[gid]?.length);
const canHave = (t) => !t.only || t.only.includes(USER);
function pool(area = SV.area) {
  const L = linkedSet();
  return TITLES.filter((t) => canHave(t) && !t.reward && (t.event ? eventOn(EVENT[t.event]) : t.game ? L.has(t.id) : t.area ? t.area === area : true)).sort((a, b) => b.n - a.n);
}
function potionTierMax() { return has('p3') ? 3 : has('p2') ? 2 : has('p1') ? 1 : 0; }
function myFighter() {
  const ids = [SV.equip[0] || 'b01', has('sub') && !TITLE[SV.equip[1]]?.sealed ? SV.equip[1] : null].filter(Boolean);
  const m = starOf(SV.inv[ids[0]], SMAX()) * STAR_BONUS + beastStars(SV) * BEAST_STAT * beastMul(); // メイン称号の熟練度★と討伐図鑑の★
  return playerFighter(dispName(USER), ids, {
    hp: treeSum('hp') + m + potStat('hp'), atk: treeSum('atk') + m + potStat('atk'), def: treeSum('def') + m + potStat('def'),
    spd: treeSum('spd') + potStat('spd'), crit: treeSum('crit') + potStat('crit'), critMul: treeSum('critMul'), regen: treeSum('regen') + potStat('regen'),
  });
}

// ================= サウンド =================
const sfx = (() => {
  let ac = null;
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; };
  function tone(f, dur, type = 'sine', vol = 0.08, when = 0) {
    if (!SV || !SV.settings.sound) return;
    const c = ctx(); if (!c) return;
    const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  return {
    tick: () => tone(1180 + Math.random() * 340, 0.05, 'sine', 0.035),
    reveal: (tier) => { const base = 72 + tier * 2; [0, 4, 7, 12].slice(0, 2 + Math.min(2, tier)).forEach((n, i) => tone(hz(base + n), 0.25, 'triangle', 0.07, i * 0.06)); },
    fanfare: (tier) => {
      const seq = tier >= 5 ? [0, 4, 7, 11, 12, 16, 19, 24] : [0, 4, 7, 12, 16];
      seq.forEach((n, i) => tone(hz(67 + n), 0.62, 'sine', 0.068, 0.35 + i * 0.09));
      seq.forEach((n, i) => tone(hz(55 + n), 0.6, 'triangle', 0.06, 0.35 + i * 0.09));
      tone(hz(43), 1.4, 'sine', 0.12, 0.3);
    },
    drum: stars => {
      for (let i = 0; i < stars-6; i++) tone(i%2?110:88,.19,'sine',.14,.1+i*.13);
    },
    buy: () => [0, 7, 12].forEach((n, i) => tone(hz(76 + n), 0.2, 'triangle', 0.07, i * 0.07)),
    hit: () => { tone(118, 0.13, 'triangle', 0.1); tone(68, 0.15, 'sine', .09); },
    slash: (fin) => { tone(fin ? 410 : 640, .09, 'triangle', .045); tone(285, .08, 'triangle', .04, .03); },
    cast: () => [0, 7, 14].forEach((n,i)=>tone(hz(61+n), .26, 'sine', .06, i*.044)),
    dash: () => [0, 5, 9].forEach((n,i)=>tone(hz(50+n), .14, 'triangle', .06, i*.026)),
    win: () => [0, 4, 7, 12, 16].forEach((n, i) => tone(hz(72 + n), 0.3, 'triangle', 0.07, i * 0.1)),
    lose: () => [7, 4, 0, -5].forEach((n, i) => tone(hz(64 + n), 0.35, 'triangle', 0.06, i * 0.14)),
    potion: () => [0, 5, 9, 14].forEach((n, i) => tone(hz(79 + n), 0.18, 'sine', 0.06, i * 0.05)),
    // 封印級：低いうなり → 封印の脈動 → ひびの音 → 解放の和音
    seal: () => {
      tone(hz(31), 2.2, 'sawtooth', 0.035, 0); tone(hz(38), 2.2, 'sawtooth', 0.025, 0.1);
      tone(hz(33), 0.5, 'sine', 0.22, 0.32);
      [0.9, 1.35, 1.7, 1.95].forEach((w, i) => tone(hz(36 + i), 0.3, 'sine', 0.16, w));
      [1.65, 1.8, 1.92, 2.05].forEach((w, i) => tone(hz(96 + i * 3), 0.08, 'square', 0.03, w));
      [0, 4, 7, 11, 14, 16, 19, 23, 24].forEach((n, i) => { tone(hz(72 + n), 1.1, 'sine', 0.06, 2.35 + i * 0.07); tone(hz(60 + n), 1.0, 'triangle', 0.04, 2.35 + i * 0.07); });
      tone(hz(48), 2.4, 'sine', 0.13, 2.3); tone(hz(96), 2.6, 'sine', 0.04, 2.9);
    },
  };
})();

// ================= トースト・モーダル =================
function toast(html, color) {
  const d = document.createElement('div');
  d.className = 'toast'; d.innerHTML = html;
  if (color) d.style.setProperty('--tc', color);
  const box = $('#toasts');
  box.append(d);
  while (box.children.length > 4) box.firstElementChild.remove();
  setTimeout(() => d.remove(), 4200);
}
const modal = $('#modal');
function openModal(html, cls = '') { $('#modalBody').innerHTML = html; modal.className = cls; if (!modal.open) modal.showModal(); }
function closeModal() { if (modal.open) modal.close(); }
modal.addEventListener('click', (e) => { if (e.target === modal && !PAUSED) closeModal(); });
modal.addEventListener('cancel', (e) => { if (PAUSED) e.preventDefault(); });

// ================= ログイン =================
let pickedUser = USERS[0].id;
async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function showLogin() {
  $('#app').hidden = true; $('#login').hidden = false;
  const box = $('#whoPick');
  box.innerHTML = USERS.map((u) => `<button type="button" role="radio" data-u="${u.id}" aria-checked="${u.id === pickedUser}"><span class="av" style="background:${USER_COLOR[u.id]}">${esc(u.id[0])}</span>${esc(u.id)}</button>`).join('');
  $('#pass').value = ''; $('#loginErr').textContent = '';
}
$('#whoPick').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-u]'); if (!b) return;
  pickedUser = b.dataset.u;
  $$('#whoPick button').forEach((x) => x.setAttribute('aria-checked', x === b));
  $('#pass').focus();
});
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('#pass').value.trim().toUpperCase();
  if (!code) { $('#loginErr').textContent = 'パスコードを入れてください'; return; }
  let ok = false;
  try { ok = (await sha256(`zrng:${pickedUser}:${code}`)) === USERS.find((u) => u.id === pickedUser).hash; } catch { $('#loginErr').textContent = 'このブラウザではログインできません（https で開いてください）'; return; }
  if (!ok) { $('#loginErr').textContent = 'パスコードが違います'; $('#pass').select(); return; }
  if ($('#keep').checked) try { localStorage.setItem(SESSION_KEY, pickedUser); } catch { /* */ }
  start(pickedUser);
});
$('#guestBtn').addEventListener('click', () => { try { localStorage.setItem(SESSION_KEY, 'guest'); } catch { /* */ } start('guest'); });

function logout() {
  stopAuto(); leaveMap(); save(true);
  try { localStorage.removeItem(SESSION_KEY); } catch { /* */ }
  PAUSED = false;
  USER = null; SV = null; closeModal(); showLogin();
}

// ================= 起動 =================
let buffTimer = 0;
function start(user) {
  USER = user; SV = loadSave(user); PAUSED = false;
  journalGame = 'kasane'; drumId = null;
  $('#linkBody').replaceChildren();
  claimTab();
  $('#login').hidden = true; $('#app').hidden = false;
  if (!areaOpen(SV.area)) SV.area = 'grass';
  applyTheme();
  rescan(true);
  handleHashLink();
  loadAvatar(); applyHide(); updateHeader(); renderRoll(); show('roll');
  enterMap(SV.map || HUB);
  loginBonus(); checkRewards(true);
  { const ev = nowEvent(); if (ev) setTimeout(() => toast(`${ev.icon} 期間限定イベント「${ev.name}」開催中！（${eventSpan(ev)}）限定の称号がどのエリアでも出ます`, ev.color), 4000); }
  setTimeout(playPendingSeal, 1500); // 前回、裏で出た封印級の演出
  clearInterval(buffTimer); buffTimer = setInterval(tickBuffs, 1000);
  if (has('auto') && SV.settings.auto) { autoOn = true; setTimeout(() => { if (autoOn) doRoll(); }, 900); }
  updateAutoBtn();
}
function applyTheme() {
  const a = AREA[SV.area] || AREAS[0], r = document.documentElement.style;
  document.documentElement.dataset.area=a.id;
  r.setProperty('--sky1', a.sky[0]); r.setProperty('--sky2', a.sky[1]); r.setProperty('--sky3', a.sky[2]); r.setProperty('--accent', a.accent);
}

// ================= 連携 =================
function rescan(quiet, refreshed = false) {
  if (PAUSED || !SV) return [];
  const previous = LINKSCAN;
  LINKSCAN = scanAll();
  if (!refreshed && LINKSCAN.kasane?.perfect > 0) {
    refreshLevels(!quiet).then(ok => {
      if (ok && SV && !PAUSED) rescan(true, true);
    });
  }
  const added = [];
  for (const g of GAMES) {
    const r = LINKSCAN[g.id];
    if (!r) continue;
    for (const id of r.t) {
      if (!canHave(TITLE[id])) continue;
      const list = SV.linked[g.id] || (SV.linked[g.id] = []);
      if (!list.includes(id)) { list.push(id); added.push(id); }
    }
  }
  // 封印級：条件をいくつ満たしたかで解放（一度解放したら消えない）
  for (const t of TITLES) {
    if (!t.seal || !canHave(t)) continue;
    const list = SV.linked[t.game] || (SV.linked[t.game] = []);
    if (!list.includes(t.id) && sealMet(t).filter(Boolean).length >= t.seal.need) { list.push(t.id); added.push(t.id); sealToast(t); }
  }
  if (added.length) {
    save();
    const games = [...new Set(added.map((id) => GAME[TITLE[id].game].name))];
    toast(`✦ <b>${esc(games.join('・'))}</b><br>連携称号 ${added.length}種を抽選に追加しました`, '#83e9ff');
  } else if (!quiet) toast('新しく連携できる記録はありませんでした');
  if (currentTab === 'link' && (added.length || !quiet || JSON.stringify(previous)!==JSON.stringify(LINKSCAN))) renderLink();
  if (currentTab === 'titles' && added.length) renderTitles();
  return added;
}
function sealListHTML(t) {
  const met = sealMet(t), n = met.filter(Boolean).length;
  return `<div class="skill-box seal-cond"><b>解放条件（${t.seal.need}つ以上）　${Math.min(n, t.seal.need)}/${t.seal.need}</b>${t.seal.of.map((c, i) => `<small class="${met[i] ? 'ok' : ''}">${met[i] ? '✔' : '・'} ${esc(c.label)}</small>`).join('')}</div>`;
}
function sealMet(t) {
  const zen = new Set(LINKSCAN?.kasane?.zen || []);
  return t.seal.of.map((c) => (c.title ? !!SV.inv[c.title] : c.chart ? zen.has(c.chart) : false));
}
function sealToast(t) {
  toast(`<span class="seal-ink">封</span> 封印級の称号 <b class="t${t.tier}">「${esc(t.name)}」</b> の封印が解けかけている…<br>抽選に追加されました（${odds(t.n)}）`, '#ff3155');
}
function importLinkCode(code) {
  let r;
  try { r = readLinkCode(code); } catch (e) { toast('⚠️ ' + esc(e.message), '#ff6b7d'); return false; }
  const g = GAME[r.game];
  if (g.only && !g.only.includes(USER)) { toast(`🔒 ${esc(g.name)}の称号は ${g.only.join('・')} 専用です。設定からログアウトして切り替えてください。`, '#ff5c95'); return false; }
  journalGame = r.game;
  const list = SV.linked[r.game] || (SV.linked[r.game] = []);
  const added = r.t.filter((id) => !list.includes(id));
  list.push(...added);
  SV.codes[r.game] = Date.now();
  save();
  if (added.length) toast(`🔗 <b>${esc(g.name)}</b> と連携！<br>${added.map((id) => `<b class="t${TITLE[id].tier}">「${esc(TITLE[id].name)}」</b>`).join(' ')} が抽選に追加されました`, '#52b0ff');
  else toast(`${esc(g.name)}：新しく追加される称号はありませんでした`);
  if (currentTab === 'link') renderLink(true);
  if (currentTab === 'titles') renderTitles();
  return true;
}
function handleHashLink() {
  const m = location.hash.match(/link=([^&]+)/);
  if (!m) return;
  let code;
  try { code = decodeURIComponent(m[1]); } catch { return; }
  const ok = importLinkCode(code);
  if (!ok && code.startsWith('ZRNG1-petit-') && USER !== 'Lencie') return;
  history.replaceState(null, '', location.pathname + location.search);
}
addEventListener('hashchange', () => { if (SV) handleHashLink(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && SV) { rescan(true); setTimeout(playPendingSeal, 500); } });
addEventListener('focus', () => { if (SV) rescan(true); });

// ================= ヘッダー =================
function updateHeader() {
  if (!SV) return;
  $('#meName').innerHTML = `<span style="color:${USER_COLOR[USER]}">●</span> ${esc(dispName(USER))}`;
  $('#meArea').textContent = '✧ ' + AREA[SV.area].short + 'の称号';
  const coins = $('#hCoins');
  if (coins.textContent !== fmt(SV.coins) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    coins.parentElement.animate([{transform:'scale(1)'},{transform:'scale(1.08)',borderColor:'#ffdb7e',backgroundColor:'#ffdb7e33'},{transform:'scale(1)'}],{duration:380});
  }
  coins.textContent = fmt(SV.coins);
  const luck = luckFor(SV.rolls + 1);
  $('#hLuck').textContent = Math.round(luck * 100) + '%';
  $('.chip.luck').classList.toggle('boosted', luck > treeLuck() + medalL() + 1e-9);
  const P100 = (v) => Math.round(v * 100) + '%';
  $('.chip.luck').title = `Luck（ツリー ${P100(treeLuck())}${SV.medals ? ` ＋勲章 ${P100(medalL())}` : ''}${buffVal('luck') ? ` ＋ポーション ${P100(buffVal('luck'))}` : ''}${autoLuck() ? ` ＋オート ${P100(autoLuck())}` : ''}${pityLuck() ? ` ＋天井 ${P100(pityLuck())}` : ''}${dayB('luck') ? ` ＋${dayBonus().name} ${P100(dayB('luck'))}` : ''}${evLuck() ? ` ＋${nowEvent().name} ${P100(evLuck())}` : ''}${luckMults(SV.rolls + 1).map(([t, x]) => `・次は${t} ×${x}`).join('')}）`;
  $('#hRolls').textContent = fmt(SV.rolls);
  renderBuffs(); updateYBadge();
}
// ラッキーロール（10回ごと・7回ごと・100回ごと）まであと何回か。設定でONのときだけ出す
const LUCKY = [['lucky10', 10, '🔟', '×2'], ['lucky7', 7, '7️⃣', '×1.5'], ['miracle', 100, '💯', '×10']];
function luckyChips() {
  if (!SV.settings.showLucky) return '';
  return LUCKY.filter(([id]) => has(id)).map(([, k, ic, x]) => {
    const n = k - (SV.rolls % k); // 次のロールを1回目として数える
    return `<span class="buff lucky${n === 1 ? ' now' : ''}" title="${k}回ごとのロールは Luck ${x}">${ic} ${n === 1 ? `次が${x}！` : `あと${n}回`}</span>`;
  }).join('');
}
function renderBuffs() {
  const now = Date.now();
  SV.buffs = SV.buffs.filter((b) => b.until > now);
  const ev = nowEvent();
  $('#hBuffs').innerHTML = (ev ? `<span class="buff event" style="--ec:${ev.color}" title="${ev.name}（${eventSpan(ev)}）：限定の称号がどのエリアでも出る・Luck +${EVENT_LUCK * 100}%">${ev.icon} ${ev.name} 開催中</span>` : '') + luckyChips() + SV.buffs.map((b) => {
    const P = POTIONS[b.kind], s = Math.ceil((b.until - now) / 1000);
    return `<span class="buff" style="border-color:${P.color};color:${P.color}">${P.icon} ${P.name.replace('ポーション', '')}${ROMAN[b.tier - 1]} ${buffLeft(b, s)}</span>`;
  }).join('');
  // 効果中の表示が出ている間は、その高さぶん冒険画面の上の表示（HPなど）を下げて重ならないようにする
  const hb = $('#hBuffs'), h = hb.innerHTML ? hb.offsetHeight + 6 : 0;
  if (h !== +document.body.dataset.buffsH) { document.body.dataset.buffsH = h; document.body.style.setProperty('--buffs-h', h + 'px'); }
}
const buffLeft = (b, s) => (b.left ? `残り${b.left}回` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
function tickBuffs() {
  if (!SV) return;
  const before = SV.buffs.length;
  renderBuffs();
  if (SV.buffs.length !== before) { updateHeader(); refreshMe(); toast('ポーションの効果が切れました'); if (currentTab === 'potion') renderPotions(); }
  else if (currentTab === 'potion') renderActiveBuffs();
  if (!PAUSED && SV.login?.day !== today()) loginBonus(); // 開いたまま日付が変わったとき
  // 貯金箱：1分ごとに所持コインの 0.2%（最大 2万）
  if (has('bank')) {
    const now = Date.now();
    if (!SV.bankAt || now - SV.bankAt > 10 * 60000) SV.bankAt = now; // 閉じていた間のぶんはなし
    else if (now - SV.bankAt >= 60000) {
      SV.bankAt = now;
      const g = Math.min(20000, Math.floor(SV.coins * 0.002));
      if (g > 0) { SV.coins += g; earn(g); updateHeader(); }
    }
  }
}

// ================= タブ =================
let currentTab = 'roll';
function show(tab) {
  if (tab === currentTab && tab !== 'roll') tab = 'roll'; // 同じボタンでもう一度押すと閉じる
  currentTab = tab; document.body.dataset.tab=tab;
  $('#main').hidden = tab === 'roll';
  $$('.tab').forEach((s) => (s.hidden = s.dataset.tab !== tab));
  $$('#tabs button').forEach((b) => (b.getAttribute('data-go') === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ titles: renderTitles, tree: renderTree, battle: renderAdventure, potion: renderPotions, yari: renderYari, link: renderLink, settings: renderSettings })[tab]?.();
  $('#main').scrollTop = 0;
}
$('#panelX').addEventListener('click', () => show('roll'));
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-go]'); if (b) show(b.dataset.go); });

// ================= ロール =================
let rolling = false, autoOn = false, autoTimer = 0, cutBusy = false, cutSkip = null, fadeT = 0;
// ハイドロール：ロールの表示を画面の一番上に小さく出す
function applyHide() {
  const on = !!(SV && has('hide') && SV.settings.hideRoll);
  document.body.classList.toggle('hide-roll', on);
  const b = $('#hideBtn'); b.hidden = !(SV && has('hide')); b.setAttribute('aria-pressed', on);
}
$('#hideBtn').addEventListener('click', () => { SV.settings.hideRoll = !SV.settings.hideRoll; save(); applyHide(); });
function renderRoll() {
  updateAutoBtn(); applyHide(); refreshMe();
}
function recentRow(r) {
  const t = TITLE[r.id]; if (!t) return '';
  return `<li><span class="t${t.tier}">${esc(t.name)}</span><small>${r.nw ? '<b style="color:var(--gold)">NEW</b>・' : ''}${odds(t.n)}${r.c ? `・+${fmt(r.c)}🪙` : ''}</small></li>`;
}
function renderRecent() {
  $('#recent').innerHTML = SV.recent.map(recentRow).join('') || '<li><small>まだ何も引いていません</small></li>';
}
function prependRecent() {
  const list = $('#recent');
  list.insertAdjacentHTML('afterbegin', recentRow(SV.recent[0]));
  if (list.children.length > SV.recent.length) list.lastElementChild.remove();
}
function pick(luck, P = pool()) {
  // 全界級以上は共有の乱数軸で各称号に luck/N の区間を確保する。
  let draw = Math.random();
  for (const t of P) {
    if (t.n >= 1_000_000) {
      draw -= luck / t.n;
      if (draw < 0) return t;
    } else if (Math.random() < Math.min(1, luck / t.n)) return t;
  }
  return P[P.length - 1];
}
function spin(dur, luck) {
  // 回転中の表示も本番と同じ抽選。上位称号が見えるのは、実際にその確率を引いた時だけ。
  const roller = $('#roller'), name = $('#rollName');
  roller.style.setProperty('--duration', dur + 'ms');
  clearTimeout(fadeT); roller.classList.remove('revealed', 'pop', 'faded', 'sealed'); roller.classList.add('spinning');
  name.textContent = '';
  $('#rollMeta').textContent = 'ロール中…';
  return new Promise((resolve) => {
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      roller.style.removeProperty('--rc');
      setTimeout(resolve, dur); return;
    }
    const t0 = performance.now();
    let candidates, lastArea;
    const step = () => {
      const k = (performance.now() - t0) / dur;
      if (k >= 1 || !SV) { resolve(); return; }
      // 同じエリアの候補は回転中だけ共有する。結果の抽選は doRoll で独立して行う。
      if (currentTab === 'roll') {
        if (!candidates || lastArea !== SV.area) {
          candidates = pool();
          lastArea = SV.area;
        }
        const t = pick(luck, candidates);
        name.textContent = t.name; name.className = 'roll-name t' + t.tier;
        roller.style.setProperty('--rc', colorOf(t.tier));
      }
      if (k < 0.85) sfx.tick();
      setTimeout(step, 40 + 230 * k * k);
    };
    step();
  });
}
async function doRoll() {
  if (PAUSED) { pauseTab(); return; }
  if (cutBusy && autoOn && !rolling) { clearTimeout(autoTimer); autoTimer = setTimeout(doRoll, 600); return; } // 演出が終わったらオートを続ける
  if (rolling || cutBusy || !SV) return;
  rolling = true; updateRollBtn();
  const rollNo = SV.rolls + 1, luck = luckFor(rollNo);
  const tags = luckMults(rollNo).map(([t]) => t);
  const res = pick(luck);
  await spin(rollTime() * 1000, luck);
  if (!SV) { rolling = false; return; }
  SV.rolls = rollNo;
  const isNew = !SV.inv[res.id];
  SV.inv[res.id] = (SV.inv[res.id] || 0) + 1;
  let coins = 0;
  if (!isNew) coins = Math.max(1, Math.round(dupCoins(res.n) * coinMult()));
  else { SV.first[res.id] = Date.now(); if (has('newbonus')) coins = Math.round(dupCoins(res.n) * 3 * coinMult()); }
  if (coins && has('rain') && Math.random() < 0.05) { coins *= 10; tags.push('🌧️コインの雨'); }
  const gold = buffVal('gold'); if (gold && coins) { coins *= gold; tags.push(`💰×${gold}`); }
  useCharge('once'); useCharge('gold');
  if (has('pity')) SV.pity = res.tier >= 5 ? 0 : (SV.pity || 0) + 1;
  SV.coins += coins; earn(coins);
  track('roll'); if (res.tier >= 2) track('rare'); if (res.tier >= 3) track('epic'); if (isNew) track('new');
  const st0 = starOf(SV.inv[res.id] - 1, SMAX()), st1 = starOf(SV.inv[res.id], SMAX());
  if (!isNew && st1 > st0 && SV.equip[0] === res.id) setTimeout(refreshMe, 0);
  if (!isNew && st1 > st0) toast(`<b class="t${res.tier}">「${esc(res.name)}」</b>の熟練度が ${stars(st1, SMAX())} に上がった！`, colorOf(res.tier));
  if (!SV.best || res.n > (TITLE[SV.best]?.n || 0)) SV.best = res.id;
  const previousMain = SV.equip[0];
  let equippedNow = false;
  if (!SV.equip[0] || (SV.settings.autoEquip && res.n > (TITLE[SV.equip[0]]?.n || 0))) { SV.equip[0] = res.id; equippedNow = true; }
  SV.recent.unshift({ id: res.id, c: coins, nw: isNew });
  SV.recent.length = Math.min(SV.recent.length, 12);
  // 表示
  const roller = $('#roller'), name = $('#rollName');
  roller.classList.remove('spinning'); roller.classList.add('revealed', 'pop');
  roller.style.setProperty('--rc', colorOf(res.tier));
  roller.classList.toggle('sealed', !!res.sealed);
  clearTimeout(fadeT); fadeT = setTimeout(() => roller.classList.add('faded'), 2600);
  if (currentTab === 'roll' && !document.body.classList.contains('hide-roll') && res.tier >= 2) scatter(roller, res.tier);
  name.textContent = res.name; name.className = 'roll-name t' + res.tier;
  $('#rollMeta').innerHTML = `${isNew ? '<span class="new">NEW</span>' : ''}${odds(res.n)}・${RARITY[res.tier].name}${coins ? `　<span class="coin">+${fmt(coins)} 🪙</span>` : ''}${tags.length ? '　' + tags.join(' ') : ''}`;
  // 封印級：必ず固有の演出を出す。裏で出たとき（や別の演出中）は、戻ったときに出す
  if (res.sealed) { SV.sealPending.push({ id: res.id, nw: isNew }); toast(`<span class="seal-ink">封</span> <b class="t8">${esc(res.name)}</b>（${odds(res.n)}）`, '#ff3155'); }
  const cinematic = !res.sealed && !cutBusy && res.n >= SV.settings.cutMin && !document.hidden && !modal.open;
  if (!cinematic && !cutBusy) sfx.reveal(res.tier);
  save(); updateHeader();
  if (equippedNow) { renderRoll(); if (SV.recent.length > 1) toast(`<b class="t${res.tier}">「${esc(res.name)}」</b>を装備しました`, colorOf(res.tier)); }
  if (currentTab !== 'roll' && res.tier >= 2) toast(`🎲 <b class="t${res.tier}">${esc(res.name)}</b>（${odds(res.n)}）${isNew ? ' NEW!' : ''}`, colorOf(res.tier));
  if (currentTab === 'titles') {
    prependRecent();
    updateRolledTitle(res, isNew, equippedNow ? previousMain : null);
  }
  if (currentTab === 'link' && isNew && res.game) renderLink();
  if (isNew && TITLES.some((t) => t.seal?.of.some((c) => c.title === res.id))) rescan(true);
  if (cinematic) await cutscene(res, isNew);
  rolling = false; updateRollBtn();
  if (res.sealed) await playPendingSeal();
  if (autoOn) autoTimer = setTimeout(doRoll, 220); // 裏でも表と同じ間隔（裏だけ速くならないように）
}
// 裏で出た封印級の演出を、表に戻ったとき（次に開いたときも）に出す
let sealPlaying = false;
async function playPendingSeal() {
  if (sealPlaying || !SV || PAUSED || document.hidden || cutBusy || !SV.sealPending?.length) return;
  sealPlaying = true;
  try {
    while (SV && !document.hidden && !PAUSED && SV.sealPending.length) {
      if (cutBusy) { await sleep(300); continue; }
      const p = SV.sealPending.shift(); save();
      if (!TITLE[p.id]) continue;
      if (modal.open && !PAUSED) closeModal();
      await cutscene(TITLE[p.id], p.nw);
    }
  } finally { sealPlaying = false; }
  if (autoOn && !rolling) { clearTimeout(autoTimer); autoTimer = setTimeout(doRoll, 220); }
}
function sealedScene(t, isNew, preview) {
  const tiles = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2 + Math.random() * 0.2, r0 = 23 + Math.random() * 4, r = 60 + Math.random() * 50, w = 1.6 + Math.random() * 2.2, k = Math.floor(Math.random() * 3);
    return `<i class="sc-tile" style="--x0:${(Math.cos(a) * r0).toFixed(1)}vmin;--y0:${(Math.sin(a) * r0).toFixed(1)}vmin;--x:${(Math.cos(a) * r).toFixed(1)}vmax;--y:${(Math.sin(a) * r).toFixed(1)}vmax;--r:${Math.round(Math.random() * 720 - 360)}deg;--w:${(k === 0 ? w * 1.8 : w).toFixed(1)}vmin;--h:${(k === 1 ? w * 1.8 : w).toFixed(1)}vmin"></i>`;
  }).join('');
  const art = t.id === 'sx1'
    ? `<div class="sc-art sc-art-sx1"><div class="halo"></div><div class="beams">${[0, 1, 2, 3].map((k) => `<i style="--k:${k}"></i>`).join('')}</div>${Array.from({ length: 14 }, () => `<i class="feather" style="--fx:${(Math.random() * 90 - 45).toFixed(1)}vw;--fy:${(Math.random() * 20 - 10).toFixed(1)}vh;--fd:${(5 + Math.random() * 5).toFixed(1)}s;--fl:-${(Math.random() * 8).toFixed(1)}s"></i>`).join('')}</div>`
    : '<div class="sc-art"></div>';
  return `<div class="sc-dark"></div><div class="sc-specks"></div>${art}
    <div class="sc-warn">封 印 解 放</div>
    <div class="sc-gate">${sealCanvas('big')}</div>
    <div class="sc-kanji">封</div>
    <svg class="sc-crack" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4 46 20 53 31 44 45 52 55 47 70 55 84 50 96"/><path d="M44 45 30 40 22 47 10 44"/><path d="M52 55 66 58 74 52 90 57"/><path d="M53 31 64 24 70 13"/><path d="M47 70 36 76 30 90"/></svg>
    <div class="sc-flash"></div>${tiles}
    <div class="sc-reveal"><div class="sc-odds">${odds(t.n)}</div><div class="sc-namewrap">${sealCanvas()}<div class="sc-name t8">${esc(t.name)}</div></div>
      <div class="sc-rar">${RARITY[t.tier].name}${isNew ? '　NEW' : ''}</div><div class="sc-skill">固有スキル「${esc(t.skill.name)}」・再使用 ${t.skill.cd}秒</div></div>
    ${preview ? '<span class="cs-demo">演出プレビュー</span>' : ''}<span class="cs-skip">タップでスキップ</span>`;
}
function cutscene(t, isNew, preview = false) {
  return new Promise((resolve) => {
    cutBusy = true;
    const el = $('#cutscene');
    if (t.sealed) {
      el.className = 'sealed'; el.dataset.tier = t.tier; el.dataset.art = t.id; el.style.setProperty('--cc', '#ff3155');
      el.innerHTML = sealedScene(t, isNew, preview);
      el.hidden = false; el.style.pointerEvents = 'auto';
      sfx.seal();
      const done = () => { if (!cutBusy) return; clearTimeout(timer); el.hidden = true; el.replaceChildren(); el.className = ''; cutBusy = false; cutSkip = null; resolve(); };
      const timer = setTimeout(done, 8000);
      setTimeout(() => { if (cutBusy) cutSkip = done; }, 1500);
      el.onclick = () => cutSkip && cutSkip();
      return;
    }
    el.style.setProperty('--cc', t.accent || colorOf(t.tier));
    el.className = t.n >= 100000 ? 'big' : '';
    el.dataset.tier=t.tier;
    el.dataset.art = t.stars ? 'drum' : t.id==='pp4' ? 'staff' : '';
    el.classList.toggle('preview',preview);
    el.innerHTML = `${preview?'<span class="cs-demo">演出プレビュー</span>':''}${t.accent?medal(t):crest()}<div class="burst"></div><div class="flash"></div><div class="cs-odds">${odds(t.n)}</div><div class="cs-name t${t.tier}">${esc(t.name)}</div><div class="cs-rar" style="color:${colorOf(t.tier)}">${RARITY[t.tier].name}${isNew ? '　NEW' : ''}</div><span class="cs-skip">タップでスキップ</span>`;
    el.hidden = false; el.style.pointerEvents = 'auto';
    sfx.fanfare(t.tier);
    if (t.stars) sfx.drum(t.stars);
    const bloom = setTimeout(()=>scatter(el,t.tier,true),450);
    const done = () => { if (!cutBusy) return; clearTimeout(timer); clearTimeout(bloom); el.hidden = true; el.replaceChildren(); cutBusy = false; cutSkip = null; resolve(); };
    const timer = setTimeout(done, t.n >= 100000 ? 4200 : 2700);
    setTimeout(() => { cutSkip = done; }, 700);
    el.onclick = () => cutSkip && cutSkip();
  });
}
addEventListener('keydown',e=>{
  if (cutBusy && ['Escape','Enter',' '].includes(e.key)) { e.preventDefault(); cutSkip?.(); }
});
function updateRollBtn() {
  const b = $('#rollBtn');
  b.disabled = rolling || cutBusy;
  const label = rolling && !autoOn ? '…' : 'ROLL';
  if (b.firstElementChild.textContent !== label) b.firstElementChild.textContent = label;
}
function updateAutoBtn() {
  const b = $('#autoBtn');
  b.hidden = !has('auto');
  b.setAttribute('aria-pressed', autoOn);
}
function stopAuto() { autoOn = false; clearTimeout(autoTimer); updateAutoBtn(); }
$('#rollBtn').addEventListener('click', () => doRoll());
$('#autoBtn').addEventListener('click', () => {
  autoOn = !autoOn; SV.settings.auto = autoOn; save(); updateAutoBtn();
  if (autoOn) doRoll(); else clearTimeout(autoTimer);
});
document.addEventListener('keydown', (e) => {
  if (!SV || modal.open || e.repeat) return;
  if (e.target.closest('input,textarea,select')) return;
  if (e.code === 'KeyR') { e.preventDefault(); doRoll(); }
  if (e.key === 'Escape' && currentTab !== 'roll') show('roll');
});

// ================= 称号一覧 =================
let titleFilter = 'own';
function updateTitleCount() {
  const ownN = TITLES.filter((t) => SV.inv[t.id]).length, total = TITLES.filter(canHave).length;
  $('#titleCount').textContent = `所持 ${ownN} / ${total}種`;
}

function renderTitles() {
  renderRecent();
  updateTitleCount();
  const L = linkedSet();
  const F = [['own', '所持'], ['debut', '新登場'], ['all', 'すべて'], ['base', '基本'], ['area', 'エリア限定'], ['event', 'イベント'], ['reward', 'ごほうび'], ['link', '連携']];
  $('#titleFilters').innerHTML = F.map(([k, l]) => `<button data-f="${k}" aria-pressed="${k === titleFilter}">${l}</button>`).join('');
  const list = TITLES.filter((t) => {
    if (titleFilter === 'own') return SV.inv[t.id];
    if (titleFilter === 'debut') return t.accent && canHave(t);
    if (titleFilter === 'base') return !t.area && !t.game && !t.event && !t.reward;
    if (titleFilter === 'reward') return !!t.reward;
    if (titleFilter === 'event') return !!t.event;
    if (titleFilter === 'area') return !!t.area;
    if (titleFilter === 'link') return !!t.game;
    return true;
  }).sort((a, b) => b.n - a.n);
  $('#titleGrid').innerHTML = list.map(t => titleCard(t, L)).join('') || `<p class="sub">${titleFilter === 'own' ? 'まだ称号を持っていません。ロールしよう！' : '該当なし'}</p>`;
}

function titleQuantity(n) {
  const rank = starOf(n, SMAX());
  return (rank ? `<i class="mstar">${'★'.repeat(rank)}</i> ` : '') + '×' + fmt(n);
}

function titleCard(t, L) {
  const own = SV.inv[t.id] || 0;
  const eq = SV.equip[0] === t.id ? 'メイン' : has('sub') && SV.equip[1] === t.id ? 'サブ' : '';
  let src = '';
  if (t.game) src = (!canHave(t) ? `🔒 ${t.only.join('・')}専用・` : L.has(t.id) ? '🔗 ' : gameLinked(t.game) ? '🎯 条件まだ・' : '⛓ 未連携・') + esc(GAME[t.game].name);
  else if (t.area) src = '📍 ' + esc(AREA[t.area].name);
  else if (t.reward) src = '🎁 ' + esc(t.cond);
  else if (t.event) src = `${EVENT[t.event].icon} ${EVENT[t.event].name}${eventOn(EVENT[t.event]) ? '・開催中' : '・期間外'}`;
  return `<button class="tcard ${own ? '' : 'locked'} ${t.sealed ? 'sealed' : ''} ${titleFilter==='debut'?'debut-card':''}" data-t="${t.id}" style="--tc:${t.accent || colorOf(t.tier)}">
    ${t.sealed && own ? sealCanvas() : ''}
    ${titleFilter==='debut'?medal(t):''}
    ${titleFilter==='debut'&&t.stars?`<span class="card-star">★${t.stars}</span>`:''}
    ${own && titleFilter!=='debut' ? '<span class="insignia">'+icon(t.skill.type)+'</span>' : ''}
    <span class="nm ${own ? 't' + t.tier : ''}">${esc(t.name)}</span>
    <span class="od">${odds(t.n)}・${RARITY[t.tier].name}</span>
    ${src ? `<span class="src">${src}</span>` : ''}
    ${own ? `<span class="ct">${titleQuantity(own)}</span>` : ''}${eq ? `<span class="eq">${eq}</span>` : ''}
  </button>`;
}

// ロール中は一覧の順序とフォーカスを保ち、開き直したときだけ確率順に並べる。
function updateRolledTitle(t, isNew, previousMain) {
  const grid = $('#titleGrid');
  if (previousMain) grid.querySelector(`[data-t="${previousMain}"] .eq`)?.remove();
  const card = grid.querySelector(`[data-t="${t.id}"]`);
  if (isNew) updateTitleCount();
  if (!card) {
    if (titleFilter === 'own') {
      grid.querySelector(':scope > .sub')?.remove();
      grid.insertAdjacentHTML('beforeend', titleCard(t, linkedSet()));
    }
    return;
  }
  const quantity = card.querySelector('.ct');
  if (!isNew && quantity) {
    quantity.innerHTML = titleQuantity(SV.inv[t.id]);
    if (SV.equip[0] === t.id && card.querySelector('.eq')?.textContent !== 'メイン') {
      card.querySelector('.eq')?.remove();
      card.insertAdjacentHTML('beforeend', '<span class="eq">メイン</span>');
    }
    return;
  }
  // 初取得時もボタン自体は残し、封印級の枠や装備マークを追加する。
  const template = document.createElement('template');
  template.innerHTML = titleCard(t, linkedSet());
  const next = template.content.firstElementChild;
  card.className = next.className;
  card.replaceChildren(...next.childNodes);
}
$('#titleFilters').addEventListener('click', (e) => { const b = e.target.closest('button[data-f]'); if (b) { titleFilter = b.dataset.f; renderTitles(); } });
$('#titleGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) openTitle(b.dataset.t); });

function skillHTML(sk, from) {
  const T = SKILL_TYPES[sk.type];
  return `<div class="skill-box${T.unique ? ' unique' : ''}"><b>「${esc(sk.name)}」 <small>${T.label}・再使用 ${sk.cd}秒${from ? '・' + esc(from) : ''}</small></b><small>${T.desc(sk.p)}</small></div>`;
}
function openTitle(id) {
  const t = TITLE[id], own = SV.inv[id] || 0, s = titleStats(t);
  const L = linkedSet();
  let where = '基本の称号（どのエリアでも出る）';
  if (t.area) where = `${AREA[t.area].name}でだけ出る`;
  if (t.reward) where = `ごほうびの称号：${t.cond}ともらえる（ロールでは出ない）`;
  if (t.event) { const E = EVENT[t.event]; where = `期間限定「${E.name}」（${eventSpan(E)}）の間だけ、どのエリアでも出る${eventOn(E) ? '（開催中！）' : '（今は出ません）'}`; }
  if (t.game) where = `${GAME[t.game].name}と連携すると抽選に追加${t.cond ? `：${t.cond}` : ''}${L.has(t.id) ? '（解放済み・抽選に入っています）' : gameLinked(t.game) ? '（ゲームとは連携済み。この称号の条件はまだ）' : '（未連携）'}`;
  if (t.only) where += `　🔒 ${t.only.join('・')}専用`;
  openModal(`
    ${t.accent?medal(t):''}
    <p class="m-kicker" style="color:${colorOf(t.tier)}">${RARITY[t.tier].name}・${odds(t.n)}・${SHAPES[t.shape].name}型</p>
    <h3 class="m-title t${t.tier}">${esc(t.name)}</h3>
    ${t.desc ? `<p class="m-desc">${esc(t.desc)}</p>` : ''}
    <div class="stat-row"><div class="stat"><small>HP</small><b>${fmt(s.hp)}</b></div><div class="stat"><small>攻撃</small><b>${fmt(s.atk)}</b></div><div class="stat"><small>防御</small><b>${fmt(s.def)}</b></div><div class="stat"><small>素早さ</small><b>${fmt(s.spd)}</b></div></div>
    ${skillHTML(t.skill)}
    ${t.passive ? `<div class="skill-box"><b>パッシブ</b><small>${PASSIVES[t.passive.type](t.passive.v)}</small></div>` : ''}
    <p class="note">${esc(t.seal ? where.replace(t.cond, '') : where)}</p>
    ${t.seal ? sealListHTML(t) : ''}
    ${t.sealed ? '<p class="note seal-note">封印級の称号はサブに装備できません。固有スキルはこの称号だけの能力です。</p>' : ''}
    ${t.accent&&canHave(t)?'<button data-demo class="btn small demo-btn">▷ 演出を見る</button>':''}
    ${own ? `<div class="skill-box"><b>熟練度 <span class="mstar">${stars(starOf(own, SMAX()), SMAX())}</span></b><small>メインに装備すると HP・攻撃・防御 +${Math.round(starOf(own, SMAX()) * STAR_BONUS * 100)}%（★1つにつき +${STAR_BONUS * 100}%）${nextStarAt(own, SMAX()) ? `。次の★まで あと${fmt(nextStarAt(own, SMAX()) - own)}枚` : '。最大です'}</small></div>` : ''}
    <p class="note">所持数 ${fmt(own)}${SV.first[id] ? `・初入手 ${new Date(SV.first[id]).toLocaleDateString('ja-JP')}` : ''}</p>
    ${t.sealed ? sealCanvas() : ''}
    <div class="m-actions">
      ${own ? `<button class="btn primary" data-eq="0" ${SV.equip[0] === id ? 'disabled' : ''}>メインに装備</button>` : ''}
      ${own && has('sub') ? `<button class="btn" data-eq="1" ${SV.equip[1] === id || SV.equip[0] === id || t.sealed ? 'disabled' : ''}>${t.sealed ? 'サブには付けられない' : 'サブに装備'}</button>` : ''}
      <button class="btn" data-close>閉じる</button>
    </div>`, t.sealed ? 'sealed' : '');
  $('#modalBody').onclick = (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    if (e.target.closest('[data-demo]')) { closeModal(); previewTitle(t); return; }
    const b = e.target.closest('[data-eq]'); if (!b) return;
    const slot = +b.dataset.eq;
    if (slot === 1 && t.sealed) return;
    if (slot === 0 && SV.equip[1] === id) SV.equip[1] = TITLE[SV.equip[0]]?.sealed ? null : SV.equip[0];
    SV.equip[slot] = id; save(); closeModal(); renderTitles(); renderRoll();
    toast(`<b class="t${t.tier}">「${esc(t.name)}」</b>を${slot ? 'サブ' : 'メイン'}に装備しました`, colorOf(t.tier));
  };
}

// ================= スキルツリー =================
const TX = 108, TY = 128;
function nodeState(n) { if (SV.tree[n.id]) return 'owned'; return n.req.every((r) => SV.tree[r]) ? 'ready' : 'locked'; }
function renderTree() {
  const minX = Math.min(...TREE.map((n) => n.x)), maxX = Math.max(...TREE.map((n) => n.x)), maxY = Math.max(...TREE.map((n) => n.y));
  const W = (maxX - minX) * TX + 140, H = maxY * TY + 150;
  const pos = (n) => ({ x: (n.x - minX) * TX + 70, y: n.y * TY + 18 });
  const lines = TREE.flatMap((n) => n.req.map((r) => {
    const a = pos(NODE[r]), b = pos(n), on = SV.tree[n.id];
    return `<path d="M${a.x} ${a.y + 31} C${a.x} ${(a.y + b.y) / 2 + 31}, ${b.x} ${(a.y + b.y) / 2 + 31}, ${b.x} ${b.y + 31}" stroke="${on ? '#ffcb3d' : SV.tree[r] ? 'rgba(95,224,143,.55)' : 'rgba(255,255,255,.12)'}" stroke-width="${on ? 3 : 2}" fill="none"/>`;
  })).join('');
  const tree = $('#tree');
  tree.style.width = W + 'px'; tree.style.height = H + 'px';
  tree.innerHTML = `<svg width="${W}" height="${H}">${lines}</svg>` + TREE.map((n) => {
    const p = pos(n), st = nodeState(n);
    return `<button class="node ${st}" data-n="${n.id}" style="left:${p.x}px;top:${p.y}px" aria-label="${esc(n.name)}">
      <span class="ic">${n.icon}</span><span class="nl">${esc(n.name)}</span>${st !== 'owned' && n.cost ? `<span class="cs">🪙${fmt(n.cost)}</span>` : st === 'owned' ? '<span class="cs" style="color:var(--c1)">解禁済み</span>' : ''}
    </button>`;
  }).join('');
}
$('#tree').addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) openNode(b.dataset.n); });
function openNode(id) {
  const n = NODE[id], st = nodeState(n), afford = SV.coins >= n.cost;
  const reqNames = n.req.filter((r) => !SV.tree[r]).map((r) => NODE[r].name);
  openModal(`
    <p class="m-kicker">スキルツリー</p>
    <h3 class="m-title">${n.icon} ${esc(n.name)}</h3>
    <p class="m-desc">${esc(n.desc)}</p>
    ${st === 'owned' ? '<p class="note" style="color:var(--c1)">✓ 解禁済み</p>' : `<p>必要コイン <b style="color:var(--gold)">🪙 ${fmt(n.cost)}</b>　<small class="note">（所持 ${fmt(SV.coins)}）</small></p>`}
    ${reqNames.length ? `<p class="note">先に「${esc(reqNames.join('」「'))}」を解禁してください</p>` : ''}
    <div class="m-actions">
      ${st === 'ready' ? `<button class="btn primary" data-buy ${afford ? '' : 'disabled'}>${afford ? '解禁する' : 'コインが足りない'}</button>` : ''}
      <button class="btn" data-close>閉じる</button>
    </div>`);
  $('#modalBody').onclick = (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    if (!e.target.closest('[data-buy]')) return;
    if (SV.coins < n.cost || nodeState(n) !== 'ready') return;
    SV.coins -= n.cost; SV.tree[n.id] = true; save(); sfx.buy(); closeModal();
    renderTree(); updateHeader(); updateAutoBtn(); applyHide(); refreshMe();
    let extra = '';
    if (n.id === 'auto') extra = '　ROLLボタンの横に「オート」が出ました';
    if (n.id === 'hide') extra = '　ROLLボタンの横の「ハイド」でON/OFF';
    if (n.fx && n.fx.area) { extra = `　広場や前のエリアのポータルから行けます`; if (FW) { const me = FW.world.me; enterMap(FW.map.id, null, { x: me.x, z: me.z, face: me.face }); } }
    if (n.id === 'sub') extra = '　称号画面でサブに装備できます';
    toast(`🌳 <b>${esc(n.name)}</b> を解禁！${extra}`, '#ffcb3d');
  };
}

// ================= フィールド（3Dマップ） =================
// ログインすると広場から始まる。マップの端のポータルで隣のマップへ。
// 同じマップにいる人とは自動で同じ部屋になり、協力して敵を倒せる（闘技場ではプレイヤー同士で戦える）。
const CID = Math.random().toString(36).slice(2, 10);
const PVP_DMG = 0.1; // 対人戦は長めに遊べるよう与ダメージを下げる
const worldRoot = $('#arena');
let FMOD = null, FW = null, entering = null, AVATAR = null, lockToastT = 0;
const loadField = () => (FMOD ||= Promise.all([import('./action/view.js?v=1.18.2'), import('./action/sim.js?v=1.18.2')])
  .then(([v, s]) => ({ ...v, ...s })).catch((e) => { FMOD = null; throw e; }));
const mapOpen = (id) => { const m = MAPS[id]; return !!m && (m.kind === 'hub' || m.kind === 'arena' || m.kind === 'tower' || areaOpen(m.area)); };
const multiOn = () => SV.settings.multi !== false;
const avatarKey = (u) => 'zrng:avatar:' + u;
function loadAvatar() { try { AVATAR = localStorage.getItem(avatarKey(USER)) || null; } catch { AVATAR = null; } }
const numIn = (v, lo, hi, def = 0) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def);

async function enterMap(id, at, pos) {
  if (!SV || PAUSED) return;
  if (!mapOpen(id)) id = HUB;
  const ticket = entering = {};
  let M;
  try { M = await loadField(); } catch { if (entering === ticket) entering = null; toast('⚠️ 3D画面を読み込めませんでした。通信を確かめて再読み込みしてください', '#ff6b7d'); return; }
  if (entering !== ticket || !SV || PAUSED) return;
  entering = null;
  leaveMap();
  const map = MAPS[id], arena = map.kind === 'arena', tower = map.kind === 'tower';
  SV.map = tower ? HUB : id; // 塔は毎回1階から。開き直したら広場に戻る
  if (map.kind === 'field' || map.kind === 'boss') SV.area = map.area;
  if (!areaOpen(SV.area)) SV.area = 'grass';
  applyTheme(); save(); updateHeader();
  const p = pos || arrivePos(map, at);
  const w = new M.World({ bounds: { w: map.w, d: map.d }, pvp: arena, pvpMul: PVP_DMG, cid: CID, net: multiOn() && !tower ? { send: (m) => FW?.net?.send(m) } : null });
  if (arena) w.mode = 'pvp';
  const f = myFighter();
  const me = M.makeUnit(f, { id: CID + ':me', owner: CID, team: arena ? CID : 0, isMe: true, ctl: 'input', x: p.x, z: p.z, face: p.face ?? Math.PI, avatar: AVATAR });
  w.add(me);
  FW = { M, map, world: w, host: !multiOn() || tower, peers: new Map(), spawnT: 0, bossT: 2, deadT: 0, n: 0, net: null, online: false, ghost: null, tower: tower ? { floor: 0, t: 2, cleared: true, over: false } : null };
  w.spawner = fieldTick;
  const portals = map.portals.map((q) => {
    const to = MAPS[q.to];
    return { ...q, pos: portalPos(map, q), label: to.name, sub: to.kind === 'hub' ? '広場' : to.kind === 'arena' ? 'PvP' : to.kind === 'tower' ? `最高 ${SV.tower?.best || 0}階` : AREA[to.area].name, color: AREA[to.area].accent, locked: !mapOpen(q.to) };
  });
  FW.view = M.openArena(worldRoot, {
    world: w, mode: arena ? 'pvp' : 'field', area: AREA[map.area], field: { map, portals },
    me: { name: dispName(USER), title: f.title, tier: f.tier, sub: f.sub }, colorOf,
    auto: !arena && !!SV.settings.autoBattle, onAuto: (v) => { SV.settings.autoBattle = v; save(); },
    onPortal, onEvent: onFieldEvent, sfx, info: fieldInfo,
  });
  if (multiOn() && !tower) startNet(map.id);
  else fillFoes();
  if (tower) setTimeout(() => FW?.tower && FW.view.banner('🗼 挑戦の塔　敵を全部倒すと次の階へ', 'boss'), 300);
  if (currentTab === 'battle') renderAdventure();
}
function leaveMap() {
  if (!FW) return;
  const f = FW; FW = null;
  try { f.net?.send({ t: 'bye' }); } catch { /* */ }
  f.net?.close(); f.view?.destroy();
}
function fieldInfo() {
  if (!FW) return '';
  const A = AREA[FW.map.area];
  const who = !multiOn() ? 'ソロ' : FW.online ? `👥 ${FW.peers.size + 1}人` : '📡 接続中…';
  if (FW.tower) return `🗼 ${FW.tower.floor}階・最高 ${SV.tower?.best || 0}階・ソロ`;
  return `${FW.map.kind === 'hub' || FW.map.kind === 'arena' ? '' : esc(A.name) + '・'}${who}`;
}
function onPortal(p) {
  if (p.locked) {
    if (Date.now() - lockToastT > 2500) { lockToastT = Date.now(); toast(`🔒 「${esc(AREA[MAPS[p.to].area].name)}」は、スキルツリーで解禁すると行けます`, '#ff9a3d'); }
    return;
  }
  sfx.dash();
  enterMap(p.to, p.at);
}
// 自分のキャラの見た目・ステータスを今の装備に合わせる
function refreshMe() {
  if (!FW) return;
  const w = FW.world, me = w.me, f = myFighter();
  const r = me.alive ? me.hp / me.maxHp : 1;
  Object.assign(me, { f, maxHp: f.maxHp, hp: me.alive ? Math.max(1, Math.round(f.maxHp * r)) : 0, name: f.name, title: f.title, tier: f.tier, avatar: AVATAR,
    speed: 5.2 + Math.min(3.4, f.spd * 0.045), atkRate: Math.max(0.34, 0.52 - f.spd * 0.0018) });
  FW.view.refreshMe?.({ name: dispName(USER), title: f.title, tier: f.tier, sub: f.sub });
  sayHi(false);
}

// --- 敵（その部屋のホストが出す） ---
function fieldTick(w, dt) {
  if (!FW || FW.world !== w) return;
  const me = w.me, map = FW.map;
  if (!me.alive) {
    FW.deadT -= dt;
    if (FW.deadT <= 0) {
      const p = map.kind === 'arena' ? { x: (Math.random() * 2 - 1) * 10, z: (Math.random() * 2 - 1) * 10 } : arrivePos(map, map.portals[0].id);
      w.revive(me, p.x, p.z);
    }
  }
  if (FW.tower) return towerTick(w, dt);
  if (!FW.host || !map.foes) return;
  if (map.foes.boss) {
    FW.bossT -= dt;
    if (FW.bossT <= 0 && !w.units.some((u) => u.boss && u.alive && u.owner === CID)) { FW.bossT = Infinity; spawnFoe(true); }
  }
  FW.spawnT -= dt;
  if (FW.spawnT > 0) return;
  FW.spawnT = 3;
  const alive = w.units.filter((u) => u.team === 1 && u.alive && !u.boss && u.owner === CID).length;
  if (alive < map.foes.n) spawnFoe(false);
}
function fillFoes() {
  if (!FW || !FW.host || !FW.map.foes) return;
  const have = FW.world.units.filter((u) => u.team === 1 && u.alive && !u.boss && u.owner === CID).length;
  for (let i = have; i < FW.map.foes.n; i++) spawnFoe(false);
}
function spawnFoe(boss) {
  const { M, map, world: w } = FW, A = AREA[map.area], F = map.foes;
  const players = 1 + FW.peers.size;
  const spot = () => {
    for (let i = 0; i < 40; i++) {
      const x = (Math.random() * 2 - 1) * (map.w - 4), z = (Math.random() * 2 - 1) * (map.d - 4);
      if (w.units.some((u) => u.kind === 'hero' && u.alive && Math.hypot(u.x - x, u.z - z) < 10)) continue;
      if (map.portals.some((q) => { const pp = portalPos(map, q); return Math.hypot(pp.x - x, pp.z - z) < 7; })) continue;
      return { x, z };
    }
    return { x: 0, z: -map.d * 0.5 };
  };
  let f, shape, o, m;
  if (boss) {
    const [name, sh, sk] = A.bossE; shape = sh; m = A.boss;
    f = enemyFighter(name, sh, sk, m, true);
    o = { boss: true, x: 0, z: -map.d * 0.3, hpMul: 9 * (1 + 0.6 * (players - 1)) };
  } else {
    const [name, sh, sk] = A.enemies[F.idx[Math.floor(Math.random() * F.idx.length)]]; shape = sh;
    m = F.m[0] + (F.m[1] - F.m[0]) * Math.random();
    const gold = Math.random() < GOLD_RATE * (1 + dayB('gold')); // まれに黄金の敵（HP3倍・倒すとコイン15倍とポーション）
    f = enemyFighter(gold ? GOLD_PREFIX + name : name, sh, sk, m, false);
    o = { ...spot(), hpMul: gold ? 6.6 : 2.2 };
    if (gold) setTimeout(() => FW?.view.banner(`✨ 黄金の${name}が現れた！`, 'boss'), 50);
  }
  const u = M.enemyUnit(f, shape, { ...o, id: CID + ':e' + (FW.n++), owner: CID });
  u.m = m;
  w.add(u);
  FW.net?.send({ t: 'esp', l: [packFoe(u)] });
  if (boss) { FW.view.banner(`${A.bossE[0]} が現れた！`, 'boss'); }
}
const r1 = (v) => Math.round(v * 10) / 10;
function packFoe(u) {
  return { id: u.id, n: u.name, sh: u.shape, b: u.boss ? 1 : 0, x: r1(u.x), z: r1(u.z), hx: r1(u.home.x), hz: r1(u.home.z), hp: Math.round(u.hp), mh: u.maxHp,
    a: u.f.atk, d: u.f.def, s: u.f.spd, c: u.f.crit, t: u.f.tier, k: u.f.skills.map((s) => [s.type, s.name]), m: u.m };
}
function unpackFoe(o, from) {
  if (!o || typeof o !== 'object' || !SHAPES[o.sh]) return null;
  const tier = numIn(o.t, 0, RARITY.length - 1) | 0, W = FW.map.w + 2, D = FW.map.d + 2;
  const f = {
    name: String(o.n || '敵').slice(0, 30), title: o.b ? 'ボス' : '敵', titleId: null, tier, enemy: true, boss: !!o.b,
    maxHp: Math.round(numIn(o.mh, 1, 1e9, 100)), atk: Math.round(numIn(o.a, 1, 1e7, 10)), def: Math.round(numIn(o.d, 1, 1e7, 10)), spd: Math.round(numIn(o.s, 1, 1e4, 10)),
    crit: numIn(o.c, 0, 0.6), regen: 0,
    skills: (Array.isArray(o.k) ? o.k : []).slice(0, 2).filter((k) => Array.isArray(k) && SKILL_TYPES[k[0]]).map((k) => ({ type: k[0], name: String(k[1] || '').slice(0, 24), cd: SKILL_TYPES[k[0]].cd, p: skillParams(k[0], tier) })),
  };
  const u = FW.M.enemyUnit(f, o.sh, { id: o.id, owner: from, ctl: 'remote', raw: true, boss: !!o.b, x: numIn(o.x, -W, W), z: numIn(o.z, -D, D) });
  u.hp = Math.round(numIn(o.hp, 0, f.maxHp, f.maxHp)); u.m = numIn(o.m, 0, 1000, 1);
  u.tx = u.x; u.tz = u.z; u.home = { x: numIn(o.hx, -W, W, u.x), z: numIn(o.hz, -D, D, u.z) };
  if (u.hp <= 0) u.alive = false;
  return u;
}
function sendAllFoes() {
  if (!FW || !FW.net) return;
  const l = FW.world.units.filter((u) => u.team === 1 && u.alive && u.owner === CID).map(packFoe);
  if (l.length) FW.net.send({ t: 'esp', l });
}

// --- 倒した・倒された ---
function onFieldEvent(e) {
  if (!FW || e.type !== 'die') return;
  const w = FW.world, u = w.unit(e.id);
  if (!u) return;
  if (u.kind !== 'hero' || u.local) setTimeout(() => { if (FW && FW.world === w && !u.alive) w.remove(u.id); }, 1500);
  if (u.isMe) {
    // 不屈：90秒に1回、その場で HP30% で立ち上がる
    if (has('revive') && FW.map.kind !== 'arena' && !FW.ghost && Date.now() - (FW.reviveAt || 0) > 90000) {
      FW.reviveAt = Date.now(); FW.deadT = 4;
      setTimeout(() => {
        if (!FW || FW.world !== w || w.me.alive) return;
        w.revive(w.me, w.me.x, w.me.z); w.me.hp = Math.max(1, Math.round(w.me.maxHp * 0.3));
        FW.view.banner('🔥 不屈！ HP30%で立ち上がった', 'revive'); sfx.potion();
      }, 700);
      return;
    }
    if (FW.tower) return towerOver(w);
    FW.deadT = 4;
    FW.view.banner('やられた…　4秒後に復活', 'dead');
    sfx.lose();
    const k = w.unit(e.by);
    if (FW.ghost) { w.remove(FW.ghost.id); FW.ghost = null; toast('ゴーストに負けてしまった…'); }
    else if (FW.map.kind === 'arena' && k && k.kind === 'hero') { SV.pvp.l++; track('ghost'); save(); }
    return;
  }
  if (u.team === 1) return FW.tower ? towerKill(u) : foeReward(u);
  if (u.kind === 'hero' && e.by === w.me.id) {
    if (u.local) return ghostReward(u);
    const coins = Math.max(20, Math.round(fighterPower(u.f) / 5));
    SV.pvp.w++; SV.coins += coins; earn(coins); track('ghost');
    const pot = dropPotion(0.5, 2);
    toast(`⚔️ <b>${esc(u.name)}</b> を倒した！ 🪙+${fmt(coins)}${pot ? '　' + potionLabel(pot) : ''}`, '#ffcb3d');
    sfx.win(); save(); updateHeader();
  }
}
function foeReward(u) {
  const A = AREA[FW.map.area], m = u.m || A.m0, idx = AREAS.indexOf(A);
  let coins = u.boss ? Math.round(8 * Math.pow(m, 1.6) * 2) : Math.max(1, Math.round(2.5 * Math.pow(m, 1.5)));
  SV.kills[A.id] = (SV.kills[A.id] || 0) + 1;
  const gold = !u.boss && u.name.startsWith(GOLD_PREFIX);
  const bt = beastKill(gold ? u.name.slice(GOLD_PREFIX.length) : u.name, A, !!u.boss);
  if (gold) { coins *= 15; SV.golden = (SV.golden || 0) + 1; }
  let note = '';
  if (u.boss) {
    if ((SV.pve[A.id] || 0) < 10) { SV.pve[A.id] = 10; coins *= 3; note = '初討伐ボーナス ×3！'; }
    track('boss');
    if (u.owner === CID) FW.bossT = 45;
  } else SV.pve[A.id] = Math.max(SV.pve[A.id] || 0, Math.min(9, Math.floor(SV.kills[A.id] / 12)));
  track('pve');
  coins = Math.round(coins * (1 + treeSum('killCoin') + beastStars(SV) * BEAST_COIN * beastMul()) * (u.boss && has('bossHunt') ? 2 : 1) * (1 + dayB('kill')));
  SV.coins += coins; earn(coins);
  const bh = u.boss && has('bossHunt');
  const pot = dropPotion(u.boss ? (bh ? 0.85 : 0.55) : gold ? 1 : 0.04, idx + (bh ? 2 : 0) + (gold ? 2 : 0));
  FW.view.float?.(u, `+${fmt(coins)}🪙`, 'coin');
  if (gold) toast(`<b>${esc(u.name)}</b> を倒した！ 🪙+${fmt(coins)}${pot ? '　' + potionLabel(pot) : ''}`, '#ffd76a');
  else if (u.boss) { toast(`👑 <b>${esc(u.name)}</b> を倒した！ 🪙+${fmt(coins)}${pot ? '　' + potionLabel(pot) : ''}${note ? '<br>' + note : ''}`, A.accent); sfx.win(); }
  else if (pot) toast(`${potionLabel(pot)} を手に入れた！`, POTIONS[pot.kind].color);
  if (bt) toast(bt, '#9ef0ff');
  save(); updateHeader();
}
// 討伐図鑑：種類ごとの討伐数。★が上がったらコイン（★は冒険のコインとステータスに効く）
function beastKill(name, A, boss) {
  const b = BEASTS.find((x) => x.name === name && x.area === A.id);
  if (!b) return '';
  SV.beast = SV.beast || {};
  const before = beastStar(SV.beast[name], boss);
  SV.beast[name] = (SV.beast[name] || 0) + 1;
  const after = beastStar(SV.beast[name], boss);
  if (after === before) return '';
  const prize = beastPrize(A, boss, after);
  SV.coins += prize; earn(prize);
  if (FW) refreshMe();
  if (after === 4) setTimeout(checkRewards, 600);
  return after === 1 ? `📖 討伐図鑑に「${esc(name)}」を登録！ 🪙+${fmt(prize)}` : `📖 「${esc(name)}」が ${BEAST_RANK[after]} に！ 🪙+${fmt(prize)}`;
}

// --- 挑戦の塔 ---
// 敵の群れを全部倒すと次の階。10階ごとにボス。倒れたらそこで終わり（最高記録は残る）
const towerM = (F) => 0.8 * Math.pow(1.13, F - 1);
function towerTick(w, dt) {
  const T = FW.tower;
  if (T.over || w.units.some((u) => u.team === 1 && u.alive)) return;
  if (!T.cleared) { T.cleared = true; T.t = 2.5; towerClear(T.floor); }
  T.t -= dt;
  if (T.t > 0) return;
  T.floor++; T.cleared = false;
  towerWave(T.floor);
}
function towerWave(F) {
  const { M, world: w } = FW, m = towerM(F), boss = F % 10 === 0;
  const A = AREAS[Math.min(AREAS.length - 1, Math.floor((F - 1) / 6))];
  const n = boss ? 1 : Math.min(8, 3 + Math.floor(F / 4));
  for (let i = 0; i < n; i++) {
    const [name, sh, sk] = boss ? A.bossE : A.enemies[Math.floor(Math.random() * A.enemies.length)];
    const f = enemyFighter(name, sh, sk, m, boss), a = (i / n) * Math.PI * 2 + Math.random(), r = boss ? 4 : 6 + Math.random() * 6;
    const u = M.enemyUnit(f, sh, { x: Math.sin(a) * r, z: -Math.abs(Math.cos(a) * r) * 0.6 - 2, hpMul: boss ? 6 : 1.6, boss, id: CID + ':e' + (FW.n++), owner: CID });
    u.m = m;
    w.add(u);
  }
  FW.view.banner(boss ? `🗼 ${F}階　ボス「${A.bossE[0]}」！` : `🗼 ${F}階`, 'boss');
}
function towerClear(F) {
  if (!F) return;
  const m = towerM(F), T = SV.tower || (SV.tower = { best: 0, runs: 0, floors: 0 });
  let coins = Math.round(6 * Math.pow(m, 1.5) * (F % 10 === 0 ? 5 : 1) * (1 + treeSum('killCoin')) * (1 + treeSum('towerCoin') + dayB('tower')));
  let extra = '';
  T.floors = (T.floors || 0) + 1;
  if (F > (T.best || 0)) {
    T.best = F; coins += Math.round(40 * Math.pow(m, 1.4) * (1 + treeSum('towerCoin'))); extra = '　🏅最高記録！';
    if (F % 10 === 0) {
      const key = F >= 50 ? 'once3' : F >= 30 ? 'once2' : 'once1';
      SV.medals = (SV.medals || 0) + 1; SV.potions[key] = (SV.potions[key] || 0) + 1;
      extra += `　🎖+1・${potName(key)}`;
    }
  }
  SV.coins += coins; earn(coins); track('tower');
  if (TITLES.some((t) => t.reward?.tower === F)) setTimeout(checkRewards, 600);
  toast(`🗼 ${F}階 突破！ 🪙+${fmt(coins)}${extra}`, '#d1a3ff');
  sfx.win(); save(); updateHeader();
}
function towerKill(u) {
  const F = FW.tower.floor, m = u.m || 1;
  const coins = Math.max(1, Math.round(1.5 * Math.pow(m, 1.5) * (1 + treeSum('killCoin') + beastStars(SV) * BEAST_COIN * beastMul()) * (1 + treeSum('towerCoin') + dayB('tower'))));
  SV.kills.tower = (SV.kills.tower || 0) + 1;
  SV.coins += coins; earn(coins); track('pve');
  FW.view.float?.(u, `+${fmt(coins)}🪙`, 'coin');
  const pot = dropPotion(u.boss ? 0.6 : 0.03, Math.floor(F / 10));
  if (pot) toast(`${potionLabel(pot)} を手に入れた！`, POTIONS[pot.kind].color);
  save(); updateHeader();
}
function towerOver(w) {
  const T = FW.tower, S = SV.tower || (SV.tower = { best: 0, runs: 0, floors: 0 });
  T.over = true; FW.deadT = 1e9; S.runs = (S.runs || 0) + 1;
  const done = Math.max(0, T.floor - 1);
  FW.view.banner(`🗼 ${T.floor}階で力尽きた…（${done}階まで突破・最高 ${S.best || 0}階）`, 'dead');
  sfx.lose(); save();
  setTimeout(() => { if (FW && FW.world === w) enterMap(HUB, 'tower'); }, 3500);
}

// --- マルチプレイ ---
function startNet(room) {
  const n = new FieldNet({
    room, cid: CID,
    onMsg: (m, from) => { if (FW && FW.net === n) onNetMsg(m, from); },
    onRole: (isHost) => { if (FW && FW.net === n) onRole(isHost); },
    onStatus: (s) => { if (FW && FW.net === n) FW.online = s === 'online'; },
  });
  FW.net = n;
  if (!n.available()) { FW.host = true; fillFoes(); return; }
  n.start();
}
function onRole(isHost) {
  const w = FW.world;
  FW.host = isHost;
  if (isHost) {
    for (const u of w.units.filter((x) => x.ctl === 'remote' && x.team === 1)) w.remove(u.id);
    FW.spawnT = 0; FW.bossT = Math.min(FW.bossT, 2); fillFoes();
  } else for (const u of w.units.filter((x) => x.team === 1 && x.owner === CID)) w.remove(u.id);
  sayHi(true);
}
function sayHi(ask) {
  if (!FW || !FW.net) return;
  const me = FW.world.me;
  FW.net.send({ t: 'hi', q: ask ? 1 : 0, p: { f: myFighter(), x: r1(me.x), z: r1(me.z), av: AVATAR } });
}
function onNetMsg(m, from) {
  if (!m || typeof m !== 'object') return;
  const w = FW.world;
  if (m.t === 'hostgone') { for (const u of w.units.filter((x) => x.ctl === 'remote')) w.remove(u.id); FW.peers.clear(); return; }
  if (typeof from !== 'string' || from === CID) return;
  if (m.t === 'hi') {
    const p = m.p && typeof m.p === 'object' ? m.p : {}, f = cleanFighter(p.f);
    if (!f) return;
    const id = from + ':me', av = typeof p.av === 'string' && /^data:image\/(png|webp|jpeg);base64,/.test(p.av) && p.av.length < 500000 ? p.av : null;
    const isNew = !FW.peers.has(from);
    FW.peers.set(from, { name: f.name });
    const old = w.unit(id);
    const u = FW.M.makeUnit(f, { id, owner: from, team: FW.map.kind === 'arena' ? from : 0, ctl: 'remote', x: old ? old.x : numIn(p.x, -FW.map.w, FW.map.w), z: old ? old.z : numIn(p.z, -FW.map.d, FW.map.d), avatar: av });
    if (old) { u.alive = old.alive; u.hp = Math.min(old.hp, u.maxHp); w.remove(id); }
    u.tx = u.x; u.tz = u.z;
    w.add(u);
    if (isNew) toast(`👋 <b>${esc(f.name)}</b> がやってきた`, '#83e9ff');
    if (m.q) { sayHi(false); if (FW.host) sendAllFoes(); }
    return;
  }
  if (m.t === 'esp' && Array.isArray(m.l)) {
    for (const o of m.l.slice(0, 30)) {
      if (!o || typeof o.id !== 'string' || !o.id.startsWith(from + ':') || w.unit(o.id)) continue;
      const u = unpackFoe(o, from); if (u) w.add(u);
    }
    return;
  }
  if (m.t === 'bye') {
    const p = FW.peers.get(from);
    w.removeOwner(from); FW.peers.delete(from);
    if (p) toast(`${esc(p.name)} が別の場所へ行きました`);
    return;
  }
  w.onNet(m, from);
}

// 届いた戦闘データは、知っている形に作り直してから使う
function cleanFighter(f) {
  if (!f || typeof f !== 'object') return null;
  const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
  const tier = num(f.tier, 0, RARITY.length - 1) | 0;
  const skills = (Array.isArray(f.skills) ? f.skills : []).slice(0, 2).filter((s) => s && SKILL_TYPES[s.type]).map((s) => ({
    type: s.type, name: String(s.name || SKILL_TYPES[s.type].label).slice(0, 24), cd: SKILL_TYPES[s.type].cd, p: skillParams(s.type, tier),
  }));
  if (!skills.length) return null;
  return {
    name: String(f.name || '相手').slice(0, 20), title: String(f.title || '').slice(0, 30), titleId: TITLE[f.titleId] ? f.titleId : 'b01',
    sub: f.sub ? String(f.sub).slice(0, 30) : null, tier,
    maxHp: Math.round(num(f.maxHp, 1, 1e8)), atk: Math.round(num(f.atk, 1, 1e7)), def: Math.round(num(f.def, 1, 1e7)), spd: Math.round(num(f.spd, 1, 1e4)),
    crit: num(f.crit, 0, 0.6), critMul: num(f.critMul, 1.6, 2), regen: num(f.regen, 0, 0.2), skills,
  };
}

function dropPotion(chance, bonusTier = 0) {
  const max = potionTierMax();
  const seer = has('potSeer');
  if (!max || Math.random() > chance * (seer ? 1.5 : 1) * (1 + dayB('pot'))) return null;
  if (seer) bonusTier += 1;
  const r = Math.random();
  let tier = 1;
  if (max >= 3 && r < 0.08 + 0.03 * bonusTier) tier = 3;
  else if (max >= 2 && r < 0.32 + 0.04 * bonusTier) tier = 2;
  const kinds = potionKinds(), kind = kinds[Math.floor(Math.random() * kinds.length)];
  const key = kind + tier;
  SV.potions[key] = (SV.potions[key] || 0) + 1;
  return { kind, tier };
}
const potionKinds = () => Object.keys(POTIONS).filter((k) => !POTIONS[k].need || has(POTIONS[k].need));
const potDurMul = () => 1 + treeSum('potDur');
const potionLabel = (p) => `${POTIONS[p.kind].icon} ${POTIONS[p.kind].name} ${ROMAN[p.tier - 1]}`;

// --- 冒険パネル ---
const HOWTO = `<div class="howto">
  <span><b>移動</b> WASD・矢印／画面の左側をドラッグ</span><span><b>攻撃</b> J・左クリック／⚔ボタン（3段目は強攻撃）</span>
  <span><b>スキル</b> K・L／✦ボタン（装備中の称号の技）</span><span><b>ダッシュ</b> Space・Shift（一瞬無敵）</span>
  <span><b>ロール</b> R キー／ROLLボタン</span><span><b>ポータル</b> マップの端の光る輪に入ると隣のマップへ</span>
  <span><b>赤い予兆</b>が出たらダッシュでよけよう</span><span><b>AUTO</b> で近くの敵と自動で戦います</span></div>`;
function renderAdventure() {
  const me = myFighter(), map = FW ? FW.map : MAPS[SV.map] || MAPS[HUB];
  const myCode = makeBattleCode();
  $('#battleBody').innerHTML = `
    <div class="panel">
      <div class="row" style="justify-content:space-between"><h3>📍 ${esc(map.name)}</h3><span class="note">${fieldInfo()}</span></div>
      <p class="note">${map.kind === 'hub' ? '各エリアへのポータルと、闘技場・挑戦の塔がある広場です。' : map.kind === 'tower' ? `ひとりで挑む塔です。敵の群れを全部倒すと次の階へ。10階ごとにボス。倒れたらそこまでで、最高記録（今は ${SV.tower?.best || 0}階）を更新するとボーナス。` : map.kind === 'arena' ? 'プレイヤー同士で戦える闘技場です。倒すとコインがもらえます。' : map.kind === 'boss' ? 'エリアのボスが現れるマップです。仲間と協力して倒そう。' : '敵を倒すとコインと、たまにポーションが手に入ります。'}
      ロールは今いるエリア（<b>${esc(AREA[SV.area].name)}</b>）の称号から出ます。</p>
      ${map.kind !== 'hub' ? '<div class="row" style="margin-top:8px"><button class="btn small" id="goHub">広場に戻る</button></div>' : ''}
      <p class="note" style="margin-top:6px">${multiOn() ? '同じマップにいる友だちとは自動で一緒に遊べます（設定でOFFにできます）。' : 'マルチプレイはOFFです（設定でONにできます）。'}</p>
    </div>
    <div class="panel combat-card">
      <div class="row" style="justify-content:space-between"><h3>あなたの戦力</h3><span class="power">戦闘力 <b>${fmt(fighterPower(me))}</b></span></div>
      <p class="note"><b class="t${me.tier}">${esc(me.title)}</b>${me.sub ? ` ＋ ${esc(me.sub)}` : ''}　HP ${fmt(me.maxHp)}・攻撃 ${fmt(me.atk)}・防御 ${fmt(me.def)}・素早さ ${fmt(me.spd)}</p>
      <p class="note">スキル：${me.skills.map((s) => `<b>${esc(s.name)}</b>（${SKILL_TYPES[s.type].label}・${s.cd}秒）`).join('　')}</p>
      <p class="note">${potionTierMax() ? `敵を倒すと確率でポーション（I〜${ROMAN[potionTierMax() - 1]}）が手に入ります` : 'スキルツリーで「ポーション I 解禁」を取ると、敵を倒した時にポーションが手に入ります'}</p>
      <details class="controls-help" ${matchMedia('(min-width: 701px)').matches ? 'open' : ''}><summary>操作方法</summary>${HOWTO}</details>
    </div>
    <div class="panel">
      <h3>エリアの討伐</h3>
      <div class="area-prog">${AREAS.map((a) => {
        const st = SV.pve[a.id] || 0, open = areaOpen(a.id);
        return `<div class="ap ${open ? '' : 'locked'}" style="--zone:${a.accent}"><b>${open ? '' : '🔒 '}${esc(a.name)}</b><div class="stage-progress"><i style="width:${st * 10}%"></i></div><small>${open ? `討伐 ${fmt(SV.kills[a.id] || 0)}体・${st >= 10 ? '👑 ボス討伐済み' : `段階 ${st}/10`}` : 'スキルツリーで解禁'}</small></div>`;
      }).join('')}</div>
      <p class="note">敵を12体倒すごとに段階が上がり、ボスを倒すと10になります。</p>
    </div>
    <div class="panel">
      <h3>ゴースト対戦（闘技場）</h3>
      <p class="note">自分のバトルコードを友だちに送ると、相手は闘技場であなたの分身（AI）と戦えます。勝つと1つのコードにつき1日1回報酬あり。</p>
      <p class="note" style="margin-top:8px">あなたのバトルコード（${esc(me.title)}・戦闘力 ${fmt(fighterPower(me))}）</p>
      <div class="row"><input type="text" readonly value="${esc(myCode)}" class="codebox" id="myBCode"><button class="btn small" id="copyBCode">コピー</button></div>
      <div class="row" style="margin-top:10px"><input type="text" id="ghostIn" placeholder="友だちのバトルコードを貼り付け"><button class="btn" id="ghostGo">呼び出す</button></div>
      <p class="note">戦績 ${SV.pvp.w}勝 ${SV.pvp.l}敗</p>
    </div>`;
}
$('#battleBody').addEventListener('click', async (e) => {
  if (e.target.closest('#goHub')) { show('roll'); enterMap(HUB); return; }
  if (e.target.closest('#copyBCode')) { try { await navigator.clipboard.writeText($('#myBCode').value); toast('バトルコードをコピーしました'); } catch { $('#myBCode').select(); } return; }
  if (e.target.closest('#ghostGo')) startGhost($('#ghostIn').value.trim());
});

// --- ゴースト（闘技場で自分だけが戦う相手） ---
function makeBattleCode() {
  const f = myFighter();
  const body = b64e(JSON.stringify({ n: dispName(USER), e: [SV.equip[0], has('sub') ? SV.equip[1] : null].filter(Boolean), b: { hp: treeSum('hp'), atk: treeSum('atk'), def: treeSum('def') }, p: fighterPower(f) }));
  return `ZRNGB1-${body}-${signOf('battle', body)}`;
}
function readBattleCode(code) {
  const m = String(code).match(/^ZRNGB1-([A-Za-z0-9_-]+)-([0-9a-f]{8})$/);
  if (!m || signOf('battle', m[1]) !== m[2]) throw new Error('バトルコードが正しくありません');
  const d = JSON.parse(b64d(m[1]));
  const ids = (d.e || []).filter((id) => TITLE[id]).slice(0, 2);
  if (!ids.length) throw new Error('バトルコードの中身が読めません');
  const cap = (v) => Math.max(0, Math.min(0.5, +v || 0));
  return { f: playerFighter(String(d.n || '???').slice(0, 20) + 'の分身', ids, { hp: cap(d.b?.hp), atk: cap(d.b?.atk), def: cap(d.b?.def) }), key: m[2] };
}
function startGhost(code) {
  if (!FW || FW.map.kind !== 'arena') { toast('ゴーストは闘技場で呼び出せます（広場の左のポータル）'); return; }
  if (FW.ghost) { toast('ゴーストはもう呼び出しています'); return; }
  let g;
  try { g = readBattleCode(code); } catch (e) { toast('⚠️ ' + esc(e.message), '#ff6b7d'); return; }
  const w = FW.world, me = w.me;
  if (!me.alive) return;
  const u = FW.M.makeUnit(g.f, { id: CID + ':ghost' + (FW.n++), owner: CID, team: 'ghost', ctl: 'ai', only: me.id, local: true, x: Math.max(-12, Math.min(12, me.x + 7)), z: me.z, face: -Math.PI / 2, dodge: 0.55 });
  w.add(u);
  FW.ghost = { id: u.id, key: g.key, power: fighterPower(g.f) };
  show('roll');
  FW.view.banner(`${g.f.name} が現れた！`);
}
function ghostReward(u) {
  const g = FW.ghost; FW.ghost = null;
  if (!g || g.id !== u.id) return;
  track('ghost');
  if (SV.ghost[g.key] !== today()) {
    SV.ghost[g.key] = today();
    const coins = Math.max(10, Math.round(g.power / 10)), pot = dropPotion(0.3, 1);
    SV.coins += coins; earn(coins);
    toast(`👻 ゴーストに勝った！ 🪙+${fmt(coins)}${pot ? '　' + potionLabel(pot) : ''}`, '#ffcb3d');
  } else toast('ゴーストに勝った！（このゴーストからの報酬は今日はもう受け取りました）');
  sfx.win(); save(); updateHeader();
}

// ================= ポーション =================
function renderPotions() {
  const max = potionTierMax();
  $('#potionSub').textContent = max ? `敵を倒すと確率でポーション I〜${ROMAN[max - 1]} が手に入ります` : 'スキルツリーの「ポーション I 解禁」で、敵を倒した時にポーションが手に入るようになります';
  const avail = new Set(potionKinds());
  const cards = Object.entries(POTIONS).filter(([kind, P]) => avail.has(kind) || P.tiers.some((_, i) => SV.potions[kind + (i + 1)] > 0)).flatMap(([kind, P]) => P.tiers.map((t, i) => {
    const key = kind + (i + 1), n = SV.potions[key] || 0;
    const how = P.instant ? 'すぐ効く' : P.charge ? `${t.n}回` : `${Math.round(t.min * potDurMul() * 10) / 10}分`;
    const brew = has('brew') && i < P.tiers.length - 1 ? `<button class="btn small" data-brew="${key}" ${n >= 3 ? '' : 'disabled'} title="3個で ${P.name} ${ROMAN[i + 1]} を1個">調合</button>` : '';
    return `<div class="pot" style="${n ? '' : 'opacity:.45'}"><div class="pic" style="border-color:${P.color};color:${P.color}">${P.icon}</div>
      <div class="pinfo"><b>${P.name} ${ROMAN[i]}</b><small>${P.fmt(t.v)}・${how}　所持 ${n}</small></div>
      <div class="pbtns"><button class="btn small" data-use="${key}" ${n ? '' : 'disabled'}>使う</button>${brew}</div></div>`;
  })).join('');
  const more = Object.keys(POTIONS).filter((k) => !avail.has(k)).map((k) => NODE[POTIONS[k].need].name);
  $('#potionBody').innerHTML = `<div class="panel"><h3>効果中</h3><div id="activeBuffs"></div></div>${shopHTML()}<div class="pot-grid">${cards}</div>
    <p class="note" style="margin-top:12px">同じ種類のポーションは一番強い効果だけが効きます。同じものを重ねて使うと効果時間（回数）が延びます。攻撃・防御などの戦闘ポーションは冒険中の戦いに効き、回復ポーションは使った瞬間にHPが戻ります。${more.length ? `<br>スキルツリーの「${[...new Set(more)].join('」「')}」で、ほかの種類も出るようになります。` : ''}</p>`;
  renderActiveBuffs();
}
// ショップ：コインでポーションを買う（1日に買える数に上限。毎日0時に戻る）
function shopDay() { if (!SV.shop || SV.shop.day !== today()) SV.shop = { day: today(), n: {} }; return SV.shop; }
function shopHTML() {
  const max = potionTierMax(); if (!max) return '';
  const sh = shopDay();
  const rows = potionKinds().filter((k) => SHOP_PRICE[k]).flatMap((kind) => SHOP_PRICE[kind].slice(0, Math.min(3, max)).map((price, i) => {
    const P = POTIONS[kind], key = kind + (i + 1), left = SHOP_LIMIT[i] - (sh.n[key] || 0);
    return `<div class="shop-item"><span class="pic" style="color:${P.color}">${P.icon}</span><span class="sname"><b>${P.name} ${ROMAN[i]}</b><small>${P.fmt(P.tiers[i].v)}</small></span>
      <button class="btn small" data-shop="${key}" ${left > 0 && SV.coins >= price ? '' : 'disabled'}>🪙${fmt(price)}</button><small class="sleft">${left > 0 ? `今日あと${left}個` : '売り切れ'}</small></div>`;
  })).join('');
  return `<details class="panel shop" ${shopOpen ? 'open' : ''}><summary><h3>🛒 ショップ</h3><span class="note">コインでポーションを買えます。1日に買える数（I は5個・II は3個・III は1個）は毎日0時に戻ります。</span></summary><div class="shop-grid">${rows}</div></details>`;
}
let shopOpen = false;
function renderActiveBuffs() {
  const box = $('#activeBuffs'); if (!box) return;
  const now = Date.now();
  box.innerHTML = SV.buffs.filter((b) => b.until > now).map((b) => {
    const P = POTIONS[b.kind], s = Math.ceil((b.until - now) / 1000);
    return `<p style="margin:2px 0;color:${P.color}">${P.icon} ${P.name} ${ROMAN[b.tier - 1]}（${P.fmt(P.tiers[b.tier - 1].v)}）${b.left ? '' : '残り '}${buffLeft(b, s)}</p>`;
  }).join('') || '<p class="note" style="margin:0">なし</p>';
}
$('#potionBody').addEventListener('toggle', (e) => { if (e.target.classList?.contains('shop')) shopOpen = e.target.open; }, true);
$('#potionBody').addEventListener('click', (e) => {
  const sb = e.target.closest('[data-shop]');
  if (sb) {
    const key = sb.dataset.shop, kind = key.slice(0, -1), tier = +key.slice(-1), price = SHOP_PRICE[kind]?.[tier - 1], sh = shopDay();
    if (!price || tier > potionTierMax() || !potionKinds().includes(kind) || (sh.n[key] || 0) >= SHOP_LIMIT[tier - 1] || SV.coins < price) return;
    SV.coins -= price; sh.n[key] = (sh.n[key] || 0) + 1; SV.shopBuy = (SV.shopBuy || 0) + 1;
    SV.potions[key] = (SV.potions[key] || 0) + 1;
    save(); sfx.buy(); updateHeader(); renderPotions();
    return toast(`🛒 ${potName(key)} を買った！ 🪙-${fmt(price)}`, POTIONS[kind].color);
  }
  const br = e.target.closest('[data-brew]');
  if (br) {
    const key = br.dataset.brew, kind = key.slice(0, -1), tier = +key.slice(-1), P = POTIONS[kind];
    if (!has('brew') || !P || tier >= P.tiers.length || !(SV.potions[key] >= 3)) return;
    SV.potions[key] -= 3; SV.potions[kind + (tier + 1)] = (SV.potions[kind + (tier + 1)] || 0) + 1;
    save(); sfx.buy(); renderPotions();
    return toast(`⚗️ 調合して ${P.icon} ${P.name} ${ROMAN[tier]} ができた！`, P.color);
  }
  const b = e.target.closest('[data-use]'); if (!b) return;
  const key = b.dataset.use, kind = key.slice(0, -1), tier = +key.slice(-1), P = POTIONS[kind];
  if (!P || !(SV.potions[key] > 0)) return;
  const t = P.tiers[tier - 1], now = Date.now();
  if (P.instant) {
    const me = FW && FW.world.me;
    if (!me || !me.alive) return toast('冒険中（倒れていない時）に使えます');
    if (me.hp >= me.maxHp) return toast('HPは満タンです');
    const h = Math.min(me.maxHp - me.hp, Math.round(me.maxHp * t.v));
    me.hp += h; FW.view.float?.(me, '+' + fmt(h), 'heal');
  } else if (P.charge) {
    const same = SV.buffs.find((x) => x.kind === kind && x.tier === tier && x.until > now && x.left > 0);
    if (same) same.left += t.n; else SV.buffs.push({ kind, tier, until: now + 7 * 86400000, left: t.n });
  } else {
    const dur = t.min * 60000 * potDurMul();
    const same = SV.buffs.find((x) => x.kind === kind && x.tier === tier && x.until > now);
    if (same) same.until += dur; else SV.buffs.push({ kind, tier, until: now + dur });
  }
  SV.potions[key]--; SV.potUsed = (SV.potUsed || 0) + 1; track('potion');
  save(); sfx.potion(); updateHeader(); renderPotions();
  if (P.stat) refreshMe();
  toast(`${P.icon} ${P.name} ${ROMAN[tier - 1]} を使った！（${P.fmt(t.v)}）`, P.color);
});

// ================= 連携画面 =================
let journalGame = 'kasane', drumId = null;
async function previewTitle(title) {
  if (cutBusy || !canHave(title)) return;
  clearTimeout(autoTimer);
  await cutscene(title,false,true);
  updateRollBtn();
  if (autoOn && !rolling) { clearTimeout(autoTimer); autoTimer=setTimeout(doRoll,220); }
}
const linkBody = $('#linkBody');
function renderLink(clear = false) {
  const railTop = $('.journal-rail')?.scrollTop || 0;
  const code = !clear && $('#link-code')?.value;
  const focus = document.activeElement;
  linkBody.innerHTML = journal({user:USER, L:linkedSet(), inventory:SV.inv, scans:LINKSCAN, gameId:journalGame, starId:drumId});
  $('.journal-rail').scrollTop = railTop;
  if (code && $('#link-code')) $('#link-code').value = code;
  if (!clear && focus?.id==='link-code') document.getElementById(focus.id)?.focus({preventScroll:true});
}
function selectGame(id) {
  if (!GAME[id] || journalGame===id) return;
  journalGame=id;
  renderLink(true);
  const active = $('.journal-rail button[aria-pressed="true"]');
  const rail = $('.journal-rail');
  if (active.offsetTop < rail.scrollTop || active.offsetTop+active.offsetHeight>rail.scrollTop+rail.clientHeight) rail.scrollTop=active.offsetTop;
  if ($('.journal').getBoundingClientRect().top < 45) $('.journal').scrollIntoView({block:'start'});
}
$('#rescanBtn').addEventListener('click', () => rescan(false));
linkBody.addEventListener('change',e=>{ if(e.target.matches('.game-select')) selectGame(e.target.value); });
linkBody.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b) return;
  const data=b.dataset;
  if(data.game) return selectGame(data.game);
  if(data.star){
    drumId=data.star;renderLink();
    $(`[data-star="${drumId}"]`).focus({preventScroll:true});
    return;
  }
  if(data.detail) return openTitle(data.detail);
  if(data.preview) return previewTitle(TITLE[data.preview]);
  if(data.codeGo) return importLinkCode($('#link-code').value);
});

// ================= やり込み =================
function earn(n) { if (!SV || !n) return; SV.earned = (SV.earned || 0) + n; track('coin', n); }
function track(key, n = 1) {
  if (!SV) return;
  const d = dailyOf(SV, today());
  d.p[key] = (d.p[key] || 0) + n;
  const wk = weeklyOf(SV, weekOf());
  wk.p[key] = (wk.p[key] || 0) + n;
}
function achCtx() {
  const owned = TITLES.filter((t) => SV.inv[t.id]);
  const st = owned.map((t) => starOf(SV.inv[t.id], SMAX()));
  return {
    rolls: SV.rolls, owned: owned.length, ownedAtLeast: (tier) => owned.filter((t) => t.tier >= tier).length,
    star5: st.filter((x) => x >= 5).length, star7: st.filter((x) => x >= 7).length, star3: st.filter((x) => x >= 3).length,
    coinsEarned: SV.earned || 0, pvpW: SV.pvp.w, linked: linkedSet().size, dailyDays: SV.dailyDays || 0,
    pveCleared: AREAS.reduce((a, x) => a + Math.min(10, SV.pve[x.id] || 0), 0),
    bossCleared: AREAS.filter((x) => (SV.pve[x.id] || 0) >= 10).length,
    kills: Object.values(SV.kills || {}).reduce((a, n) => a + n, 0), potUsed: SV.potUsed || 0, towerBest: SV.tower?.best || 0, golden: SV.golden || 0, shopBuy: SV.shopBuy || 0,
    nodes: TREE.filter((n) => SV.tree[n.id]).length, areaOwn: (id) => owned.filter((t) => t.area === id).length, evOwn: (id) => owned.filter((t) => t.event === id).length,
  };
}
function claimable() {
  const c = achCtx();
  const a = ACHIEVEMENTS.filter((x) => !SV.ach[x.id] && x.v(c) >= x.goal).length;
  const d = dailyOf(SV, today()), ms = dailyMissions(d);
  const m = ms.filter((x) => !d.got[x.id] && (d.p[x.key] || 0) >= x.goal).length + (!d.bonus && ms.every((x) => d.got[x.id]) ? 1 : 0);
  const wk = weeklyOf(SV, weekOf()), ws = weeklyMissions(wk);
  const w = ws.filter((x) => !wk.got[x.id] && (wk.p[x.key] || 0) >= x.goal).length + (!wk.bonus && ws.every((x) => wk.got[x.id]) ? 1 : 0);
  return a + m + w;
}
function updateYBadge() {
  const b = $('#tabs [data-go="yari"]'); if (!b || !SV) return;
  const n = claimable();
  b.classList.toggle('has-claim', n > 0); b.dataset.n = n > 9 ? '9+' : n;
}
// ごほうびの称号：条件を満たしたら1枚もらえる（塔の階・討伐図鑑のエリア制覇）
function rewardMet(t) {
  if (t.reward.tower) return (SV.tower?.best || 0) >= t.reward.tower;
  const list = BEASTS.filter((b) => b.area === t.reward.beast);
  return list.length > 0 && list.every((b) => beastStar(SV.beast?.[b.name], b.boss) >= 4);
}
function checkRewards(quiet) {
  for (const t of TITLES) {
    if (!t.reward || SV.inv[t.id] || !rewardMet(t)) continue;
    SV.inv[t.id] = 1; SV.first[t.id] = Date.now();
    toast(`🎁 ごほうびの称号 <b class="t${t.tier}">「${esc(t.name)}」</b>を手に入れた！（${esc(t.cond)}）`, colorOf(t.tier));
    if (!quiet) sfx.win();
  }
  save(); updateTitleCount();
}
// ログインボーナス：その日はじめて開いたときに1回
function loginBonus() {
  const day = today(), L = SV.login || (SV.login = { day: null, streak: 0, total: 0 });
  if (L.day === day) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  L.streak = L.day === `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}` ? L.streak + 1 : 1;
  L.day = day; L.total = (L.total || 0) + 1;
  const n = (L.streak - 1) % 7, r = LOGIN[n], coins = Math.round(r.coins * (1 + treeSum('loginMul')));
  SV.coins += coins; earn(coins);
  if (r.pot) SV.potions[r.pot] = (SV.potions[r.pot] || 0) + 1;
  if (r.medal) SV.medals = (SV.medals || 0) + r.medal;
  save(); updateHeader(); updateYBadge();
  const pot = r.pot ? '　' + potionLabel({ kind: r.pot.slice(0, -1), tier: +r.pot.slice(-1) }) : '';
  const db = dayBonus();
  setTimeout(() => toast(`${db.icon} 今日は<b>${db.name}</b>：${db.text}`, '#9ef0ff'), 2600);
  setTimeout(() => toast(`🎁 ログインボーナス ${n + 1}日目！ 🪙+${fmt(coins)}${pot}${r.medal ? '・🎖+1' : ''}`, '#ffcb3d'), 1200);
}
const potName = (key) => potionLabel({ kind: key.slice(0, -1), tier: +key.slice(-1) });
let yariGroup = 'すべて';
function renderYari() {
  if (!SV) return;
  const c = achCtx(), d = dailyOf(SV, today()), ms = dailyMissions(d);
  const bar = (v, g) => `<span class="ybar"><i style="width:${Math.min(100, (v / g) * 100)}%"></i></span>`;
  const daily = ms.map((m) => {
    const v = Math.min(m.goal, d.p[m.key] || 0), ok = v >= m.goal, got = d.got[m.id];
    return `<li class="${got ? 'got' : ok ? 'ready' : ''}"><div><b>${esc(m.text)}</b>${bar(v, m.goal)}<small>${fmt(v)} / ${fmt(m.goal)}・🪙${fmt(m.coins)}</small></div>
      ${got ? '<span class="ydone">受取済み</span>' : `<button class="btn small ${ok ? 'primary' : ''}" data-dm="${m.id}" ${ok ? '' : 'disabled'}>受け取る</button>`}</li>`;
  }).join('');
  const allGot = ms.every((m) => d.got[m.id]);
  const wk = weeklyOf(SV, weekOf()), ws = weeklyMissions(wk), wAll = ws.every((m) => wk.got[m.id]);
  const weekly = ws.map((m) => {
    const v = Math.min(m.goal, wk.p[m.key] || 0), ok = v >= m.goal, got = wk.got[m.id];
    return `<li class="${got ? 'got' : ok ? 'ready' : ''}"><div><b>${esc(m.text)}</b>${bar(v, m.goal)}<small>${fmt(v)} / ${fmt(m.goal)}・🪙${fmt(m.coins * (1 + treeSum('loginMul')))}・🎖1</small></div>
      ${got ? '<span class="ydone">受取済み</span>' : `<button class="btn small ${ok ? 'primary' : ''}" data-wm="${m.id}" ${ok ? '' : 'disabled'}>受け取る</button>`}</li>`;
  }).join('');
  const L = SV.login || { streak: 0, total: 0 }, ln = (Math.max(1, L.streak) - 1) % 7;
  const login = LOGIN.map((r, i) => `<div class="lday ${i < ln || (i === ln && L.day === today()) ? 'got' : ''} ${i === ln ? 'now' : ''}"><small>${i + 1}日目</small><b>🪙${fmt(Math.round(r.coins * (1 + treeSum('loginMul'))))}</b>${r.pot ? `<small>${POTIONS[r.pot.slice(0, -1)].icon}${ROMAN[+r.pot.slice(-1) - 1]}</small>` : ''}${r.medal ? '<small>🎖1</small>' : ''}</div>`).join('');
  const bs = beastStars(SV), opened = new Set([...document.querySelectorAll('#yariBody details.beast[open]')].map((x) => x.dataset.a));
  const beast = AREAS.map((A) => {
    const list = BEASTS.filter((b) => b.area === A.id), st = list.reduce((x, b) => x + beastStar(SV.beast?.[b.name], b.boss), 0);
    return `<details class="beast" data-a="${A.id}" ${opened.has(A.id) ? 'open' : ''}><summary style="--zone:${A.accent}"><b>${esc(A.name)}</b><span>★${st} / ${list.length * 4}</span></summary><ul>${list.map((b) => {
      const n = SV.beast?.[b.name] || 0, k = beastStar(n, b.boss), at = b.boss ? BOSS_AT : BEAST_AT;
      return `<li class="${k ? '' : 'unknown'}"><span>${b.boss ? '👑 ' : ''}${k ? esc(b.name) : '？？？'}</span><span class="bst">${'★'.repeat(k)}${'☆'.repeat(4 - k)}</span><small>${fmt(n)}体${k < 4 ? `・次の★まで ${fmt(at[k] - n)}` : '・完全討伐'}</small></li>`;
    }).join('')}</ul></details>`;
  }).join('');
  const groups = ['すべて', ...new Set(ACHIEVEMENTS.map((a) => a.group))];
  const list = ACHIEVEMENTS.filter((a) => yariGroup === 'すべて' || a.group === yariGroup)
    .filter((a, i, arr) => SV.ach[a.id] || !arr.slice(0, i).some((b) => b.id.replace(/\d+$/, '') === a.id.replace(/\d+$/, '') && !SV.ach[b.id])) // 段階は1つずつ見せる
    .sort((a, b) => (!!SV.ach[a.id]) - (!!SV.ach[b.id]) || (b.v(c) >= b.goal) - (a.v(c) >= a.goal));
  const done = ACHIEVEMENTS.filter((a) => SV.ach[a.id]).length;
  $('#yariBody').innerHTML = `
    <div class="panel ysum">
      <div><small>勲章</small><b>🎖 ${fmt(SV.medals || 0)}</b></div>
      <div><small>勲章の Luck</small><b>+${Math.round(medalL() * 100)}%</b><small>（上限 +${MEDAL_CAP + treeSum('medalCap')}%・ツリーとは別枠）</small></div>
      <div><small>実績</small><b>${done} / ${ACHIEVEMENTS.length}</b></div>
    </div>
    <div class="panel">
      <h3 class="yh">${dayBonus().icon} 日替わりボーナス：${dayBonus().name}</h3>
      <p class="note" style="margin:0 0 8px"><b>${dayBonus().text}</b>（今日0時〜24時）</p>
      <div class="week-bonus">${DAY_BONUS.map((b, i) => `<span class="${i === new Date().getDay() ? 'now' : ''}"><b>${'日月火水木金土'[i]}</b>${b.icon}<small>${b.name}</small></span>`).join('')}</div>
    </div>
    ${(() => {
      const ev = nowEvent(); if (!ev) return '';
      const list = TITLES.filter((t) => t.event === ev.id);
      return `<div class="panel event-panel" style="--ec:${ev.color}"><h3 class="yh">${ev.icon} 期間限定イベント「${ev.name}」開催中（${eventSpan(ev)}）</h3>
        <p class="note" style="margin:0 0 8px">期間中は、どのエリアでも${ev.name}の称号が出ます。Luck +${EVENT_LUCK * 100}%。集めた数：<b>${list.filter((t) => SV.inv[t.id]).length} / ${list.length}</b></p>
        <div class="ev-list">${list.map((t) => `<span class="${SV.inv[t.id] ? 'own' : ''}"><b class="${SV.inv[t.id] ? 't' + t.tier : ''}">${SV.inv[t.id] ? esc(t.name) : '？？？'}</b><small>${odds(t.n)}</small></span>`).join('')}</div></div>`;
    })()}
    <div class="panel">
      <h3 class="yh">📅 今日のデイリーミッション</h3>
      <ul class="ylist">${daily}</ul>
      <div class="ybonus">${d.bonus ? '✅ 今日のコンプリートボーナス 受取済み' : `<span>3つ全部受け取ると 🪙${fmt(DAILY_BONUS)} と 🎖1</span><button class="btn small ${allGot ? 'primary' : ''}" data-dbonus ${allGot ? '' : 'disabled'}>ボーナス</button>`}</div>
      <p class="note">毎日0時に入れ替わります。コンプリートした日数：${fmt(SV.dailyDays || 0)}日</p>
    </div>
    <div class="panel">
      <h3 class="yh">🗓️ 今週のウィークリーミッション</h3>
      <ul class="ylist">${weekly}</ul>
      <div class="ybonus">${wk.bonus ? '✅ 今週のコンプリートボーナス 受取済み' : `<span>3つ全部受け取ると 🪙${fmt(WEEKLY_BONUS * (1 + treeSum('loginMul')))}・🎖2・${potName(WEEKLY_POTION)}</span><button class="btn small ${wAll ? 'primary' : ''}" data-wbonus ${wAll ? '' : 'disabled'}>ボーナス</button>`}</div>
      <p class="note">毎週月曜0時に入れ替わります。</p>
    </div>
    <div class="panel">
      <h3 class="yh">🎁 ログインボーナス</h3>
      <div class="login-days">${login}</div>
      <p class="note">その日はじめて開いたときにもらえます。続けて来るほど豪華になり、7日で1周します（1日あくと1日目から）。連続 ${fmt(L.streak || 0)}日・合計 ${fmt(L.total || 0)}日</p>
    </div>
    <div class="panel">
      <h3 class="yh">📖 討伐図鑑　★${fmt(bs)} / ${fmt(BEAST_MAX)}</h3>
      <p class="note">冒険で倒した敵の種類ごとに★が付きます（通常の敵は ${BEAST_AT.join('・')}体、ボスは ${BOSS_AT.join('・')}体）。★が上がるとコインがもらえ、★1つにつき冒険で敵から得るコイン +${r1(BEAST_COIN * 100 * beastMul())}%、HP・攻撃・防御 +${r1(BEAST_STAT * 100 * beastMul())}%。今：コイン +${r1(bs * BEAST_COIN * 100 * beastMul())}%・HP/攻撃/防御 +${r1(bs * BEAST_STAT * 100 * beastMul())}%</p>
      ${beast}
    </div>
    <div class="panel">
      <h3 class="yh">🏆 実績</h3>
      <p class="note">受け取るとコインと勲章🎖がもらえます。勲章1個につき Luck +1%。</p>
      <div class="filters">${groups.map((g) => `<button data-yg="${g}" aria-pressed="${g === yariGroup}">${g}</button>`).join('')}</div>
      <ul class="ylist">${list.map((a) => {
        const v = a.v(c), ok = v >= a.goal, got = SV.ach[a.id];
        return `<li class="${got ? 'got' : ok ? 'ready' : ''}"><div><b>${esc(a.name)}</b><small class="yd">${esc(a.desc)}</small>${got ? '' : bar(v, a.goal)}<small>${got ? '達成済み' : `${fmt(Math.min(v, a.goal))} / ${fmt(a.goal)}`}・🪙${fmt(a.coins)}・🎖1</small></div>
          ${got ? '<span class="ydone">✓</span>' : `<button class="btn small ${ok ? 'primary' : ''}" data-ach="${a.id}" ${ok ? '' : 'disabled'}>受け取る</button>`}</li>`;
      }).join('')}</ul>
    </div>
    <div class="panel">
      <h3 class="yh">⭐ 称号の熟練度</h3>
      <p class="note">同じ称号を引くほど★が上がります（所持 1・3・10・30・100・300 枚で ★0〜★5。ツリーの「限界突破」で 1,000・3,000 枚の ★6・★7${has('star6') ? '：解禁済み' : ''}）。メインに装備した称号の★1つにつき、バトルの HP・攻撃・防御 +${STAR_BONUS * 100}%。</p>
      <p class="note">★3以上：${fmt(c.star3)}種類　★5以上：${fmt(c.star5)}種類${has('star6') ? `　★7：${fmt(c.star7)}種類` : ''}</p>
    </div>`;
}
$('#yariBody').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !SV) return;
  if (b.dataset.yg) { yariGroup = b.dataset.yg; return renderYari(); }
  if (b.dataset.ach) {
    const a = ACH[b.dataset.ach]; if (!a || SV.ach[a.id] || a.v(achCtx()) < a.goal) return;
    SV.ach[a.id] = Date.now(); SV.medals = (SV.medals || 0) + 1; SV.coins += a.coins; earn(a.coins);
    toast(`🏆 「${esc(a.name)}」達成！ 🪙+${fmt(a.coins)}・🎖+1`, '#ffcb3d');
  } else if (b.dataset.dm) {
    const d = dailyOf(SV, today()), m = dailyMissions(d).find((x) => x.id === b.dataset.dm);
    if (!m || d.got[m.id] || (d.p[m.key] || 0) < m.goal) return;
    d.got[m.id] = true; SV.coins += m.coins; earn(m.coins);
    toast(`📅 ${esc(m.text)} 🪙+${fmt(m.coins)}`, '#7ee08a');
  } else if (b.dataset.wm) {
    const wk = weeklyOf(SV, weekOf()), m = weeklyMissions(wk).find((x) => x.id === b.dataset.wm);
    if (!m || wk.got[m.id] || (wk.p[m.key] || 0) < m.goal) return;
    const wc = m.coins * (1 + treeSum('loginMul'));
    wk.got[m.id] = true; SV.coins += wc; earn(wc); SV.medals = (SV.medals || 0) + 1;
    toast(`🗓️ ${esc(m.text)} 🪙+${fmt(wc)}・🎖+1`, '#7ee08a');
  } else if (b.hasAttribute('data-wbonus')) {
    const wk = weeklyOf(SV, weekOf());
    if (wk.bonus || !weeklyMissions(wk).every((x) => wk.got[x.id])) return;
    const wb = WEEKLY_BONUS * (1 + treeSum('loginMul'));
    wk.bonus = true; SV.medals = (SV.medals || 0) + 2; SV.coins += wb; earn(wb);
    SV.potions[WEEKLY_POTION] = (SV.potions[WEEKLY_POTION] || 0) + 1;
    toast(`🗓️ ウィークリーコンプリート！ 🪙+${fmt(wb)}・🎖+2・${potName(WEEKLY_POTION)}`, '#ffcb3d');
  } else if (b.hasAttribute('data-dbonus')) {
    const d = dailyOf(SV, today());
    if (d.bonus || !dailyMissions(d).every((x) => d.got[x.id])) return;
    d.bonus = true; SV.dailyDays = (SV.dailyDays || 0) + 1; track('dailyc'); SV.medals = (SV.medals || 0) + 1; SV.coins += DAILY_BONUS; earn(DAILY_BONUS);
    toast(`📅 デイリーコンプリート！ 🪙+${fmt(DAILY_BONUS)}・🎖+1`, '#ffcb3d');
  } else return;
  sfx.potion(); save(); updateHeader(); renderYari();
});

// ================= 設定 =================
function makeSaveCode() {
  const body = b64e(JSON.stringify({ u: USER, s: SV }));
  return `ZRNGS1-${body}-${signOf('save', body)}`;
}
function renderSettings() {
  const ownN = TITLES.filter((t) => SV.inv[t.id]).length, best = TITLE[SV.best];
  $('#settingsBody').innerHTML = `
    <div class="panel">
      <h3>アカウント</h3>
      <div class="set-row"><span><span style="color:${USER_COLOR[USER]}">●</span> <b>${esc(dispName(USER))}</b> でログイン中</span><button class="btn small" id="logout">ログアウト</button></div>
    </div>
    <div class="panel">
      <h3>記録</h3>
      <dl class="kv">
        <dt>ロール回数</dt><dd>${fmt(SV.rolls)}</dd>
        <dt>称号</dt><dd>${ownN} / ${TITLES.filter(canHave).length}種</dd>
        <dt>最高レア</dt><dd>${best ? `<b class="t${best.tier}">${esc(best.name)}</b>（${odds(best.n)}）` : '―'}</dd>
        <dt>Luck</dt><dd>${Math.round(treeLuck() * 100)}%（ツリーで最大400%）</dd>
        <dt>PvP</dt><dd>${SV.pvp.w}勝 ${SV.pvp.l}敗</dd>
        <dt>連携称号</dt><dd>${linkedSet().size}個</dd>
        <dt>開始日</dt><dd>${new Date(SV.created).toLocaleDateString('ja-JP')}</dd>
      </dl>
    </div>
    <div class="panel">
      <h3>遊び方</h3>
      <div class="set-row"><label for="sSound">効果音</label><input type="checkbox" id="sSound" ${SV.settings.sound ? 'checked' : ''}></div>
      <div class="set-row"><label for="sAutoEq">もっとレアな称号を引いたら自動で装備</label><input type="checkbox" id="sAutoEq" ${SV.settings.autoEquip ? 'checked' : ''}></div>
      <div class="set-row"><label for="sCut">レア演出を出す</label><select id="sCut">${[[1000, '1/1,000以上'], [10000, '1/10,000以上'], [100000, '1/100,000以上'], [1e12, '出さない']].map(([v, l]) => `<option value="${v}" ${SV.settings.cutMin == v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>
    <div class="panel">
      <h3>マップ・マルチプレイ</h3>
      <div class="set-row"><label for="sMulti">同じマップの人と一緒に遊ぶ（マルチプレイ）</label><input type="checkbox" id="sMulti" ${multiOn() ? 'checked' : ''}></div>
      <p class="note">ONのとき、同じマップにいる人が見え、協力して敵を倒せます。闘技場ではプレイヤー同士で戦えます。</p>
      ${LUCKY.some(([id]) => has(id)) ? `<div class="set-row"><label for="sLucky">ラッキーロール（${LUCKY.filter(([id]) => has(id)).map(([, k, ic, x]) => `${ic}${k}回ごと${x}`).join('・')}）まであと何回かを、画面の左上に常に表示</label><input type="checkbox" id="sLucky" ${SV.settings.showLucky ? 'checked' : ''}></div>` : ''}
      ${has('hide') ? `<div class="set-row"><label for="sHide">ハイドロール（ロールを画面の一番上に小さく出す）</label><input type="checkbox" id="sHide" ${SV.settings.hideRoll ? 'checked' : ''}></div>` : ''}
    </div>
    <div class="panel">
      <h3>アバター</h3>
      <p class="note">好きな画像を選ぶと、マップ上の見た目がその画像になります（背景が透明なPNGがおすすめ）。同じマップのほかのプレイヤーにも見えます。</p>
      <div class="row av-row">${AVATAR ? `<img class="av-prev" src="${AVATAR}" alt="今のアバター">` : '<span class="av-prev none">標準</span>'}
        <label class="btn small">画像を選ぶ<input type="file" id="avFile" accept="image/*" hidden></label>
        ${AVATAR ? '<button class="btn small" id="avClear">元に戻す</button>' : ''}</div>
    </div>
    <div class="panel">
      <h3>セーブデータの引っ越し</h3>
      <p class="note">別のブラウザや端末に移すときは、ここのコードをコピーして、移動先の同じユーザーで「読み込む」。</p>
      <textarea readonly id="saveOut">${esc(makeSaveCode())}</textarea>
      <div class="row" style="margin-top:6px"><button class="btn small" id="copySave">コピー</button></div>
      <textarea id="saveIn" placeholder="セーブコード（ZRNGS1-…）を貼り付け" style="margin-top:10px"></textarea>
      <div class="row" style="margin-top:6px"><button class="btn small" id="loadSave">読み込む</button><button class="btn small danger" id="resetSave" style="margin-left:auto">データを消す</button></div>
    </div>
    <p class="note" style="text-align:center">全部連携RNG v${VERSION}</p>`;
}
$('#settingsBody').addEventListener('change', (e) => {
  if (e.target.id === 'sSound') SV.settings.sound = e.target.checked;
  if (e.target.id === 'sAutoEq') SV.settings.autoEquip = e.target.checked;
  if (e.target.id === 'sCut') SV.settings.cutMin = +e.target.value;
  if (e.target.id === 'sHide') { SV.settings.hideRoll = e.target.checked; applyHide(); }
  if (e.target.id === 'sLucky') { SV.settings.showLucky = e.target.checked; renderBuffs(); }
  if (e.target.id === 'sMulti') { SV.settings.multi = e.target.checked; save(); if (FW) { const me = FW.world.me; enterMap(FW.map.id, null, { x: me.x, z: me.z, face: me.face }); } }
  if (e.target.id === 'avFile') setAvatar(e.target.files[0]);
  save();
});
$('#settingsBody').addEventListener('click', async (e) => {
  if (e.target.closest('#logout')) return logout();
  if (e.target.closest('#avClear')) { try { localStorage.removeItem(avatarKey(USER)); } catch { /* */ } AVATAR = null; refreshMe(); renderSettings(); toast('アバターを元に戻しました'); return; }
  if (e.target.closest('#copySave')) { try { await navigator.clipboard.writeText($('#saveOut').value); toast('セーブコードをコピーしました'); } catch { $('#saveOut').select(); } return; }
  if (e.target.closest('#loadSave')) {
    const m = $('#saveIn').value.trim().match(/^ZRNGS1-([A-Za-z0-9_-]+)-([0-9a-f]{8})$/);
    if (!m || signOf('save', m[1]) !== m[2]) { toast('⚠️ セーブコードが正しくありません', '#ff6b7d'); return; }
    let d; try { d = JSON.parse(b64d(m[1])); } catch { toast('⚠️ 読めませんでした', '#ff6b7d'); return; }
    if (d.u !== USER) { toast(`⚠️ これは ${esc(dispName(d.u))} のセーブです`, '#ff6b7d'); return; }
    openModal(`<h3 class="m-title">読み込みますか？</h3><p class="m-desc">今のデータは上書きされます（ロール ${fmt(d.s.rolls)}回・コイン ${fmt(d.s.coins)}）。</p><div class="m-actions"><button class="btn primary" data-yes>読み込む</button><button class="btn" data-close>やめる</button></div>`);
    $('#modalBody').onclick = (ev) => {
      if (ev.target.closest('[data-close]')) return closeModal();
      if (!ev.target.closest('[data-yes]')) return;
      const f = freshSave(); SV = Object.assign(f, d.s, { settings: Object.assign(f.settings, d.s.settings || {}) });
      save(true); closeModal(); stopAuto(); applyTheme(); updateHeader(); renderSettings(); enterMap(SV.map || HUB); toast('セーブデータを読み込みました');
    };
    return;
  }
  if (e.target.closest('#resetSave')) {
    openModal(`<h3 class="m-title">データを消しますか？</h3><p class="m-desc">${esc(dispName(USER))} の称号・コイン・ツリーがすべて消えます。元に戻せません（連携の記録は再スキャンで戻ります）。</p><div class="m-actions"><button class="btn danger" data-yes>消す</button><button class="btn" data-close>やめる</button></div>`);
    $('#modalBody').onclick = (ev) => {
      if (ev.target.closest('[data-close]')) return closeModal();
      if (!ev.target.closest('[data-yes]')) return;
      stopAuto(); SV = freshSave(); save(true); closeModal(); applyTheme(); rescan(true); updateHeader(); renderSettings(); enterMap(HUB); toast('データを消しました');
    };
  }
});

// 画像を小さくしてから保存する（通信で送るので 320px まで）
async function setAvatar(file) {
  if (!file || !/^image\//.test(file.type)) { toast('画像ファイルを選んでください'); return; }
  if (file.size > 20e6) { toast('画像が大きすぎます（20MBまで）'); return; }
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); toast('画像を読み込めませんでした'); return; }
  URL.revokeObjectURL(url);
  const k = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let data = c.toDataURL('image/webp', 0.86);
  if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/png');
  if (data.length > 450000) data = c.toDataURL('image/jpeg', 0.82);
  try { localStorage.setItem(avatarKey(USER), data); } catch { toast('⚠️ 保存できませんでした（容量が足りません）', '#ff6b7d'); return; }
  AVATAR = data; refreshMe(); renderSettings(); toast('アバターを変更しました');
}

// ================= はじめ =================
// 手元での確認用（公開サイトでは無効）
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__zrngDev = { enterMap, get FW() { return FW; }, get SV() { return SV; }, show, rescan, refreshMe, playPendingSeal, openTitle, renderTitles, doRoll, pick };
(function boot() {
  let sess = null;
  try { sess = localStorage.getItem(SESSION_KEY); } catch { /* */ }
  if (sess && (sess === 'guest' || USERS.some((u) => u.id === sess))) start(sess);
  else showLogin();
})();
