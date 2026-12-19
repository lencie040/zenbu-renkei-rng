// 3Dアクションバトルの中身（描画なし）。PvE・ゴースト・PvP共通
// 座標は地面の x,z。向き face は (sin f, cos f) の方向。
// PvP では各プレイヤーが自分のHPの持ち主：相手の攻撃は「受けた側」で当たり判定とダメージを計算する。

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
    id: o.id ?? UID++, team: o.team, f, name: f.name, isMe: !!o.isMe, ctl: o.ctl,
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
  constructor(o = {}) {
    this.t = 0; this.units = []; this.projs = []; this.zones = []; this.later = []; this.ev = [];
    this.mode = o.mode || 'pve'; this.net = o.net || null; this.isHost = !!o.isHost;
    this.dmgMul = o.dmgMul || [1, 1];
    this.heatStart = o.heatStart ?? Infinity; this.timeLimit = o.timeLimit || 0;
    this.started = false; this.over = false; this.result = null; this.spawner = o.spawner || null;
    this.netAcc = 0; this.pid = 1; this.rand = o.rand || Math.random; this.kills = 0;
  }
  add(u) { this.units.push(u); this.emit('spawn', { id: u.id }); return u; }
  get me() { return this.units.find((u) => u.isMe); }
  get remote() { return this.units.find((u) => u.ctl === 'remote'); }
  emit(type, d = {}) { this.ev.push({ type, ...d }); if (this.ev.length > 500) this.ev.splice(0, 200); }
  foesOf(u) { return this.units.filter((v) => v.alive && v.team !== u.team); }
  heat() { return this.t > this.heatStart ? 1 + 0.04 * (this.t - this.heatStart) : 1; }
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
    if (!this.net || !u.isMe) return;
    this.net.send({ t: 'act', x: r2(u.x), z: r2(u.z), f: r2(u.face), au: u.fx.atkUp.t > 0 ? r2(u.fx.atkUp.v) : 0, ...m });
  }

  // ---------- ダメージ ----------
  hit(A, V, mult, o = {}) {
    if (!V.alive || A.team === V.team) return 0;
    if (V.ctl === 'remote') { this.emit('spark', { x: V.x, z: V.z }); return 0; } // 相手の画面で計算される
    if (V.fx.iframe > 0) { this.emit('miss', { id: V.id, x: V.x, z: V.z }); return 0; }
    if (o.exec && V.hp / V.maxHp <= 0.35) mult *= 2;
    if (o.gamble) mult = o.gamble[0] + this.rand() * (o.gamble[1] - o.gamble[0]);
    const atk = A.f.atk * (1 + (A.fx.atkUp.t > 0 ? A.fx.atkUp.v : 0));
    const def = V.f.def * Math.max(0.2, 1 - (V.fx.defDown.t > 0 ? V.fx.defDown.v : 0));
    let d = o.pierce ? atk * mult * 0.85 : atk * mult * (atk / (atk + def));
    const crit = !o.noCrit && this.rand() < A.f.crit;
    if (crit) d *= 1.6;
    d *= this.dmgMul[A.team] ?? 1;
    d = this.applyDamage(V, d * (0.9 + this.rand() * 0.2), crit, A);
    if (d <= 0) return 0;
    if (o.kb && !V.boss) { const dx = V.x - A.x, dz = V.z - A.z, l = hyp(dx, dz) || 1; V.kx += (dx / l) * o.kb; V.kz += (dz / l) * o.kb; }
    if (o.stun && (!o.stunChance || this.rand() < o.stunChance)) { V.fx.stun = Math.max(V.fx.stun, V.boss ? o.stun * 0.4 : o.stun); V.wind = null; this.emit('stun', { id: V.id }); }
    if (o.weak) { V.fx.defDown = { v: o.weak.v, t: o.weak.t }; this.emit('debuff', { id: V.id }); }
    if (o.drain) this.healUnit(A, d * o.drain);
    // 反撃の構え
    if (V.alive && V.fx.counter.t > 0 && !o.reflected) this.reflect(V, A, d * V.fx.counter.v);
    return d;
  }
  // 守り・ヒートアップを通して実際にHPを減らす
  applyDamage(V, d, crit, A) {
    if (V.fx.guard.t > 0) d *= 1 - Math.min(0.85, V.fx.guard.v);
    d = Math.max(1, Math.round(d * this.heat()));
    V.hp = Math.max(0, V.hp - d);
    V.hitT = 0.18;
    this.emit('dmg', { id: V.id, x: V.x, z: V.z, d, crit, me: V.isMe });
    if (V.hp <= 0) this.kill(V, A);
    return d;
  }
  reflect(V, A, amount) {
    amount = Math.max(1, Math.round(amount));
    this.emit('counter', { id: V.id });
    if (A.ctl === 'remote') { this.net && this.net.send({ t: 'refl', d: amount }); return; }
    if (A.alive) this.applyDamage(A, amount, false, V);
  }
  healUnit(u, h) {
    h = Math.round(h);
    if (h <= 0 || !u.alive) return;
    if (u.ctl === 'remote') { this.net && this.net.send({ t: 'heal', h }); return; }
    u.hp = Math.min(u.maxHp, u.hp + h);
    this.emit('heal', { id: u.id, x: u.x, z: u.z, h });
  }
  kill(V) {
    if (!V.alive) return;
    V.alive = false; V.hp = 0; V.wind = null;
    if (V.team !== 0) this.kills++;
    this.emit('die', { id: V.id, x: V.x, z: V.z, boss: V.boss });
    if (V.isMe && this.net) this.net.send({ t: 'dead' });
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
      case 'heal': this.healUnit(u, u.maxHp * p.pct); break;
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
    }
    if (!replay) this.send(u, { k: 'sk', i, tx: r2(tx), tz: r2(tz) });
    return true;
  }

  // ---------- AI ----------
  heroAI(u, dt) {
    const tg = this.nearestFoe(u);
    if (!tg) return [0, 0];
    const dx = tg.x - u.x, dz = tg.z - u.z, d = hyp(dx, dz) || 0.01;
    // 敵の大技の予兆を見たらダッシュでよける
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
  enemyAI(u, dt) {
    if (u.wind) {
      u.wind.t -= dt;
      if (u.wind.t <= 0) {
        const w = u.wind; u.wind = null;
        if (w.kind === 'slam') { this.aoe(u, w.x, w.z, w.r, 1.4, { kb: 9 }); this.emit('boom', { x: w.x, z: w.z, r: w.r, kind: 'slam' }); }
        else { this.emit('swing', { id: u.id, x: u.x, z: u.z, face: w.face, range: u.reach + 0.5, arc: 120, foe: true }); this.sector(u, u.x, u.z, w.face, u.reach + 0.5, 120, 1, { kb: 4 }); }
        u.cd.atk = u.atkRate * (0.8 + this.rand() * 0.5);
      }
      return [0, 0];
    }
    const tg = this.nearestFoe(u);
    if (!tg) return [0, 0];
    const dx = tg.x - u.x, dz = tg.z - u.z, d = hyp(dx, dz) || 0.01;
    const sk = u.f.skills[0];
    if (sk && u.cd.s0 <= 0 && d - tg.r < (SKILL_RANGE[sk.type] || 5) && this.rand() < dt * 1.5) { this.skill(u, 0); return [0, 0]; }
    if (u.boss && u.cd.s1 <= 0 && d < 6) {
      u.wind = { t: 1.0, kind: 'slam', x: u.x, z: u.z, r: 4.8 }; u.cd.s1 = 6 + this.rand() * 3;
      this.emit('tele', { id: u.id, x: u.x, z: u.z, r: 4.8, t: 1.0 });
      return [0, 0];
    }
    if (d - tg.r < u.reach + 0.1 && u.cd.atk <= 0) {
      u.face = Math.atan2(dx, dz);
      const t = u.boss ? 0.65 : 0.5;
      u.wind = { t, kind: 'melee', face: u.face };
      this.emit('tele', { id: u.id, x: u.x, z: u.z, face: u.face, range: u.reach + 0.5, arc: 120, t });
      return [0, 0];
    }
    if (d - tg.r > u.reach * 0.8) return [dx / d, dz / d];
    return [(-dz / d) * 0.3 * u.ai.strafe, (dx / d) * 0.3 * u.ai.strafe];
  }

  // ---------- 1コマ進める ----------
  step(dt, input) {
    if (this.over || !this.started) return;
    this.t += dt;
    for (const l of this.later) { l.t -= dt; if (l.t <= 0 && !l.done) { l.done = true; l.fn(); } }
    this.later = this.later.filter((l) => !l.done);
    for (const u of this.units) this.stepUnit(u, dt, input);
    this.stepProjs(dt);
    this.stepZones(dt);
    this.separate();
    if (this.spawner) this.spawner(this, dt);
    this.checkEnd();
    if (this.net && !this.over) {
      this.netAcc += dt;
      if (this.netAcc >= 1 / 15) { this.netAcc = 0; this.sendState(); }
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
      const k = 1 - Math.exp(-dt * 14), ox = u.x, oz = u.z;
      u.x += (u.tx - u.x) * k; u.z += (u.tz - u.z) * k;
      u.moving = hyp(u.x - ox, u.z - oz) > dt * 0.8;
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
    } else if (u.ctl === 'ai') [mx, mz] = this.heroAI(u, dt);
    else if (u.ctl === 'enemy') [mx, mz] = this.enemyAI(u, dt);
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
    const d = hyp(u.x, u.z), m = ARENA_R - u.r;
    if (d > m) { u.x *= m / d; u.z *= m / d; }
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
    for (const p of this.projs) {
      p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
      if (p.life <= 0 || hyp(p.x, p.z) > ARENA_R + 2) { p.dead = true; continue; }
      for (const V of this.units) {
        if (!V.alive || V.team === p.team) continue;
        if (hyp(V.x - p.x, V.z - p.z) <= V.r + p.r) { this.hit(p.owner, V, p.mult, p.o); p.dead = true; this.emit('pop', { x: p.x, z: p.z, kind: p.kind }); break; }
      }
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }
  stepZones(dt) {
    for (const zn of this.zones) {
      zn.t -= dt; zn.tick -= dt;
      if (zn.tick <= 0) {
        zn.tick = 0.5;
        for (const V of this.units) {
          if (!V.alive || V.team === zn.team || V.ctl === 'remote') continue;
          if (hyp(V.x - zn.x, V.z - zn.z) > zn.r + V.r) continue;
          const A = zn.owner;
          const raw = Math.min(V.maxHp * zn.dot, A.f.atk * 1.2) * 0.5 * (this.dmgMul[A.team] ?? 1);
          this.applyDamage(V, raw, false, A);
        }
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }

  // ---------- 勝敗 ----------
  end(win, why) {
    if (this.over) return;
    this.over = true; this.result = { win, why };
    this.emit('end', { win, why });
  }
  checkEnd() {
    const me = this.me;
    if (!me) return;
    if (!me.alive) return this.end(false, 'dead');
    if (this.mode === 'pvp') {
      const rm = this.remote;
      if (this.isHost && this.timeLimit && this.t >= this.timeLimit && rm) {
        const win = me.hp / me.maxHp >= rm.hp / rm.maxHp;
        this.net && this.net.send({ t: 'end', w: win ? 'h' : 'g' });
        this.end(win, 'time');
      }
      return;
    }
    const foes = this.units.filter((u) => u.team !== 0);
    const boss = foes.find((u) => u.boss);
    if (boss && !boss.alive) { for (const f of foes) if (f.alive) this.kill(f); return this.end(true, 'boss'); }
    if (!foes.some((u) => u.alive) && !(this.spawner && this.spawner.pending)) return this.end(true, 'clear');
    if (this.timeLimit && this.t >= this.timeLimit) {
      const f = foes[0];
      return this.end(me.hp / me.maxHp >= f.hp / f.maxHp, 'time');
    }
  }

  // ---------- 通信（PvP） ----------
  sendState() {
    const u = this.me;
    if (!u) return;
    const b = (u.fx.guard.t > 0 ? 1 : 0) | (u.fx.atkUp.t > 0 ? 2 : 0) | (u.fx.counter.t > 0 ? 4 : 0) | (u.fx.stun > 0 ? 8 : 0) | (u.dash.t > 0 ? 16 : 0) | (u.fx.defDown.t > 0 ? 32 : 0);
    this.net.send({ t: 's', x: r2(u.x), z: r2(u.z), f: r2(u.face), hp: Math.round(u.hp), b, tm: r2(this.t) });
  }
  // 相手から届いたメッセージ（値はすべて範囲を確かめてから使う）
  onNet(m) {
    const rm = this.remote, me = this.me;
    if (!m || typeof m !== 'object' || !rm || !me) return;
    if (m.t === 's') {
      rm.tx = num(m.x, -ARENA_R, ARENA_R, rm.tx); rm.tz = num(m.z, -ARENA_R, ARENA_R, rm.tz);
      if (!rm.moving) rm.face = num(m.f, -7, 7, rm.face);
      const hp = Math.round(num(m.hp, 0, rm.maxHp, rm.hp));
      if (hp < rm.hp) { rm.hitT = 0.18; this.emit('dmg', { id: rm.id, x: rm.x, z: rm.z, d: rm.hp - hp }); }
      else if (hp > rm.hp + 1) this.emit('heal', { id: rm.id, x: rm.x, z: rm.z, h: hp - rm.hp });
      rm.hp = hp;
      const b = m.b | 0;
      rm.fx.guard.t = b & 1 ? 0.3 : 0; rm.fx.counter.t = b & 4 ? 0.3 : 0; rm.fx.stun = b & 8 ? 0.3 : 0; rm.fx.defDown.t = b & 32 ? 0.3 : 0;
      if (!(b & 2)) rm.fx.atkUp.t = 0; else if (rm.fx.atkUp.t <= 0) rm.fx.atkUp = { v: rm.fx.atkUp.v || 0.5, t: 0.3 };
      if (b & 2) rm.fx.atkUp.t = Math.max(rm.fx.atkUp.t, 0.3);
    } else if (m.t === 'act') {
      if (!this.started || this.over || !rm.alive) return;
      const now = this.t;
      rm.x = rm.tx = num(m.x, -ARENA_R, ARENA_R, rm.x); rm.z = rm.tz = num(m.z, -ARENA_R, ARENA_R, rm.z);
      rm.face = num(m.f, -7, 7, rm.face);
      rm.fx.atkUp = { v: num(m.au, 0, 3, 0), t: 0.6 };
      if (m.k === 'atk') {
        if (now - rm.last.atk < 0.25) return;
        rm.last.atk = now; rm.combo = num(m.st, 0, 2, 0) | 0;
        this.attack(rm, true);
      } else if (m.k === 'sk') {
        const i = m.i === 1 ? 1 : 0, sk = rm.f.skills[i];
        if (!sk || now - rm.last['s' + i] < sk.cd * 0.8) return;
        rm.last['s' + i] = now;
        this.skill(rm, i, true, { tx: num(m.tx, -ARENA_R - 2, ARENA_R + 2, rm.x), tz: num(m.tz, -ARENA_R - 2, ARENA_R + 2, rm.z) });
      }
    } else if (m.t === 'refl') {
      if (me.alive && !this.over) this.applyDamage(me, num(m.d, 0, me.maxHp * 0.6, 0), false, rm);
    } else if (m.t === 'heal') {
      if (me.alive && !this.over) { const h = num(m.h, 0, me.maxHp * 0.5, 0); me.hp = Math.min(me.maxHp, me.hp + h); this.emit('heal', { id: me.id, x: me.x, z: me.z, h: Math.round(h) }); }
    } else if (m.t === 'dead') {
      if (rm.alive) { rm.alive = false; rm.hp = 0; this.emit('die', { id: rm.id, x: rm.x, z: rm.z }); }
      this.end(true, 'kill');
    } else if (m.t === 'end' && !this.isHost) {
      this.end(m.w === 'g', 'time');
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
  const hpMul = o.boss ? PVE_TUNE.bossHp : o.minion ? PVE_TUNE.minionHp : PVE_TUNE.leaderHp;
  g.maxHp = Math.round(f.maxHp * hpMul);
  if (o.minion) { g.atk = Math.round(f.atk * PVE_TUNE.minionAtk); g.skills = []; }
  if (o.boss) g.atk = Math.round(f.atk * PVE_TUNE.bossAtk);
  return makeUnit(g, {
    team: 1, ctl: 'enemy', x: o.x, z: o.z, face: Math.PI, shape, kind: o.boss ? 'boss' : 'enemy', boss: o.boss, minion: o.minion, leader: !o.minion && !o.boss,
    speed: o.boss ? 3.5 : speed, atkRate: o.boss ? 1.45 : atkRate, reach: o.boss ? 3.0 : reach, r: o.boss ? 1.4 : o.minion ? r * 0.8 : r, cdMul: 1.5,
  });
}

// stage: 1〜10。leader/boss と minion は enemyFighter で作った戦闘データ
export function setupPve(w, { stage, main, mainShape, minion, minionShapes, me }) {
  const boss = stage === 10;
  w.dmgMul = [1, PVE_TUNE.foeDmg];
  w.add(makeUnit(me, { team: 0, isMe: true, ctl: 'input', x: 0, z: 9, face: Math.PI }));
  w.add(enemyUnit(main, mainShape, { x: 0, z: -7, boss }));
  const nMin = boss ? 2 : stage <= 3 ? 1 : stage <= 6 ? 2 : 3;
  const spawnMinion = (i) => {
    // プレイヤー（手前 z=+9）から離れた奥側に出す
    const a = (w.rand() * 2 - 1) * 1.25;
    const shape = minionShapes[i % minionShapes.length];
    w.add(enemyUnit({ ...minion, name: minion.name }, shape, { x: Math.sin(a) * 11, z: -Math.cos(a) * 11 + 1, minion: true }));
  };
  for (let i = 0; i < nMin; i++) spawnMinion(i);
  if (boss) {
    let t = 14, n = nMin;
    w.spawner = (world, dt) => {
      t -= dt;
      if (t > 0) return;
      t = 14;
      const alive = world.units.filter((u) => u.alive && u.minion).length;
      if (alive < 4) { spawnMinion(n++); spawnMinion(n++); world.emit('wave', {}); }
    };
  }
}
