// 3Dアクションの中身（描画なし）。フィールド・闘技場共通
// 座標は地面の x,z。向き face は (sin f, cos f) の方向。
// マルチでは各キャラに「持ち主」がいる（プレイヤーは本人、敵はその部屋のホスト）。
// 持ち主以外の画面では行動を再生するだけで、ダメージは「受けた側の持ち主」が計算する。

export const ARENA_R = 18;
const D2R = Math.PI / 180;
const hyp = Math.hypot;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = (v) => Math.round(v * 100) / 100;
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const num = (v, lo, hi, def = lo) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : def);

let UID = 1;

// 戦闘中のキャラ（f は battle.js の playerFighter / enemyFighter）
export function makeUnit(f, o) {
  return {
    id: o.id ?? String(UID++), team: o.team, f, name: f.name, isMe: !!o.isMe, ctl: o.ctl, owner: o.owner || null,
    only: o.only || null, local: !!o.local, home: { x: o.x, z: o.z }, aggro: o.aggro ?? 10, engaged: 0, wander: { t: 0, x: o.x, z: o.z },
    avatar: o.avatar || null, title: f.title || '', tier: f.tier || 0,
    hp: f.maxHp, maxHp: f.maxHp, x: o.x, z: o.z, face: o.face ?? 0, r: o.r ?? 0.6,
    speed: o.speed ?? (5.2 + Math.min(3.4, f.spd * 0.045)),
    atkRate: o.atkRate ?? Math.max(0.34, 0.52 - f.spd * 0.0018),
    reach: o.reach ?? 2.4, boss: !!o.boss, minion: !!o.minion, leader: !!o.leader, kind: o.kind || 'hero', shape: o.shape || 'bal',
    cd: { atk: 0, s0: 1.2, s1: 2.5, dash: 0 }, cdMul: o.cdMul ?? 1,
    fx: { guard: { v: 0, t: 0 }, atkUp: { v: 0, t: 0 }, defDown: { v: 0, t: 0 }, counter: { v: 0, t: 0 }, stun: 0, iframe: 0 },
    dash: { t: 0, dx: 0, dz: 0 }, kx: 0, kz: 0, wind: null, combo: 0, comboT: 0, alive: true,
    moving: false, swingT: 0, castT: 0, hitT: 0, tx: o.x, tz: o.z,
    ai: { think: 0, strafe: Math.random() < 0.5 ? 1 : -1, dodge: o.dodge ?? 0.7 },
    last: { atk: -9, s0: -9, s1: -9 },
  };
}

// AIがスキルを使いたくなる距離・状況
function aiWants(u, type, d, w) {
  const hpR = u.hp / u.maxHp;
  switch (type) {
    case 'heal': return hpR < 0.55;
    case 'guard': case 'counter': return d < 4.2 && hpR < 0.92;
    case 'rage': return d < 6;
    case 'strike': return d < 3.6;
    case 'drain': case 'stun': return d < 4.3;
    case 'execute': return d < 6.2;
    default: return d < 11;
  }
}
const SKILL_RANGE = { strike: 3.4, drain: 4.2, stun: 4.6, execute: 6, multi: 9, pierce: 11, weaken: 9, burn: 9, gamble: 10, heal: 99, guard: 4, counter: 3.5, rage: 6 };

export class World {
  // o: { bounds:{w,d}, pvp:bool, net:{send}, cid }
  constructor(o = {}) {
    this.t = 0; this.units = []; this.projs = []; this.zones = []; this.beams = []; this.later = []; this.ev = [];
    this.bounds = o.bounds || { w: ARENA_R, d: ARENA_R };
    this.pvp = !!o.pvp; this.pvpMul = o.pvpMul ?? 0.1; this.foeDmg = o.foeDmg ?? PVE_TUNE.foeDmg;
    this.net = o.net || null; this.cid = o.cid || 'me';
    this.started = true; this.netAcc = 0; this.pid = 1; this.rand = o.rand || Math.random; this.kills = 0;
  }
  add(u) { if (!u.owner) u.owner = this.cid; this.units.push(u); this.emit('spawn', { id: u.id }); return u; }
  remove(id) { const u = this.unit(id); if (!u) return; this.units = this.units.filter((x) => x !== u); this.emit('gone', { id }); }
  removeOwner(cid) { for (const u of this.units.filter((x) => x.owner === cid && x.ctl === 'remote')) this.remove(u.id); }
  unit(id) { return this.units.find((u) => u.id === id); }
  get me() { return this.units.find((u) => u.isMe); }
  mine(u) { return u.ctl !== 'remote'; }
  emit(type, d = {}) { this.ev.push({ type, ...d }); if (this.ev.length > 500) this.ev.splice(0, 200); }
  canFight(a, b) {
    if (a.team === b.team) return false;
    if (a.only && a.only !== b.id) return false;
    if (b.only && b.only !== a.id) return false;
    return true;
  }
  foesOf(u) { return this.units.filter((v) => v.alive && this.canFight(u, v)); }
  heat() { return 1; }
  nearestFoe(u, maxD = Infinity) {
    let best = null, bd = maxD;
    for (const v of this.foesOf(u)) { const d = hyp(v.x - u.x, v.z - u.z) - v.r; if (d < bd) { bd = d; best = v; } }
    return best;
  }
  aimAt(u, maxD) {
    const tg = this.nearestFoe(u, maxD);
    if (tg) u.face = Math.atan2(tg.x - u.x, tg.z - u.z);
    return tg;
  }
  send(u, m) {
    if (!this.net || !this.mine(u) || u.local) return;
    this.net.send({ t: 'act', id: u.id, x: r2(u.x), z: r2(u.z), f: r2(u.face), au: u.fx.atkUp.t > 0 ? r2(u.fx.atkUp.v) : 0, ...m });
  }

  // ---------- ダメージ ----------
  hit(A, V, mult, o = {}) {
    if (!V.alive || !this.canFight(A, V)) return 0;
    if (V.ctl === 'remote') { this.emit('spark', { x: V.x, z: V.z }); return 0; } // 持ち主の画面で計算される
    if (V.fx.iframe > 0) { this.emit('miss', { id: V.id, x: V.x, z: V.z }); return 0; }
    if (o.exec && V.hp / V.maxHp <= 0.35) mult *= 2;
    if (o.gamble) mult = o.gamble[0] + this.rand() * (o.gamble[1] - o.gamble[0]);
    const atk = A.f.atk * (1 + (A.fx.atkUp.t > 0 ? A.fx.atkUp.v : 0));
    const def = V.f.def * Math.max(0.2, 1 - (V.fx.defDown.t > 0 ? V.fx.defDown.v : 0));
    let d = o.pierce ? atk * mult * 0.85 : atk * mult * (atk / (atk + def));
    const crit = !o.noCrit && this.rand() < A.f.crit;
    if (crit) d *= A.f.critMul || 1.6;
    d *= this.mul(A, V);
    V.engaged = 8;
    d = this.applyDamage(V, d * (0.9 + this.rand() * 0.2), crit, A);
    if (d <= 0) return 0;
    if (o.kb && !V.boss) { const dx = V.x - A.x, dz = V.z - A.z, l = hyp(dx, dz) || 1; V.kx += (dx / l) * o.kb; V.kz += (dz / l) * o.kb; }
    if (o.stun && (!o.stunChance || this.rand() < o.stunChance)) { V.fx.stun = Math.max(V.fx.stun, V.boss ? o.stun * 0.4 : o.stun); V.wind = null; this.emit('stun', { id: V.id }); }
    if (o.weak) { V.fx.defDown = { v: o.weak.v, t: o.weak.t }; this.emit('debuff', { id: V.id }); }
    if (o.drain) this.healUnit(A, d * o.drain);
    if (V.alive && V.fx.counter.t > 0 && !o.reflected) this.reflect(V, A, d * V.fx.counter.v);
    return d;
  }
  mul(A, V) { return A.kind === 'hero' && V.kind === 'hero' ? this.pvpMul : A.team === 1 ? this.foeDmg : 1; }
  applyDamage(V, d, crit, A) {
    if (V.fx.guard.t > 0) d *= 1 - Math.min(0.85, V.fx.guard.v);
    d = Math.max(1, Math.round(d));
    V.hp = Math.max(0, V.hp - d);
    V.hitT = 0.18;
    this.emit('dmg', { id: V.id, x: V.x, z: V.z, d, crit, me: V.isMe });
    if (V.hp <= 0) this.kill(V, A);
    return d;
  }
  reflect(V, A, amount) {
    amount = Math.max(1, Math.round(amount));
    this.emit('counter', { id: V.id });
    if (A.ctl === 'remote') { this.net && this.net.send({ t: 'refl', to: A.id, by: V.id, d: amount }); return; }
    if (A.alive) this.applyDamage(A, amount, false, V);
  }
  healUnit(u, h) {
    h = Math.round(h);
    if (h <= 0 || !u.alive) return;
    if (u.ctl === 'remote') { this.net && this.net.send({ t: 'heal', to: u.id, h }); return; }
    u.hp = Math.min(u.maxHp, u.hp + h);
    this.emit('heal', { id: u.id, x: u.x, z: u.z, h });
  }
  kill(V, A) {
    if (!V.alive) return;
    V.alive = false; V.hp = 0; V.wind = null;
    if (V.team !== 0) this.kills++;
    this.emit('die', { id: V.id, x: V.x, z: V.z, boss: V.boss, by: A?.id || null });
    if (this.mine(V) && !V.local && this.net) this.net.send({ t: 'dead', id: V.id, by: A?.id || null });
  }
  revive(u, x, z) {
    u.alive = true; u.hp = u.maxHp; u.x = u.tx = x; u.z = u.tz = z; u.kx = u.kz = 0; u.wind = null;
    for (const k of ['guard', 'atkUp', 'defDown', 'counter']) u.fx[k].t = 0;
    u.fx.stun = 0; u.fx.iframe = 1.5;
    this.emit('revive', { id: u.id });
  }

  // ---------- 当たり判定の形 ----------
  sector(A, x, z, face, range, arc, mult, o) {
    for (const V of this.foesOf(A)) {
      const dx = V.x - x, dz = V.z - z, d = hyp(dx, dz);
      if (d > range + V.r) continue;
      if (d > 0.5 && Math.abs(angDiff(Math.atan2(dx, dz), face)) > (arc / 2) * D2R + Math.asin(Math.min(1, V.r / d))) continue;
      this.hit(A, V, mult, o);
    }
  }
  aoe(A, x, z, r, mult, o) {
    for (const V of this.foesOf(A)) if (hyp(V.x - x, V.z - z) <= r + V.r) this.hit(A, V, mult, o);
  }
  line(A, x, z, face, len, w, mult, o) {
    const ux = Math.sin(face), uz = Math.cos(face);
    for (const V of this.foesOf(A)) {
      const dx = V.x - x, dz = V.z - z, along = dx * ux + dz * uz;
      if (along < -V.r || along > len + V.r) continue;
      if (Math.abs(dx * uz - dz * ux) <= w / 2 + V.r) this.hit(A, V, mult, o);
    }
  }
  shoot(A, face, o) {
    const p = { id: this.pid++, team: A.team, owner: A, x: A.x + Math.sin(face) * 0.8, z: A.z + Math.cos(face) * 0.8, vx: Math.sin(face) * o.speed, vz: Math.cos(face) * o.speed, r: o.r, life: o.life, mult: o.mult, o: o.opt || {}, kind: o.kind };
    this.projs.push(p);
  }

  // ---------- 行動 ----------
  attack(u, replay) {
    if (!replay) {
      if (u.cd.atk > 0 || u.fx.stun > 0 || u.dash.t > 0 || !u.alive) return false;
      this.aimAt(u, 6.5);
      u.combo = u.comboT > 0 ? (u.combo + 1) % 3 : 0;
    }
    const step = u.combo, fin = step === 2;
    const range = u.reach + (fin ? 0.7 : 0), arc = fin ? 160 : 110;
    u.cd.atk = u.atkRate * (fin ? 1.5 : 1); u.comboT = u.atkRate + 0.45; u.swingT = 0.18;
    this.emit('swing', { id: u.id, x: u.x, z: u.z, face: u.face, range, arc, fin });
    this.sector(u, u.x, u.z, u.face, range, arc, fin ? 1.6 : 1, { kb: fin ? 7 : 2.5 });
    if (!replay) this.send(u, { k: 'atk', st: step });
    return true;
  }
  dashU(u, mx, mz) {
    if (u.cd.dash > 0 || u.fx.stun > 0 || !u.alive) return false;
    let l = hyp(mx, mz);
    if (l < 0.1) { mx = Math.sin(u.face); mz = Math.cos(u.face); l = 1; }
    u.dash = { t: 0.2, dx: (mx / l) * 24, dz: (mz / l) * 24 };
    u.fx.iframe = 0.32; u.cd.dash = 1.1; u.wind = null;
    u.face = Math.atan2(mx, mz);
    this.emit('dash', { id: u.id });
    this.send(u, { k: 'dash' });
    return true;
  }
  skill(u, i, replay, m) {
    const sk = u.f.skills[i];
    if (!sk || !u.alive) return false;
    const key = 's' + i;
    let tx, tz;
    if (replay) { tx = m.tx; tz = m.tz; } else {
      if (u.cd[key] > 0 || u.fx.stun > 0 || u.dash.t > 0) return false;
      const tg = this.aimAt(u, 14);
      if (tg) { tx = tg.x; tz = tg.z; } else { tx = u.x + Math.sin(u.face) * 7; tz = u.z + Math.cos(u.face) * 7; }
      const d = hyp(tx - u.x, tz - u.z);
      if (d > 11) { tx = u.x + ((tx - u.x) / d) * 11; tz = u.z + ((tz - u.z) / d) * 11; }
    }
    u.cd[key] = sk.cd * u.cdMul; u.castT = 0.3;
    const p = sk.p, face = u.face, x = u.x, z = u.z;
    this.emit('cast', { id: u.id, skill: sk.type, range: 3.6 + u.r, name: sk.name, x, z, face, tx, tz });
    switch (sk.type) {
      case 'strike': this.sector(u, x, z, face, 3.6 + u.r, 150, p.mult, { kb: 8 }); break;
      case 'multi': {
        const n = p.hits, spread = 0.16;
        for (let k = 0; k < n; k++) this.shoot(u, face + (k - (n - 1) / 2) * spread, { speed: 17, r: 0.45, life: 0.75, mult: p.mult, kind: 'orb', opt: { kb: 1.5 } });
        break;
      }
      case 'pierce': this.line(u, x, z, face, 14, 1.3, p.mult, { pierce: true, kb: 3 }); break;
      case 'drain': this.aoe(u, x, z, 4.4, p.mult, { drain: p.ratio, kb: 2 }); break;
      case 'heal': if (this.mine(u)) this.healUnit(u, u.maxHp * p.pct); break;
      case 'guard': u.fx.guard = { v: p.pct, t: p.turns * 1.5 }; break;
      case 'burn':
        this.later.push({ t: 0.45, fn: () => {
          this.aoe(u, tx, tz, 2.6, p.mult, { kb: 3 });
          this.zones.push({ team: u.team, owner: u, x: tx, z: tz, r: 3, t: p.turns, dot: p.dot, tick: 0 });
          this.emit('boom', { x: tx, z: tz, r: 2.6, kind: 'fire' });
        } });
        break;
      case 'stun': this.aoe(u, x, z, 5, p.mult, { stun: 1.2, stunChance: p.chance, kb: 5 }); break;
      case 'rage': u.fx.atkUp = { v: p.up, t: p.turns * 2 }; break;
      case 'weaken': this.shoot(u, face, { speed: 15, r: 0.6, life: 0.9, mult: p.mult, kind: 'curse', opt: { weak: { v: p.down, t: p.turns * 2 } } }); break;
      case 'execute':
        if (!replay) { u.dash = { t: 0.22, dx: Math.sin(face) * 27, dz: Math.cos(face) * 27 }; u.fx.iframe = 0.25; }
        this.line(u, x, z, face, 6.5, 1.6, p.mult, { exec: true, kb: 4 });
        break;
      case 'gamble':
        this.later.push({ t: 0.6, fn: () => { this.aoe(u, tx, tz, 2.8, 1, { gamble: [p.min, p.max], noCrit: true, kb: 5 }); this.emit('boom', { x: tx, z: tz, r: 2.8, kind: 'meteor' }); } });
        break;
      case 'counter': u.fx.counter = { v: p.pct, t: p.turns * 1.5 }; break;
      // 魂のハテ：自分を軸に回る光のレーザー（前後左右）。当たった敵には0.5秒ごとにダメージ
      case 'hate':
        this.beams = this.beams.filter((b) => b.owner !== u);
        this.beams.push({ owner: u, t: p.dur, dur: p.dur, ang: face, spin: p.spin, len: p.len, w: p.w, mult: p.mult, n: p.beams, hitT: {} });
        break;
    }
    if (!replay) this.send(u, { k: 'sk', i, tx: r2(tx), tz: r2(tz) });
    return true;
  }

  // ---------- AI ----------
  heroAI(u, dt) {
    // 自分のAUTOは、マップのどこにいる敵でも倒しに行く
    const tg = this.nearestFoe(u, u.only || u.isMe ? Infinity : 24);
    if (!tg) return [0, 0];
    const dx = tg.x - u.x, dz = tg.z - u.z, d = hyp(dx, dz) || 0.01;
    for (const e of this.foesOf(u)) {
      if (!e.wind || e.wind.seen?.[u.id]) continue;
      const ed = hyp(e.x - u.x, e.z - u.z), reach = e.wind.kind === 'slam' ? e.wind.r + 1 : e.reach + 1.4;
      if (ed > reach) continue;
      (e.wind.seen ||= {})[u.id] = true;
      if (u.cd.dash <= 0 && this.rand() < u.ai.dodge) { const l = ed || 1; this.dashU(u, (u.x - e.x) / l, (u.z - e.z) / l); return [0, 0]; }
    }
    u.ai.think -= dt;
    if (u.ai.think <= 0) {
      u.ai.think = 0.15 + this.rand() * 0.15;
      for (const i of [0, 1]) {
        const sk = u.f.skills[i];
        if (sk && u.cd['s' + i] <= 0 && aiWants(u, sk.type, d - tg.r, this)) { this.skill(u, i); return [0, 0]; }
      }
    }
    if (d - tg.r < u.reach - 0.2) { this.attack(u); return [(-dz / d) * 0.25 * u.ai.strafe, (dx / d) * 0.25 * u.ai.strafe]; }
    return [dx / d, dz / d];
  }
  // 予兆のあとの一撃（持ち主でも、再生している画面でも同じ時間に出す）
  resolveWind(u, w) {
    if (w.kind === 'slam') { this.aoe(u, w.x, w.z, w.r, 1.4, { kb: 9 }); this.emit('boom', { x: w.x, z: w.z, r: w.r, kind: 'slam' }); }
    else { this.emit('swing', { id: u.id, x: u.x, z: u.z, face: w.face, range: u.reach + 0.5, arc: 120, foe: true }); this.sector(u, u.x, u.z, w.face, u.reach + 0.5, 120, 1, { kb: 4 }); }
  }
  windUp(u, w) {
    u.wind = w;
    this.emit('tele', w.kind === 'slam' ? { id: u.id, x: w.x, z: w.z, r: w.r, t: w.t } : { id: u.id, x: u.x, z: u.z, face: w.face, range: u.reach + 0.5, arc: 120, t: w.t });
    this.send(u, { k: 'tele', w: { t: r2(w.t), kind: w.kind, face: r2(w.face || 0), x: r2(w.x ?? u.x), z: r2(w.z ?? u.z), r: r2(w.r || 0) } });
  }
  enemyAI(u, dt) {
    if (u.wind) {
      u.wind.t -= dt;
      if (u.wind.t <= 0) { const w = u.wind; u.wind = null; this.resolveWind(u, w); u.cd.atk = u.atkRate * (0.8 + this.rand() * 0.5); }
      return [0, 0];
    }
    u.engaged = Math.max(0, u.engaged - dt);
    const range = u.engaged > 0 ? 26 : u.aggro;
    let tg = this.nearestFoe(u, range);
    if (tg && hyp(tg.x - u.home.x, tg.z - u.home.z) > 26) tg = null; // 縄張りの外までは追わない
    if (!tg) {
      // うろうろする
      const w = u.wander; w.t -= dt;
      if (w.t <= 0) { w.t = 2 + this.rand() * 3; const a = this.rand() * Math.PI * 2, r = this.rand() * 5; w.x = u.home.x + Math.sin(a) * r; w.z = u.home.z + Math.cos(a) * r; }
      const dx = w.x - u.x, dz = w.z - u.z, d = hyp(dx, dz);
      return d > 0.6 ? [(dx / d) * 0.35, (dz / d) * 0.35] : [0, 0];
    }
    const dx = tg.x - u.x, dz = tg.z - u.z, d = hyp(dx, dz) || 0.01;
    const sk = u.f.skills[0];
    if (sk && u.cd.s0 <= 0 && d - tg.r < (SKILL_RANGE[sk.type] || 5) && this.rand() < dt * 1.5) { this.skill(u, 0); return [0, 0]; }
    if (u.boss && u.cd.s1 <= 0 && d < 6) {
      u.cd.s1 = 6 + this.rand() * 3;
      this.windUp(u, { t: 1.0, kind: 'slam', x: u.x, z: u.z, r: 4.8 });
      return [0, 0];
    }
    if (d - tg.r < u.reach + 0.1 && u.cd.atk <= 0) {
      u.face = Math.atan2(dx, dz);
      this.windUp(u, { t: u.boss ? 0.65 : 0.5, kind: 'melee', face: u.face });
      return [0, 0];
    }
    if (d - tg.r > u.reach * 0.8) return [dx / d, dz / d];
    return [(-dz / d) * 0.3 * u.ai.strafe, (dx / d) * 0.3 * u.ai.strafe];
  }

  // ---------- 1コマ進める ----------
  step(dt, input) {
    this.t += dt;
    for (const l of this.later) { l.t -= dt; if (l.t <= 0 && !l.done) { l.done = true; l.fn(); } }
    this.later = this.later.filter((l) => !l.done);
    for (const u of this.units) this.stepUnit(u, dt, input);
    this.stepProjs(dt);
    this.stepZones(dt);
    this.stepBeams(dt);
    this.separate();
    if (this.spawner) this.spawner(this, dt);
    if (this.net) {
      this.netAcc += dt;
      if (this.netAcc >= 1 / 12) { this.netAcc = 0; this.sendState(); }
    }
  }
  stepUnit(u, dt, input) {
    if (!u.alive) return;
    const fx = u.fx;
    for (const k of ['guard', 'atkUp', 'defDown', 'counter']) if (fx[k].t > 0) fx[k].t -= dt;
    fx.stun = Math.max(0, fx.stun - dt); fx.iframe = Math.max(0, fx.iframe - dt);
    for (const k in u.cd) u.cd[k] = Math.max(0, u.cd[k] - dt);
    u.comboT -= dt; u.swingT -= dt; u.castT -= dt; u.hitT -= dt;
    if (u.ctl === 'remote') {
      const k = 1 - Math.exp(-dt * 12), ox = u.x, oz = u.z;
      u.x += (u.tx - u.x) * k; u.z += (u.tz - u.z) * k;
      u.moving = hyp(u.x - ox, u.z - oz) > dt * 0.8;
      if (u.wind) { u.wind.t -= dt; if (u.wind.t <= 0) { const w = u.wind; u.wind = null; this.resolveWind(u, w); } }
      return;
    }
    if (u.f.regen) u.hp = Math.min(u.maxHp, u.hp + (u.maxHp * u.f.regen / 4) * dt);
    u.x += u.kx * dt; u.z += u.kz * dt;
    const kd = Math.exp(-dt * 8); u.kx *= kd; u.kz *= kd;
    if (u.dash.t > 0) { u.dash.t -= dt; u.x += u.dash.dx * dt; u.z += u.dash.dz * dt; u.moving = true; this.clampArena(u); return; }
    if (fx.stun > 0) { u.moving = false; this.clampArena(u); return; }
    let mx = 0, mz = 0;
    if (u.ctl === 'input' && input) {
      mx = input.mx; mz = input.mz;
      if (input.dash) { input.dash = false; this.dashU(u, mx, mz); }
      if (input.s0) { input.s0 = false; this.skill(u, 0); }
      if (input.s1) { input.s1 = false; this.skill(u, 1); }
      if (input.atk) this.attack(u);
    } else if (u.ctl === 'ai') {
      [mx, mz] = this.heroAI(u, dt);
      u.manual = !!(u.isMe && input && Math.hypot(input.mx, input.mz) > 0.1);
      if (u.manual) { mx = input.mx; mz = input.mz; } // AUTO中でも歩ける
    } else if (u.ctl === 'enemy') [mx, mz] = this.enemyAI(u, dt);
    const l = hyp(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    const slow = u.swingT > 0 || u.castT > 0 ? 0.45 : 1;
    if (l > 0.08) {
      u.x += mx * u.speed * slow * dt; u.z += mz * u.speed * slow * dt;
      if (u.swingT <= 0 && u.castT <= 0) u.face = Math.atan2(mx, mz);
      u.moving = true;
    } else u.moving = false;
    this.clampArena(u);
  }
  clampArena(u) {
    const { w, d } = this.bounds;
    u.x = clamp(u.x, -w + u.r, w - u.r); u.z = clamp(u.z, -d + u.r, d - u.r);
  }
  separate() {
    const L = this.units.filter((u) => u.alive);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz), m = a.r + b.r;
      if (d >= m || d < 1e-4) continue;
      const push = (m - d) / 2, nx = dx / d, nz = dz / d;
      const wa = a.ctl === 'remote' ? 0 : a.boss ? 0.2 : 1, wb = b.ctl === 'remote' ? 0 : b.boss ? 0.2 : 1, s = wa + wb || 1;
      a.x -= nx * push * 2 * (wa / s); a.z -= nz * push * 2 * (wa / s);
      b.x += nx * push * 2 * (wb / s); b.z += nz * push * 2 * (wb / s);
    }
  }
  stepProjs(dt) {
    const { w, d } = this.bounds;
    for (const p of this.projs) {
      p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
      if (p.life <= 0 || Math.abs(p.x) > w + 2 || Math.abs(p.z) > d + 2) { p.dead = true; continue; }
      for (const V of this.units) {
        if (!V.alive || !this.canFight(p.owner, V)) continue;
        if (hyp(V.x - p.x, V.z - p.z) <= V.r + p.r) { this.hit(p.owner, V, p.mult, p.o); p.dead = true; this.emit('pop', { x: p.x, z: p.z, kind: p.kind }); break; }
      }
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }
  stepBeams(dt) {
    for (const b of this.beams) {
      const A = b.owner;
      b.t -= dt; b.ang += b.spin * dt;
      if (!A.alive || !this.units.includes(A)) { b.t = 0; continue; }
      for (const k in b.hitT) b.hitT[k] -= dt;
      for (const V of this.foesOf(A)) {
        if (!V.alive || b.hitT[V.id] > 0) continue;
        const dx = V.x - A.x, dz = V.z - A.z;
        for (let i = 0; i < b.n; i++) {
          const a = b.ang + (i * Math.PI * 2) / b.n, ux = Math.sin(a), uz = Math.cos(a), along = dx * ux + dz * uz;
          if (along < -V.r || along > b.len + V.r || Math.abs(dx * uz - dz * ux) > b.w / 2 + V.r) continue;
          b.hitT[V.id] = 0.5;
          this.hit(A, V, b.mult, { pierce: true, kb: 0.8 });
          break;
        }
      }
    }
    this.beams = this.beams.filter((b) => b.t > 0);
  }
  stepZones(dt) {
    for (const zn of this.zones) {
      zn.t -= dt; zn.tick -= dt;
      if (zn.tick <= 0) {
        zn.tick = 0.5;
        for (const V of this.units) {
          if (!V.alive || !this.canFight(zn.owner, V) || V.ctl === 'remote') continue;
          if (hyp(V.x - zn.x, V.z - zn.z) > zn.r + V.r) continue;
          const A = zn.owner;
          const raw = Math.min(V.maxHp * zn.dot, A.f.atk * 1.2) * 0.5 * this.mul(A, V);
          this.applyDamage(V, raw, false, A);
        }
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }

  // ---------- 通信 ----------
  sendState() {
    const list = this.units.filter((u) => this.mine(u) && !u.local).map((u) => {
      const b = (u.fx.guard.t > 0 ? 1 : 0) | (u.fx.atkUp.t > 0 ? 2 : 0) | (u.fx.counter.t > 0 ? 4 : 0) | (u.fx.stun > 0 ? 8 : 0) | (u.dash.t > 0 ? 16 : 0) | (u.fx.defDown.t > 0 ? 32 : 0) | (u.alive ? 64 : 0);
      return [u.id, r2(u.x), r2(u.z), r2(u.face), Math.round(u.hp), b];
    });
    if (list.length) this.net.send({ t: 's', u: list });
  }
  // 他の人から届いたメッセージ（from = 送り主。値はすべて範囲を確かめてから使う）
  onNet(m, from) {
    if (!m || typeof m !== 'object') return;
    const W = this.bounds.w + 2, D = this.bounds.d + 2;
    const theirs = (id) => { const u = typeof id === 'string' ? this.unit(id) : null; return u && u.ctl === 'remote' && u.owner === from ? u : null; };
    const minesOf = (id) => { const u = typeof id === 'string' ? this.unit(id) : null; return u && this.mine(u) && !u.local ? u : null; };
    if (m.t === 's' && Array.isArray(m.u)) {
      for (const row of m.u.slice(0, 40)) {
        if (!Array.isArray(row)) continue;
        const rm = theirs(row[0]); if (!rm) continue;
        rm.tx = num(row[1], -W, W, rm.tx); rm.tz = num(row[2], -D, D, rm.tz);
        if (!rm.moving) rm.face = num(row[3], -7, 7, rm.face);
        const b = row[5] | 0, alive = !!(b & 64);
        if (alive && !rm.alive) { rm.alive = true; rm.x = rm.tx; rm.z = rm.tz; this.emit('revive', { id: rm.id }); }
        const hp = Math.round(num(row[4], 0, rm.maxHp, rm.hp));
        if (rm.alive) {
          if (hp < rm.hp) { rm.hitT = 0.18; this.emit('dmg', { id: rm.id, x: rm.x, z: rm.z, d: rm.hp - hp }); }
          else if (hp > rm.hp + 1) this.emit('heal', { id: rm.id, x: rm.x, z: rm.z, h: hp - rm.hp });
        }
        rm.hp = hp;
        rm.fx.guard.t = b & 1 ? 0.3 : 0; rm.fx.counter.t = b & 4 ? 0.3 : 0; rm.fx.stun = b & 8 ? 0.3 : 0; rm.fx.defDown.t = b & 32 ? 0.3 : 0;
        if (b & 2) rm.fx.atkUp.t = Math.max(rm.fx.atkUp.t, 0.3); else rm.fx.atkUp.t = 0;
      }
    } else if (m.t === 'act') {
      const rm = theirs(m.id); if (!rm || !rm.alive) return;
      const now = this.t;
      rm.x = rm.tx = num(m.x, -W, W, rm.x); rm.z = rm.tz = num(m.z, -D, D, rm.z);
      rm.face = num(m.f, -7, 7, rm.face);
      if (m.au) rm.fx.atkUp = { v: num(m.au, 0, 3, 0), t: 0.6 };
      if (m.k === 'atk') {
        if (now - rm.last.atk < 0.2) return;
        rm.last.atk = now; rm.combo = num(m.st, 0, 2, 0) | 0;
        this.attack(rm, true);
      } else if (m.k === 'sk') {
        const i = m.i === 1 ? 1 : 0, sk = rm.f.skills[i];
        if (!sk || now - rm.last['s' + i] < sk.cd * rm.cdMul * 0.7) return;
        rm.last['s' + i] = now;
        this.skill(rm, i, true, { tx: num(m.tx, -W, W, rm.x), tz: num(m.tz, -D, D, rm.z) });
      } else if (m.k === 'dash') {
        rm.dash = { t: 0.2, dx: 0, dz: 0 }; this.emit('dash', { id: rm.id });
      } else if (m.k === 'tele' && m.w && typeof m.w === 'object') {
        const w = m.w, kind = w.kind === 'slam' ? 'slam' : 'melee';
        const wd = { t: num(w.t, 0.2, 1.5, 0.5), kind, face: num(w.face, -7, 7, 0), x: num(w.x, -W, W, rm.x), z: num(w.z, -D, D, rm.z), r: num(w.r, 0, 6, 0) };
        if (kind === 'melee') rm.face = wd.face;
        rm.wind = wd;
        this.emit('tele', kind === 'slam' ? { id: rm.id, x: wd.x, z: wd.z, r: wd.r, t: wd.t } : { id: rm.id, x: rm.x, z: rm.z, face: wd.face, range: rm.reach + 0.5, arc: 120, t: wd.t });
      }
    } else if (m.t === 'refl') {
      const me = minesOf(m.to), by = theirs(m.by);
      if (me && me.alive) this.applyDamage(me, num(m.d, 0, me.maxHp * 0.6, 0), false, by || null);
    } else if (m.t === 'heal') {
      const me = minesOf(m.to);
      if (me && me.alive) { const h = num(m.h, 0, me.maxHp * 0.5, 0); me.hp = Math.min(me.maxHp, me.hp + h); this.emit('heal', { id: me.id, x: me.x, z: me.z, h: Math.round(h) }); }
    } else if (m.t === 'dead') {
      const rm = theirs(m.id);
      if (rm && rm.alive) { rm.alive = false; rm.hp = 0; rm.wind = null; if (rm.team !== 0) this.kills++; this.emit('die', { id: rm.id, x: rm.x, z: rm.z, boss: rm.boss, by: typeof m.by === 'string' ? m.by : null }); }
    }
  }
}

// ---------- PvE の組み立て ----------
// 敵の強さはターン制と同じ値を使い、アクション用にHPと攻撃を調整する
export const PVE_TUNE = { leaderHp: 5.5, bossHp: 9, minionHp: 1.1, minionAtk: 0.5, bossAtk: 0.5, foeDmg: 1.1 };
const ENEMY_MOVE = { bal: [4.0, 1.75, 1.9, 0.6], atk: [4.3, 1.6, 2.0, 0.6], tank: [3.1, 2.1, 2.3, 0.8], spd: [5.2, 1.3, 1.8, 0.55] };

export function enemyUnit(f, shape, o) {
  const [speed, atkRate, reach, r] = ENEMY_MOVE[shape] || ENEMY_MOVE.bal;
  const g = { ...f };
  // raw: 通信で届いた敵（強さは送り主の側で計算済み）
  const hpMul = o.raw ? 1 : o.hpMul ?? (o.boss ? PVE_TUNE.bossHp : o.minion ? PVE_TUNE.minionHp : PVE_TUNE.leaderHp);
  g.maxHp = Math.round(f.maxHp * hpMul);
  if (o.minion && !o.raw) { g.atk = Math.round(f.atk * PVE_TUNE.minionAtk); g.skills = []; }
  if (o.boss && !o.raw) g.atk = Math.round(f.atk * PVE_TUNE.bossAtk);
  return makeUnit(g, {
    id: o.id, owner: o.owner, aggro: o.boss ? 14 : 9,
    team: 1, ctl: o.ctl || 'enemy', x: o.x, z: o.z, face: o.face ?? Math.PI, shape, kind: o.boss ? 'boss' : 'enemy', boss: o.boss, minion: o.minion, leader: !o.minion && !o.boss,
    speed: o.boss ? 3.5 : speed, atkRate: o.boss ? 1.45 : atkRate, reach: o.boss ? 3.0 : reach, r: o.boss ? 1.4 : o.minion ? r * 0.8 : r, cdMul: 1.5,
  });
}

