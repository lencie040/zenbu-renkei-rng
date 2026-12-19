// 全部連携RNG — 本体
import {
  USERS, RARITY, TITLES, TITLE, GAMES, GAME, AREAS, AREA, TREE, NODE, POTIONS, ROMAN,
  SKILL_TYPES, PASSIVES, SHAPES, titleStats, dupCoins, BASE_ROLL_TIME, skillParams,
} from './data.js?v=1.3.0';
import { refreshLevels } from './achievements.js';
import { journal } from './journal.js';
import { medal } from './festival.js';
import { scanAll, readLinkCode, makeLinkCode, signOf, b64e, b64d } from './links.js?v=1.3.0';
import { playerFighter, fighterPower, enemyFighter } from './battle.js?v=1.3.0';
import { PvpLink } from './net.js';
import { ACHIEVEMENTS, ACH, starOf, nextStarAt, stars, STAR_BONUS, medalLuck, MEDAL_CAP, missionsFor, dailyOf, DAILY_BONUS } from './yarikomi.js?v=1.4.0';

import { crest, scatter, initArt, icon } from './astral.js?v=1.4.0';
initArt();
const VERSION = '1.4.0';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n || 0).toLocaleString('ja-JP');
const odds = (n) => '1 / ' + fmt(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const colorOf = (tier) => (tier >= 7 ? '#fff1b8' : tier >= 6 ? '#e9e2ff' : RARITY[tier].color);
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
    recent: [], best: null, medals: 0, ach: {}, daily: null, dailyDays: 0, earned: 0, settings: { sound: true, cutMin: 1000, auto: false, autoEquip: true, autoBattle: false }, created: Date.now(),
  };
}
function loadSave(u) {
  try {
    const o = JSON.parse(localStorage.getItem(saveKey(u)));
    if (o && o.v === 1) { const f = freshSave(); return Object.assign(f, o, { settings: Object.assign(f.settings, o.settings || {}) }); }
  } catch { /* 壊れていたら新規 */ }
  return freshSave();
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
  stopAuto(); endBattle(true); clearTimeout(saveTimer); PAUSED = true;
  openModal(`<h3 class="m-title">別のタブで開かれました</h3><p class="m-desc">データが混ざらないように、このタブは一時停止しています。</p><div class="m-actions"><button class="btn primary" data-resume>このタブで続ける</button></div>`);
  $('#modalBody').onclick = (e) => { if (e.target.closest('[data-resume]')) resumeTab(); };
}
function resumeTab() {
  PAUSED = false; closeModal();
  SV = loadSave(USER); claimTab();
  applyTheme(); updateHeader(); show(currentTab);
}

// ================= 計算 =================
const has = (id) => !!(SV && SV.tree[id]);
const treeSum = (k) => TREE.filter((n) => SV.tree[n.id] && n.fx && n.fx[k]).reduce((s, n) => s + n.fx[k], 0);
const treeLuck = () => Math.min(3, 1 + treeSum('luck'));
function buffVal(kind) {
  const now = Date.now(); let v = 0;
  for (const b of SV.buffs) if (b.kind === kind && b.until > now) v = Math.max(v, POTIONS[kind].tiers[b.tier - 1].v);
  return v;
}
function luckFor(rollNo) { let l = treeLuck() + medalLuck(SV) + buffVal('luck'); if (has('lucky10') && rollNo % 10 === 0) l *= 2; return l; }
function rollTime() {
  let t = BASE_ROLL_TIME;
  for (const id of ['q3', 'q2', 'q1']) if (has(id)) { t = NODE[id].fx.rollTime; break; }
  return t / (buffVal('speed') || 1);
}
function equipped() { return [SV.equip[0], has('sub') ? SV.equip[1] : null].map((id) => TITLE[id]).filter(Boolean); }
function coinMult() {
  const eq = equipped().reduce((s, t) => s + (t.passive && t.passive.type === 'coin' ? t.passive.v / 100 : 0), 0);
  return (1 + treeSum('coin') + eq) * (buffVal('coin') || 1);
}
const areaOpen = (id) => id === 'grass' || TREE.some((n) => SV.tree[n.id] && n.fx && n.fx.area === id);
const linkedSet = () => new Set(Object.values(SV.linked).flat());
const canHave = (t) => !t.only || t.only.includes(USER);
function pool(area = SV.area) {
  const L = linkedSet();
  return TITLES.filter((t) => canHave(t) && (t.game ? L.has(t.id) : t.area ? t.area === area : true)).sort((a, b) => b.n - a.n);
}
function potionTierMax() { return has('p3') ? 3 : has('p2') ? 2 : has('p1') ? 1 : 0; }
function myFighter() {
  const ids = [SV.equip[0] || 'b01', has('sub') ? SV.equip[1] : null].filter(Boolean);
  const m = starOf(SV.inv[ids[0]]) * STAR_BONUS; // メイン称号の熟練度★
  return playerFighter(dispName(USER), ids, { hp: treeSum('hp') + m, atk: treeSum('atk') + m, def: treeSum('def') + m });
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
function openModal(html) { $('#modalBody').innerHTML = html; if (!modal.open) modal.showModal(); }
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
  stopAuto(); endBattle(true); save(true);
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
  updateHeader(); renderRoll(); show('roll');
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
  if (added.length) {
    save();
    const games = [...new Set(added.map((id) => GAME[TITLE[id].game].name))];
    toast(`✦ <b>${esc(games.join('・'))}</b><br>連携称号 ${added.length}種を抽選に追加しました`, '#83e9ff');
  } else if (!quiet) toast('新しく連携できる記録はありませんでした');
  if (currentTab === 'link' && (added.length || !quiet || JSON.stringify(previous)!==JSON.stringify(LINKSCAN))) renderLink();
  if (currentTab === 'titles' && added.length) renderTitles();
  return added;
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
document.addEventListener('visibilitychange', () => { if (!document.hidden && SV) rescan(true); });
addEventListener('focus', () => { if (SV) rescan(true); });

// ================= ヘッダー =================
function updateHeader() {
  if (!SV) return;
  $('#meName').innerHTML = `<span style="color:${USER_COLOR[USER]}">●</span> ${esc(dispName(USER))}`;
  $('#meArea').textContent = '✦ ' + AREA[SV.area].name;
  const coins = $('#hCoins');
  if (coins.textContent !== fmt(SV.coins) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    coins.parentElement.animate([{transform:'scale(1)'},{transform:'scale(1.08)',borderColor:'#ffdb7e',backgroundColor:'#ffdb7e33'},{transform:'scale(1)'}],{duration:380});
  }
  coins.textContent = fmt(SV.coins);
  const luck = luckFor(SV.rolls + 1);
  $('#hLuck').textContent = Math.round(luck * 100) + '%';
  $('.chip.luck').classList.toggle('boosted', luck > treeLuck() + medalLuck(SV) + 1e-9);
  $('.chip.luck').title = `Luck（ツリー ${Math.round(treeLuck() * 100)}%${SV.medals ? ` ＋勲章 ${Math.round(medalLuck(SV) * 100)}%` : ''}${buffVal('luck') ? ` ＋ポーション ${Math.round(buffVal('luck') * 100)}%` : ''}${has('lucky10') ? '・10回ごとに×2' : ''}）`;
  $('#hRolls').textContent = fmt(SV.rolls);
  renderBuffs(); updateYBadge();
}
function renderBuffs() {
  const now = Date.now();
  SV.buffs = SV.buffs.filter((b) => b.until > now);
  $('#hBuffs').innerHTML = SV.buffs.map((b) => {
    const P = POTIONS[b.kind], s = Math.ceil((b.until - now) / 1000);
    return `<span class="buff" style="border-color:${P.color};color:${P.color}">${P.icon} ${P.name.replace('ポーション', '')}${ROMAN[b.tier - 1]} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</span>`;
  }).join('');
}
function tickBuffs() {
  if (!SV) return;
  const before = SV.buffs.length;
  renderBuffs();
  if (SV.buffs.length !== before) { updateHeader(); toast('ポーションの効果が切れました'); if (currentTab === 'potion') renderPotions(); }
  else if (currentTab === 'potion') renderActiveBuffs();
}

// ================= タブ =================
let currentTab = 'roll';
function show(tab) {
  currentTab = tab; document.body.dataset.tab=tab;
  $$('.tab').forEach((s) => (s.hidden = s.dataset.tab !== tab));
  $$('#tabs button').forEach((b) => (b.getAttribute('data-go') === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  ({ roll: renderRoll, titles: renderTitles, tree: renderTree, battle: renderBattleTab, potion: renderPotions, yari: renderYari, link: renderLink, settings: renderSettings })[tab]?.();
  scrollTo({ top: 0 });
}
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-go]'); if (b) show(b.dataset.go); });

// ================= ロール =================
let rolling = false, autoOn = false, autoTimer = 0, cutBusy = false, cutSkip = null;
function renderRoll() {
  const main = TITLE[SV.equip[0]], sub = has('sub') ? TITLE[SV.equip[1]] : null;
  const aura = $('#aura');
  const roller=$('#roller'), last=roller.querySelector('.medal');
  if (last?.dataset.title !== (main?.accent ? main.id : undefined)) {
    last?.remove();
    if(main?.accent) {
      roller.insertAdjacentHTML('afterbegin',medal(main));
      roller.querySelector('.medal').dataset.title=main.id;
    }
  }
  if (main) {
    aura.className = 'aura t' + main.tier; aura.textContent = main.name;
    $('#auraSub').innerHTML = `${odds(main.n)}・${RARITY[main.tier].name}${sub ? `　＋サブ <b class="t${sub.tier}">${esc(sub.name)}</b>` : ''}　戦闘力 ${fmt(fighterPower(myFighter()))}`;
  } else { aura.className = 'aura'; aura.textContent = '未装備'; $('#auraSub').textContent = 'ロールして最初の称号を手に入れよう'; }
  $('#areaSwitch').innerHTML = AREAS.map((a) => {
    const open = areaOpen(a.id);
    return `<button role="radio" data-area="${a.id}" aria-checked="${a.id === SV.area}" ${open ? '' : 'disabled title="スキルツリーで解禁"'}>${open ? '' : '🔒 '}${esc(a.name)}</button>`;
  }).join('');
  renderRecent();
  updateAutoBtn();
}
function renderRecent() {
  $('#recent').innerHTML = SV.recent.map((r) => {
    const t = TITLE[r.id]; if (!t) return '';
    return `<li><span class="t${t.tier}">${esc(t.name)}</span><small>${r.nw ? '<b style="color:var(--gold)">NEW</b>・' : ''}${odds(t.n)}${r.c ? `・+${fmt(r.c)}🪙` : ''}</small></li>`;
  }).join('') || '<li><small>まだ何も引いていません</small></li>';
}
$('#areaSwitch').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-area]'); if (!b || b.disabled) return;
  SV.area = b.dataset.area; applyTheme(); save(); updateHeader(); renderRoll();
  toast(`📍 ${esc(AREA[SV.area].name)}へ移動　${esc(AREA[SV.area].desc)}`, AREA[SV.area].accent);
});
function pick(luck) {
  const P = pool();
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
  roller.classList.remove('revealed', 'pop'); roller.classList.add('spinning');
  $('#rollMeta').textContent = 'ロール中…';
  return new Promise((resolve) => {
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      name.textContent = ''; roller.style.removeProperty('--rc');
      setTimeout(resolve, dur); return;
    }
    const t0 = performance.now();
    const step = () => {
      const k = (performance.now() - t0) / dur;
      if (k >= 1) { resolve(); return; }
      const t = pick(luck);
      name.textContent = t.name; name.className = 'roll-name t' + t.tier;
      roller.style.setProperty('--rc', colorOf(t.tier));
      if (k < 0.85 && !BT) sfx.tick();
      setTimeout(step, 40 + 230 * k * k);
    };
    step();
  });
}
async function doRoll() {
  if (PAUSED) { pauseTab(); return; }
  if (rolling || cutBusy || !SV) return;
  rolling = true; updateRollBtn();
  const rollNo = SV.rolls + 1, luck = luckFor(rollNo);
  const res = pick(luck);
  await spin(rollTime() * 1000, luck);
  if (!SV) { rolling = false; return; }
  SV.rolls = rollNo;
  const isNew = !SV.inv[res.id];
  SV.inv[res.id] = (SV.inv[res.id] || 0) + 1;
  let coins = 0;
  if (!isNew) coins = Math.max(1, Math.round(dupCoins(res.n) * coinMult()));
  else { SV.first[res.id] = Date.now(); if (has('newbonus')) coins = Math.round(dupCoins(res.n) * 3 * coinMult()); }
  SV.coins += coins; earn(coins);
  track('roll'); if (res.tier >= 2) track('rare'); if (res.tier >= 3) track('epic'); if (isNew) track('new');
  const st0 = starOf(SV.inv[res.id] - 1), st1 = starOf(SV.inv[res.id]);
  if (!isNew && st1 > st0) toast(`<b class="t${res.tier}">「${esc(res.name)}」</b>の熟練度が ${stars(st1)} に上がった！`, colorOf(res.tier));
  if (!SV.best || res.n > (TITLE[SV.best]?.n || 0)) SV.best = res.id;
  let equippedNow = false;
  if (!SV.equip[0] || (SV.settings.autoEquip && res.n > (TITLE[SV.equip[0]]?.n || 0))) { SV.equip[0] = res.id; equippedNow = true; }
  SV.recent.unshift({ id: res.id, c: coins, nw: isNew });
  SV.recent.length = Math.min(SV.recent.length, 12);
  // 表示
  const roller = $('#roller'), name = $('#rollName');
  roller.classList.remove('spinning'); void roller.offsetWidth; roller.classList.add('revealed', 'pop');
  roller.style.setProperty('--rc', colorOf(res.tier));
  if (!BT && currentTab === 'roll') scatter(roller, res.tier);
  name.textContent = res.name; name.className = 'roll-name t' + res.tier;
  $('#rollMeta').innerHTML = `${isNew ? '<span class="new">NEW</span>' : ''}${odds(res.n)}・${RARITY[res.tier].name}${coins ? `　<span class="coin">+${fmt(coins)} 🪙</span>` : ''}${luck >= 2 * treeLuck() && has('lucky10') && rollNo % 10 === 0 ? '　🔟ラッキー' : ''}`;
  const cinematic = !cutBusy && res.n >= SV.settings.cutMin && !document.hidden && !BT && !modal.open;
  if (!cinematic && !BT && !cutBusy) sfx.reveal(res.tier);
  save(); updateHeader(); renderRecent();
  if (equippedNow) { renderRoll(); if (SV.recent.length > 1) toast(`<b class="t${res.tier}">「${esc(res.name)}」</b>を装備しました`, colorOf(res.tier)); }
  if (currentTab !== 'roll' && res.tier >= 2) toast(`🎲 <b class="t${res.tier}">${esc(res.name)}</b>（${odds(res.n)}）${isNew ? ' NEW!' : ''}`, colorOf(res.tier));
  if (currentTab === 'titles') renderTitles();
  if (currentTab === 'link' && isNew && res.game) renderLink();
  if (cinematic) await cutscene(res, isNew);
  rolling = false; updateRollBtn();
  if (autoOn) autoTimer = setTimeout(doRoll, 220); // 裏でも表と同じ間隔（裏だけ速くならないように）
}
function cutscene(t, isNew, preview = false) {
  return new Promise((resolve) => {
    cutBusy = true;
    const el = $('#cutscene');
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
function updateRollBtn() { const b = $('#rollBtn'); b.disabled = rolling || cutBusy; b.querySelector('span').textContent = rolling ? '…' : 'ROLL'; }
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
  if (!SV || modal.open || currentTab !== 'roll') return;
  if (e.target.closest('input,textarea,select,button')) return;
  if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); doRoll(); }
});

// ================= 称号一覧 =================
let titleFilter = 'own';
function renderTitles() {
  const L = linkedSet();
  const ownN = TITLES.filter((t) => SV.inv[t.id]).length, total = TITLES.filter(canHave).length;
  $('#titleCount').textContent = `所持 ${ownN} / ${total}種`;
  const F = [['own', '所持'], ['debut', '新登場'], ['all', 'すべて'], ['base', '基本'], ['area', 'エリア限定'], ['link', '連携']];
  $('#titleFilters').innerHTML = F.map(([k, l]) => `<button data-f="${k}" aria-pressed="${k === titleFilter}">${l}</button>`).join('');
  const list = TITLES.filter((t) => {
    if (titleFilter === 'own') return SV.inv[t.id];
    if (titleFilter === 'debut') return t.accent && canHave(t);
    if (titleFilter === 'base') return !t.area && !t.game;
    if (titleFilter === 'area') return !!t.area;
    if (titleFilter === 'link') return !!t.game;
    return true;
  }).sort((a, b) => b.n - a.n);
  $('#titleGrid').innerHTML = list.map((t) => {
    const own = SV.inv[t.id] || 0;
    const eq = SV.equip[0] === t.id ? 'メイン' : has('sub') && SV.equip[1] === t.id ? 'サブ' : '';
    let src = '';
    if (t.game) src = (!canHave(t) ? `🔒 ${t.only.join('・')}専用・` : L.has(t.id) ? '🔗 ' : '⛓ 未連携・') + esc(GAME[t.game].name);
    else if (t.area) src = '📍 ' + esc(AREA[t.area].name);
    return `<button class="tcard ${own ? '' : 'locked'} ${titleFilter==='debut'?'debut-card':''}" data-t="${t.id}" style="--tc:${t.accent || colorOf(t.tier)}">
      ${titleFilter==='debut'?medal(t):''}
      ${titleFilter==='debut'&&t.stars?`<span class="card-star">★${t.stars}</span>`:''}
      ${own && titleFilter!=='debut' ? '<span class="insignia">'+icon(t.skill.type)+'</span>' : ''}
      <span class="nm ${own ? 't' + t.tier : ''}">${esc(t.name)}</span>
      <span class="od">${odds(t.n)}・${RARITY[t.tier].name}</span>
      ${src ? `<span class="src">${src}</span>` : ''}
      ${own ? `<span class="ct">${starOf(own) ? `<i class="mstar">${'★'.repeat(starOf(own))}</i> ` : ''}×${fmt(own)}</span>` : ''}${eq ? `<span class="eq">${eq}</span>` : ''}
    </button>`;
  }).join('') || `<p class="sub">${titleFilter === 'own' ? 'まだ称号を持っていません。ロールしよう！' : '該当なし'}</p>`;
}
$('#titleFilters').addEventListener('click', (e) => { const b = e.target.closest('button[data-f]'); if (b) { titleFilter = b.dataset.f; renderTitles(); } });
$('#titleGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) openTitle(b.dataset.t); });

function skillHTML(sk, from) {
  const T = SKILL_TYPES[sk.type];
  return `<div class="skill-box"><b>「${esc(sk.name)}」 <small>${T.label}・再使用 ${sk.cd}秒${from ? '・' + esc(from) : ''}</small></b><small>${T.desc(sk.p)}</small></div>`;
}
function openTitle(id) {
  const t = TITLE[id], own = SV.inv[id] || 0, s = titleStats(t);
  const L = linkedSet();
  let where = '基本の称号（どのエリアでも出る）';
  if (t.area) where = `${AREA[t.area].name}でだけ出る`;
  if (t.game) where = `${GAME[t.game].name}と連携すると抽選に追加${t.cond ? `：${t.cond}` : ''}${L.has(t.id) ? '（連携済み）' : '（未連携）'}`;
  if (t.only) where += `　🔒 ${t.only.join('・')}専用`;
  openModal(`
    ${t.accent?medal(t):''}
    <p class="m-kicker" style="color:${colorOf(t.tier)}">${RARITY[t.tier].name}・${odds(t.n)}・${SHAPES[t.shape].name}型</p>
    <h3 class="m-title t${t.tier}">${esc(t.name)}</h3>
    ${t.desc ? `<p class="m-desc">${esc(t.desc)}</p>` : ''}
    <div class="stat-row"><div class="stat"><small>HP</small><b>${fmt(s.hp)}</b></div><div class="stat"><small>攻撃</small><b>${fmt(s.atk)}</b></div><div class="stat"><small>防御</small><b>${fmt(s.def)}</b></div><div class="stat"><small>素早さ</small><b>${fmt(s.spd)}</b></div></div>
    ${skillHTML(t.skill)}
    ${t.passive ? `<div class="skill-box"><b>パッシブ</b><small>${PASSIVES[t.passive.type](t.passive.v)}</small></div>` : ''}
    <p class="note">${esc(where)}</p>
    ${t.accent&&canHave(t)?'<button data-demo class="btn small demo-btn">▷ 演出を見る</button>':''}
    ${own ? `<div class="skill-box"><b>熟練度 <span class="mstar">${stars(starOf(own))}</span></b><small>メインに装備すると HP・攻撃・防御 +${Math.round(starOf(own) * STAR_BONUS * 100)}%（★1つにつき +${STAR_BONUS * 100}%）${nextStarAt(own) ? `。次の★まで あと${fmt(nextStarAt(own) - own)}枚` : '。最大です'}</small></div>` : ''}
    <p class="note">所持数 ${fmt(own)}${SV.first[id] ? `・初入手 ${new Date(SV.first[id]).toLocaleDateString('ja-JP')}` : ''}</p>
    <div class="m-actions">
      ${own ? `<button class="btn primary" data-eq="0" ${SV.equip[0] === id ? 'disabled' : ''}>メインに装備</button>` : ''}
      ${own && has('sub') ? `<button class="btn" data-eq="1" ${SV.equip[1] === id || SV.equip[0] === id ? 'disabled' : ''}>サブに装備</button>` : ''}
      <button class="btn" data-close>閉じる</button>
    </div>`);
  $('#modalBody').onclick = (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    if (e.target.closest('[data-demo]')) { closeModal(); previewTitle(t); return; }
    const b = e.target.closest('[data-eq]'); if (!b) return;
    const slot = +b.dataset.eq;
    if (slot === 0 && SV.equip[1] === id) SV.equip[1] = SV.equip[0];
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
    renderTree(); updateHeader(); updateAutoBtn();
    let extra = '';
    if (n.id === 'auto') extra = '　ロール画面に「オート」ボタンが出ました';
    if (n.fx && n.fx.area) extra = `　ロール画面でエリアを切り替えられます`;
    if (n.id === 'sub') extra = '　称号画面でサブに装備できます';
    toast(`🌳 <b>${esc(n.name)}</b> を解禁！${extra}`, '#ffcb3d');
  };
}

// ================= バトル（3Dアクション） =================
let battleMode = 'pve', pveArea = null, BT = null, LINK = null, pvpStatus = '';
const PVP_DMG = 0.1; // 対人戦は長めに遊べるよう与ダメージを下げる
const arenaRoot = $('#arena');
let ARENA_MOD = null;
const loadArena = () => (ARENA_MOD ||= Promise.all([import(`./action/view.js?v=${VERSION}`), import(`./action/sim.js?v=${VERSION}`)]).then(([v, s]) => ({ ...v, ...s })).catch((e) => { ARENA_MOD = null; throw e; }));
$('#tab-battle .seg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]'); if (!b) return;
  if (BT) { toast('戦闘中は切り替えられません'); return; }
  battleMode = b.dataset.mode; renderBattleTab();
});
function renderBattleTab() {
  $$('#tab-battle .seg button').forEach((b) => b.setAttribute('aria-selected', b.dataset.mode === battleMode));
  if (battleMode === 'pve') renderPve(); else renderPvp();
}
function needTitle() {
  if (SV.equip[0]) return false;
  $('#battleBody').innerHTML = '<div class="panel"><h3>称号がありません</h3><p class="note">戦うには称号が必要です。まずはロールしよう！</p></div>';
  return true;
}
function stageInfo(areaId, stage) {
  const A = AREA[areaId], boss = stage === 10;
  const m = boss ? A.boss : A.m0 + ((A.m1 - A.m0) * (stage - 1)) / 8;
  const [name, shape, sk] = boss ? A.bossE : A.enemies[stage - 1];
  return { m, boss, name, shape, sk, reward: Math.round(8 * Math.pow(m, 1.6) * (boss ? 2 : 1)) };
}
const HOWTO = `<div class="howto">
  <span><b>移動</b> WASD・矢印／画面の左側をドラッグ</span><span><b>攻撃</b> J・左クリック／⚔ボタン（3段目は強攻撃）</span>
  <span><b>スキル</b> K・L／✦ボタン（装備中の称号の技）</span><span><b>ダッシュ</b> Space・Shift（一瞬無敵）</span>
  <span><b>赤い予兆</b>が出たらダッシュでよけよう</span><span><b>AUTO</b> で自動戦闘にもできます</span></div>`;
function renderPve() {
  if (needTitle()) return;
  if (!pveArea || !areaOpen(pveArea)) pveArea = SV.area;
  const me = myFighter(), cleared = SV.pve[pveArea] || 0;
  $('#battleBody').innerHTML = `
    <div class="panel combat-card">
      <div class="row" style="justify-content:space-between"><h3>あなたの戦力</h3><span class="power">戦闘力 <b>${fmt(fighterPower(me))}</b></span></div>
      <p class="note"><b class="t${me.tier}">${esc(me.title)}</b>${me.sub ? ` ＋ ${esc(me.sub)}` : ''}　HP ${fmt(me.maxHp)}・攻撃 ${fmt(me.atk)}・防御 ${fmt(me.def)}・素早さ ${fmt(me.spd)}</p>
      <p class="note">スキル：${me.skills.map((s) => `<b>${esc(s.name)}</b>（${SKILL_TYPES[s.type].label}・${s.cd}秒）`).join('　')}</p>
      <p class="note">${potionTierMax() ? `勝つと確率でポーション（I〜${ROMAN[potionTierMax() - 1]}）が手に入ります` : 'スキルツリーで「ポーション I 解禁」を取ると、勝利時にポーションが手に入ります'}</p>
      <details class="controls-help" ${matchMedia('(min-width: 701px)').matches ? 'open' : ''}><summary>操作方法</summary>${HOWTO}</details>
    </div>
    <div class="area-switch" id="pveAreas" style="margin-bottom:12px">${AREAS.map((a) => `<button role="radio" data-area="${a.id}" aria-checked="${a.id === pveArea}" ${areaOpen(a.id) ? '' : 'disabled'}>${areaOpen(a.id) ? '' : '🔒 '}${esc(a.name)}</button>`).join('')}</div>
    <div class="panel stage-panel" style="--zone:${AREA[pveArea].accent}">
      <h3>${esc(AREA[pveArea].name)}　<small class="note">クリア ${cleared}/10</small></h3>
      <div class="stage-progress" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,cleared*10))}%"></i></div>
      <div class="stage-grid" id="stages">${Array.from({ length: 10 }, (_, i) => {
        const s = i + 1, info = stageInfo(pveArea, s), open = s <= cleared + 1;
        const foe = enemyFighter(info.name, info.shape, info.sk, info.m, info.boss);
        return `<button class="stage ${s <= cleared ? 'cleared' : open ? 'next' : ''} ${info.boss ? 'boss' : ''}" data-s="${s}" ${open ? '' : 'disabled'} title="${esc(info.name)}／戦闘力 ${fmt(fighterPower(foe))}"><span>${info.boss?'BOSS':String(s).padStart(2,'0')}</span><small>${esc(info.name)}</small><small>⚔${fmt(fighterPower(foe))}</small></button>`;
      }).join('')}</div>
    </div>`;
}
$('#battleBody').addEventListener('click', (e) => {
  const a = e.target.closest('#pveAreas button[data-area]');
  if (a && !a.disabled) { pveArea = a.dataset.area; renderPve(); return; }
  const s = e.target.closest('#stages button[data-s]');
  if (s && !s.disabled) startPve(pveArea, +s.dataset.s);
});
async function withArena() {
  try { return await loadArena(); } catch (err) { toast('⚠️ 3D画面を読み込めませんでした。通信を確かめてもう一度どうぞ', '#ff6b7d'); BT = null; return null; }
}
async function startPve(areaId, stage) {
  if (BT) return;
  BT = { mode: 'pve', areaId, stage, loading: true };
  const M = await withArena(); if (!M) return;
  const info = stageInfo(areaId, stage), A = AREA[areaId];
  const main = enemyFighter(info.name, info.shape, info.sk, info.m, info.boss);
  const mi = A.enemies[Math.max(0, Math.min(8, stage - 2))];
  const minion = enemyFighter(mi[0], mi[1], mi[2], info.m * 0.6, false);
  const w = new M.World({ mode: 'pve' });
  M.setupPve(w, { stage, main, mainShape: info.shape, minion, minionShapes: [mi[1]], me: myFighter() });
  Object.assign(BT, { info, loading: false, oppPower: fighterPower(main) });
  openArenaFor(M, w, A);
}
function openArenaFor(M, w, area) {
  const me = myFighter();
  cutSkip?.(); BT.world = w;
  BT.arena = M.openArena(arenaRoot, {
    world: w, mode: BT.mode, area: area || AREA[SV.area],
    me: { name: dispName(USER), title: me.title, tier: me.tier, sub: me.sub },
    colorOf, auto: BT.mode !== 'pvp' && !!SV.settings.autoBattle,
    onAuto: (v) => { SV.settings.autoBattle = v; save(); },
    onExit: () => endBattle(), onEnd: (res) => showResult(res), sfx,
  });
}
function closeArena() { if (BT && BT.arena) BT.arena.destroy(); BT = null; }
function endBattle() {
  if (!BT) return;
  if (BT.mode === 'pvp') { LINK?.send({ type: 'leave' }); closeLink(); }
  closeArena();
  renderBattleTab();
}
arenaRoot.addEventListener('click', (e) => {
  if (!BT) return;
  const go = (sel) => e.target.closest(sel);
  if (go('#again')) { const { areaId, stage } = BT; closeArena(); startPve(areaId, stage); return; }
  if (go('#nextStage')) { const { areaId, stage } = BT; closeArena(); startPve(areaId, Math.min(10, stage + 1)); return; }
  if (go('#backMenu')) { const wasPvp = BT.mode === 'pvp'; if (wasPvp) { LINK?.send({ type: 'leave' }); closeLink(); } closeArena(); renderBattleTab(); return; }
  if (go('#rematch')) { requestRematch(); return; }
  if (go('#ghostAgain')) { const code = BT.ghostCode; closeArena(); startGhost(code); }
});

function dropPotion(chance, bonusTier = 0) {
  const max = potionTierMax();
  if (!max || Math.random() > chance) return null;
  const r = Math.random();
  let tier = 1;
  if (max >= 3 && r < 0.08 + 0.03 * bonusTier) tier = 3;
  else if (max >= 2 && r < 0.32 + 0.04 * bonusTier) tier = 2;
  const kinds = Object.keys(POTIONS), kind = kinds[Math.floor(Math.random() * kinds.length)];
  const key = kind + tier;
  SV.potions[key] = (SV.potions[key] || 0) + 1;
  return { kind, tier };
}
const potionLabel = (p) => `${POTIONS[p.kind].icon} ${POTIONS[p.kind].name} ${ROMAN[p.tier - 1]}`;
function showResult(res) {
  if (!BT || !BT.arena) return;
  const win = !!res.win;
  let coins = 0, pot = null, note = '';
  if (BT.mode === 'pve') {
    const areaIdx = AREAS.findIndex((a) => a.id === BT.areaId);
    if (win) {
      const first = (SV.pve[BT.areaId] || 0) < BT.stage;
      coins = BT.info.reward * (first ? 3 : 1);
      if (first) { SV.pve[BT.areaId] = BT.stage; note = '初クリアボーナス ×3！'; }
      pot = dropPotion(BT.info.boss ? 0.55 : 0.22, areaIdx);
    }
  } else if (BT.mode === 'pvp') {
    if (win) { coins = Math.max(20, Math.round(BT.oppPower / 5)); pot = dropPotion(0.6, 2); SV.pvp.w++; } else { coins = 5; SV.pvp.l++; }
  } else if (BT.mode === 'ghost') {
    if (win) {
      if (SV.ghost[BT.ghostKey] !== today()) { SV.ghost[BT.ghostKey] = today(); coins = Math.max(10, Math.round(BT.oppPower / 10)); pot = dropPotion(0.3, 1); }
      else note = 'このゴーストからの報酬は今日はもう受け取りました';
    }
  }
  SV.coins += coins; earn(coins);
  if (BT.mode === 'pve' && win) { track('pve'); if (BT.info.boss) track('boss'); }
  if (BT.mode !== 'pve') track('ghost');
  save(); updateHeader();
  win ? sfx.win() : sfx.lose();
  const why = { time: '時間切れ：残りHPの割合で判定', boss: 'ボスを倒した！', clear: '敵を全滅させた！', kill: '相手を倒した！', dead: 'やられてしまった…' }[res.why] || '';
  const btns = BT.mode === 'pve'
    ? `${win && BT.stage < 10 ? '<button class="btn primary" id="nextStage">次のステージへ</button>' : ''}<button class="btn" id="again">もう一度</button><button class="btn" id="backMenu">ステージ選択へ</button>`
    : BT.mode === 'ghost' ? '<button class="btn primary" id="ghostAgain">もう一度</button><button class="btn" id="backMenu">戻る</button>'
    : `${LINK && LINK.role === 'host' ? '<button class="btn primary" id="rematch">再戦する</button>' : LINK ? '<button class="btn" id="rematch">再戦をたのむ</button>' : ''}<button class="btn" id="backMenu">退出</button>`;
  BT.arena.showResult(`<div class="big ${win ? 'win' : 'lose'}">${win ? 'WIN!' : 'LOSE…'}</div>
    <p class="note">${esc(why)}${BT.mode === 'pve' ? `・撃破 ${BT.world.kills}体` : ''}・${Math.round(BT.world.t)}秒</p>
    <p>${coins ? `🪙 +${fmt(coins)}` : ''}${pot ? `　${potionLabel(pot)} を手に入れた！` : ''}</p>${note ? `<p class="note">${esc(note)}</p>` : ''}
    <div class="row">${btns}</div>`);
}

// --- PvP（リアルタイム3D） ---
function renderPvp() {
  if (needTitle()) return;
  const me = myFighter();
  const myCode = makeBattleCode();
  const connecting = LINK && !BT;
  $('#battleBody').innerHTML = `
    <div class="panel">
      <div class="row" style="justify-content:space-between"><h3>リアルタイム対戦</h3><span class="power">戦績 ${SV.pvp.w}勝 ${SV.pvp.l}敗</span></div>
      <p class="note">片方が部屋を作り、もう片方が4文字の部屋コードを入れると、同じアリーナで3Dアクション対戦ができます。2分30秒で決着しなければ残りHPの割合で判定。1分を過ぎるとダメージがどんどん上がります。</p>
      ${connecting ? `<div id="pvpWait">${LINK.code && LINK.role === 'host' ? `<p class="note" style="text-align:center;margin:8px 0 0">部屋コード</p><div class="room-code">${esc(LINK.code)}</div>` : ''}<p class="wait-note" id="pvpStatus">${esc(pvpStatus)}</p><div class="row" style="justify-content:center"><button class="btn small danger" id="pvpCancel">やめる</button></div></div>` : `
      <div class="row" style="margin-top:8px"><button class="btn primary" id="pvpHost">部屋を作る</button></div>
      <div class="row" style="margin-top:8px"><input type="text" id="pvpCode" maxlength="4" placeholder="部屋コード" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.2em"><button class="btn" id="pvpJoin">部屋に入る</button></div>
      ${pvpStatus ? `<p class="wait-note">${esc(pvpStatus)}</p>` : ''}`}
      ${HOWTO}
    </div>
    <div class="panel">
      <h3>ゴースト対戦</h3>
      <p class="note">自分のバトルコードを友だちに送ると、相手はあなたの分身（AI）と3Dで戦えます。同時にオンラインじゃなくても遊べます。勝つと1つのコードにつき1日1回報酬あり。</p>
      <p class="note" style="margin-top:8px">あなたのバトルコード（${esc(me.title)}・戦闘力 ${fmt(fighterPower(me))}）</p>
      <div class="row"><input type="text" readonly value="${esc(myCode)}" class="codebox" id="myBCode"><button class="btn small" id="copyBCode">コピー</button></div>
      <div class="row" style="margin-top:10px"><input type="text" id="ghostIn" placeholder="友だちのバトルコードを貼り付け"><button class="btn" id="ghostGo">対戦</button></div>
    </div>`;
}
$('#battleBody').addEventListener('click', async (e) => {
  if (BT) return;
  if (e.target.closest('#pvpHost')) { openLink('host'); return; }
  if (e.target.closest('#pvpJoin')) {
    const code = $('#pvpCode').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) { toast('部屋コードは4文字です'); return; }
    openLink('guest', code); return;
  }
  if (e.target.closest('#pvpCancel')) { closeLink(); pvpStatus = ''; renderPvp(); return; }
  if (e.target.closest('#copyBCode')) { try { await navigator.clipboard.writeText($('#myBCode').value); toast('バトルコードをコピーしました'); } catch { $('#myBCode').select(); } return; }
  if (e.target.closest('#ghostGo')) startGhost($('#ghostIn').value.trim());
});
function setPvpStatus(text) { pvpStatus = text; if (battleMode === 'pvp' && !BT && currentTab === 'battle') renderPvp(); }
function closeLink() { if (LINK) { LINK.close(); LINK = null; } }
function openLink(role, code) {
  closeLink();
  pvpStatus = '';
  LINK = new PvpLink({
    onStatus: (t) => setPvpStatus(t),
    onOpen: () => LINK.send({ type: 'hello', v: 2, f: myFighter() }),
    onMessage: onPvpMessage,
    onClose: () => {
      const inFight = BT && BT.mode === 'pvp' && BT.world && !BT.world.over;
      closeLink();
      if (inFight) { closeArena(); toast('相手との接続が切れました', '#ff6b7d'); }
      pvpStatus = inFight ? '相手との接続が切れました' : '';
      if (!BT && currentTab === 'battle' && battleMode === 'pvp') renderBattleTab();
    },
  });
  try { role === 'host' ? LINK.host() : LINK.join(code); } catch (err) { toast('⚠️ ' + esc(err.message), '#ff6b7d'); LINK = null; }
  renderPvp();
}
// 相手から届いた戦闘データは、知っている形に作り直してから使う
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
    crit: num(f.crit, 0, 0.6), regen: num(f.regen, 0, 0.2), skills,
  };
}
function onPvpMessage(d) {
  if (!d || typeof d !== 'object' || !LINK) return;
  if (d.type === 'hello') {
    if (d.v !== 2) { setPvpStatus('相手のページが古いままです。お互いにページを再読み込みしてください'); return; }
    const opp = cleanFighter(d.f);
    if (!opp) return;
    LINK.opp = opp;
    if (LINK.role === 'host') startPvpBattle();
  } else if (d.type === 'start' && LINK.role === 'guest' && LINK.opp) {
    startPvpArena('guest');
  } else if (d.type === 'g') {
    if (BT && BT.mode === 'pvp' && BT.world) BT.world.onNet(d.m);
  } else if (d.type === 'rematch' && LINK.role === 'host') {
    startPvpBattle();
  } else if (d.type === 'leave') {
    toast('相手が退出しました');
  }
}
function startPvpBattle() {
  if (!LINK || !LINK.opp) return;
  LINK.send({ type: 'start' });
  startPvpArena('host');
}
async function startPvpArena(role) {
  const M = await withArena(); if (!M || !LINK) return;
  if (BT) closeArena();
  const host = role === 'host';
  const w = new M.World({ mode: 'pvp', isHost: host, net: { send: (m) => LINK && LINK.send({ type: 'g', m }) }, heatStart: 60, timeLimit: 150, dmgMul: [PVP_DMG, PVP_DMG] });
  w.add(M.makeUnit(myFighter(), { team: 0, isMe: true, ctl: 'input', x: host ? -7 : 7, z: 0, face: host ? Math.PI / 2 : -Math.PI / 2 }));
  w.add(M.makeUnit(LINK.opp, { team: 1, ctl: 'remote', x: host ? 7 : -7, z: 0, face: host ? -Math.PI / 2 : Math.PI / 2 }));
  BT = { mode: 'pvp', oppPower: fighterPower(LINK.opp) };
  battleMode = 'pvp';
  if (currentTab !== 'battle') show('battle');
  toast('⚔️ PvPが始まりました！');
  openArenaFor(M, w);
}
function requestRematch() {
  if (!LINK) return;
  if (LINK.role === 'host') startPvpBattle(); else { LINK.send({ type: 'rematch' }); toast('再戦をたのみました'); }
}

// --- ゴースト ---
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
async function startGhost(code) {
  if (BT) return;
  let g;
  try { g = readBattleCode(code); } catch (e) { toast('⚠️ ' + esc(e.message), '#ff6b7d'); return; }
  BT = { mode: 'ghost', ghostKey: g.key, ghostCode: code, oppPower: fighterPower(g.f), loading: true };
  const M = await withArena(); if (!M) return;
  const w = new M.World({ mode: 'ghost', heatStart: 60, timeLimit: 150, dmgMul: [PVP_DMG, PVP_DMG] });
  w.add(M.makeUnit(myFighter(), { team: 0, isMe: true, ctl: 'input', x: 0, z: 7, face: Math.PI }));
  w.add(M.makeUnit(g.f, { team: 1, ctl: 'ai', x: 0, z: -7, face: 0, dodge: 0.55 }));
  BT.loading = false;
  openArenaFor(M, w);
}

// ================= ポーション =================
function renderPotions() {
  const max = potionTierMax();
  $('#potionSub').textContent = max ? `PvE・PvPで勝つと確率でポーション I〜${ROMAN[max - 1]} が手に入ります` : 'スキルツリーの「ポーション I 解禁」で、勝利時にポーションが手に入るようになります';
  const cards = Object.entries(POTIONS).flatMap(([kind, P]) => P.tiers.map((t, i) => {
    const key = kind + (i + 1), n = SV.potions[key] || 0;
    return `<div class="pot" style="${n ? '' : 'opacity:.45'}"><div class="pic" style="border-color:${P.color};color:${P.color}">${P.icon}</div>
      <div class="pinfo"><b>${P.name} ${ROMAN[i]}</b><small>${P.fmt(t.v)}・${t.min}分　所持 ${n}</small></div>
      <button class="btn small" data-use="${key}" ${n ? '' : 'disabled'}>使う</button></div>`;
  })).join('');
  $('#potionBody').innerHTML = `<div class="panel"><h3>効果中</h3><div id="activeBuffs"></div></div><div class="pot-grid">${cards}</div>
    <p class="note" style="margin-top:12px">同じ種類のポーションは一番強い効果だけが効きます。同じものを重ねて使うと効果時間が延びます。</p>`;
  renderActiveBuffs();
}
function renderActiveBuffs() {
  const box = $('#activeBuffs'); if (!box) return;
  const now = Date.now();
  box.innerHTML = SV.buffs.filter((b) => b.until > now).map((b) => {
    const P = POTIONS[b.kind], s = Math.ceil((b.until - now) / 1000);
    return `<p style="margin:2px 0;color:${P.color}">${P.icon} ${P.name} ${ROMAN[b.tier - 1]}（${P.fmt(P.tiers[b.tier - 1].v)}）残り ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</p>`;
  }).join('') || '<p class="note" style="margin:0">なし</p>';
}
$('#potionBody').addEventListener('click', (e) => {
  const b = e.target.closest('[data-use]'); if (!b) return;
  const key = b.dataset.use, kind = key.slice(0, -1), tier = +key.slice(-1);
  if (!(SV.potions[key] > 0)) return;
  SV.potions[key]--; track('potion');
  const P = POTIONS[kind], dur = P.tiers[tier - 1].min * 60000, now = Date.now();
  const same = SV.buffs.find((x) => x.kind === kind && x.tier === tier && x.until > now);
  if (same) same.until += dur; else SV.buffs.push({ kind, tier, until: now + dur });
  save(); sfx.potion(); updateHeader(); renderPotions();
  toast(`${P.icon} ${P.name} ${ROMAN[tier - 1]} を使った！（${P.fmt(P.tiers[tier - 1].v)}）`, P.color);
});

// ================= 連携画面 =================
let journalGame = 'kasane', drumId = null;
async function previewTitle(title) {
  if (cutBusy || BT || !canHave(title)) return;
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
}
function achCtx() {
  const owned = TITLES.filter((t) => SV.inv[t.id]);
  const st = owned.map((t) => starOf(SV.inv[t.id]));
  return {
    rolls: SV.rolls, owned: owned.length, ownedAtLeast: (tier) => owned.filter((t) => t.tier >= tier).length,
    star5: st.filter((x) => x >= 5).length, star3: st.filter((x) => x >= 3).length,
    coinsEarned: SV.earned || 0, pvpW: SV.pvp.w, linked: linkedSet().size, dailyDays: SV.dailyDays || 0,
    pveCleared: AREAS.reduce((a, x) => a + Math.min(10, SV.pve[x.id] || 0), 0),
    bossCleared: AREAS.filter((x) => (SV.pve[x.id] || 0) >= 10).length,
  };
}
function claimable() {
  const c = achCtx();
  const a = ACHIEVEMENTS.filter((x) => !SV.ach[x.id] && x.v(c) >= x.goal).length;
  const d = dailyOf(SV, today()), ms = missionsFor(d.day);
  const m = ms.filter((x) => !d.got[x.id] && (d.p[x.key] || 0) >= x.goal).length + (!d.bonus && ms.every((x) => d.got[x.id]) ? 1 : 0);
  return a + m;
}
function updateYBadge() {
  const b = $('#tabs [data-go="yari"]'); if (!b || !SV) return;
  const n = claimable();
  b.classList.toggle('has-claim', n > 0); b.dataset.n = n > 9 ? '9+' : n;
}
let yariGroup = 'すべて';
function renderYari() {
  if (!SV) return;
  const c = achCtx(), d = dailyOf(SV, today()), ms = missionsFor(d.day);
  const bar = (v, g) => `<span class="ybar"><i style="width:${Math.min(100, (v / g) * 100)}%"></i></span>`;
  const daily = ms.map((m) => {
    const v = Math.min(m.goal, d.p[m.key] || 0), ok = v >= m.goal, got = d.got[m.id];
    return `<li class="${got ? 'got' : ok ? 'ready' : ''}"><div><b>${esc(m.text)}</b>${bar(v, m.goal)}<small>${fmt(v)} / ${fmt(m.goal)}・🪙${fmt(m.coins)}</small></div>
      ${got ? '<span class="ydone">受取済み</span>' : `<button class="btn small ${ok ? 'primary' : ''}" data-dm="${m.id}" ${ok ? '' : 'disabled'}>受け取る</button>`}</li>`;
  }).join('');
  const allGot = ms.every((m) => d.got[m.id]);
  const groups = ['すべて', ...new Set(ACHIEVEMENTS.map((a) => a.group))];
  const list = ACHIEVEMENTS.filter((a) => yariGroup === 'すべて' || a.group === yariGroup)
    .filter((a, i, arr) => SV.ach[a.id] || !arr.slice(0, i).some((b) => b.id.replace(/\d+$/, '') === a.id.replace(/\d+$/, '') && !SV.ach[b.id])) // 段階は1つずつ見せる
    .sort((a, b) => (!!SV.ach[a.id]) - (!!SV.ach[b.id]) || (b.v(c) >= b.goal) - (a.v(c) >= a.goal));
  const done = ACHIEVEMENTS.filter((a) => SV.ach[a.id]).length;
  $('#yariBody').innerHTML = `
    <div class="panel ysum">
      <div><small>勲章</small><b>🎖 ${fmt(SV.medals || 0)}</b></div>
      <div><small>勲章の Luck</small><b>+${Math.round(medalLuck(SV) * 100)}%</b><small>（上限 +${MEDAL_CAP}%・ツリーとは別枠）</small></div>
      <div><small>実績</small><b>${done} / ${ACHIEVEMENTS.length}</b></div>
    </div>
    <div class="panel">
      <h3 class="yh">📅 今日のデイリーミッション</h3>
      <ul class="ylist">${daily}</ul>
      <div class="ybonus">${d.bonus ? '✅ 今日のコンプリートボーナス 受取済み' : `<span>3つ全部受け取ると 🪙${fmt(DAILY_BONUS)} と 🎖1</span><button class="btn small ${allGot ? 'primary' : ''}" data-dbonus ${allGot ? '' : 'disabled'}>ボーナス</button>`}</div>
      <p class="note">毎日0時に入れ替わります。コンプリートした日数：${fmt(SV.dailyDays || 0)}日</p>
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
      <p class="note">同じ称号を引くほど★が上がります（所持 1・3・10・30・100・300 枚で ★0〜★5）。メインに装備した称号の★1つにつき、バトルの HP・攻撃・防御 +${STAR_BONUS * 100}%。</p>
      <p class="note">★3以上：${fmt(c.star3)}種類　★5：${fmt(c.star5)}種類</p>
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
    const d = dailyOf(SV, today()), m = missionsFor(d.day).find((x) => x.id === b.dataset.dm);
    if (!m || d.got[m.id] || (d.p[m.key] || 0) < m.goal) return;
    d.got[m.id] = true; SV.coins += m.coins; earn(m.coins);
    toast(`📅 ${esc(m.text)} 🪙+${fmt(m.coins)}`, '#7ee08a');
  } else if (b.hasAttribute('data-dbonus')) {
    const d = dailyOf(SV, today());
    if (d.bonus || !missionsFor(d.day).every((x) => d.got[x.id])) return;
    d.bonus = true; SV.dailyDays = (SV.dailyDays || 0) + 1; SV.medals = (SV.medals || 0) + 1; SV.coins += DAILY_BONUS; earn(DAILY_BONUS);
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
        <dt>Luck</dt><dd>${Math.round(treeLuck() * 100)}%（ツリー上限300%）</dd>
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
  save();
});
$('#settingsBody').addEventListener('click', async (e) => {
  if (e.target.closest('#logout')) return logout();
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
      save(true); closeModal(); stopAuto(); applyTheme(); updateHeader(); renderSettings(); toast('セーブデータを読み込みました');
    };
    return;
  }
  if (e.target.closest('#resetSave')) {
    openModal(`<h3 class="m-title">データを消しますか？</h3><p class="m-desc">${esc(dispName(USER))} の称号・コイン・ツリーがすべて消えます。元に戻せません（連携の記録は再スキャンで戻ります）。</p><div class="m-actions"><button class="btn danger" data-yes>消す</button><button class="btn" data-close>やめる</button></div>`);
    $('#modalBody').onclick = (ev) => {
      if (ev.target.closest('[data-close]')) return closeModal();
      if (!ev.target.closest('[data-yes]')) return;
      stopAuto(); SV = freshSave(); save(true); closeModal(); applyTheme(); rescan(true); updateHeader(); renderSettings(); toast('データを消しました');
    };
  }
});

// ================= はじめ =================
(function boot() {
  let sess = null;
  try { sess = localStorage.getItem(SESSION_KEY); } catch { /* */ }
  if (sess && (sess === 'guest' || USERS.some((u) => u.id === sess))) start(sess);
  else showLogin();
})();
