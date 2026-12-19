// バトルエンジン（PvE・PvP共通）。ターン制・同時に行動を選ぶ
// 乱数はシード付きなので、同じ入力なら同じ結果になる
import { TITLE, SHAPES, titleStats, skillParams, SKILL_TYPES, tierOf, powerOf } from './data.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// プレイヤーの戦闘データ（装備中の称号から作る）
// bonus: スキルツリーの {hp, atk, def}（割合）
export function playerFighter(name, titleIds, bonus = {}) {
  const main = TITLE[titleIds[0]] || TITLE.b01;
  const sub = titleIds[1] ? TITLE[titleIds[1]] : null;
  const a = titleStats(main), b = sub ? titleStats(sub) : null;
  const st = { hp: a.hp, atk: a.atk, def: a.def, spd: a.spd };
  if (b) { st.hp += b.hp * 0.5; st.atk += b.atk * 0.5; st.def += b.def * 0.5; st.spd += b.spd * 0.25; }
  const passives = [main.passive, sub && sub.passive].filter(Boolean);
  const pv = (k) => passives.filter((p) => p.type === k).reduce((s, p) => s + p.v, 0);
  st.hp *= 1 + (bonus.hp || 0);
  st.atk *= 1 + (bonus.atk || 0) + pv('atk') / 100;
  st.def *= 1 + (bonus.def || 0) + pv('def') / 100;
  st.spd *= 1 + pv('spd') / 100;
  const skills = [main, sub].filter(Boolean).map((t) => ({ ...t.skill, from: t.name }));
  return {
    name, title: main.name, titleId: main.id, sub: sub ? sub.name : null, tier: main.tier,
    maxHp: Math.round(st.hp), atk: Math.round(st.atk), def: Math.round(st.def), spd: Math.round(st.spd),
    crit: 0.08 + pv('crit') / 100, regen: pv('regen') / 100, skills,
  };
}

// 敵の戦闘データ
export function enemyFighter(name, shape, skillType, m, isBoss) {
  const s = SHAPES[shape] || SHAPES.bal;
  const tier = Math.max(0, Math.min(6, Math.round(Math.log2(m + 0.5) * 1.6)));
  const p = skillParams(skillType, tier);
  return {
    name, title: isBoss ? 'ボス' : '敵', titleId: null, sub: null, tier, enemy: true, boss: !!isBoss,
    maxHp: Math.round(120 * m * s.hp * (isBoss ? 1.6 : 1.05)), atk: Math.round(19 * m * s.atk), def: Math.round(11 * m * s.def),
    spd: Math.round((9 + 3 * Math.log2(m + 1)) * s.spd), crit: 0.06, regen: 0,
    skills: [{ type: skillType, name: SKILL_TYPES[skillType].label + 'の技', cd: SKILL_TYPES[skillType].cd, p }],
  };
}

export function newBattle(f1, f2, seed) {
  const mk = (f) => ({ ...f, hp: f.maxHp, cds: f.skills.map(() => 0), fx: [], stunned: false, guarding: false });
  return { a: mk(f1), b: mk(f2), turn: 1, seed: seed >>> 0, step: 0, over: false, winner: null, log: [] };
}

// 敵・オート用の行動選び
export function aiChoose(me, foe, r) {
  const ready = me.skills.map((s, i) => (me.cds[i] === 0 ? i : -1)).filter((i) => i >= 0);
  const hpR = me.hp / me.maxHp, foeR = foe.hp / foe.maxHp;
  for (const i of ready) {
    const t = me.skills[i].type;
    if (t === 'heal' && hpR < 0.55) return 'skill' + i;
    if (t === 'execute' && foeR < 0.35) return 'skill' + i;
    if ((t === 'guard' || t === 'counter') && hpR < 0.7 && r() < 0.7) return 'skill' + i;
  }
  const offensive = ready.filter((i) => !['heal', 'guard', 'counter'].includes(me.skills[i].type));
  if (offensive.length && r() < 0.75) return 'skill' + offensive[Math.floor(r() * offensive.length)];
  if (hpR < 0.3 && r() < 0.25) return 'def';
  return 'atk';
}

const fxv = (f, k) => f.fx.filter((e) => e.k === k).reduce((s, e) => s + e.v, 0);

// 1ターン進める。acts = { a: 'atk'|'def'|'skill0'|'skill1', b: ... }
// 状態 st は書き換える。ログの配列を返す
export function resolveTurn(st, acts) {
  const r = rng(st.seed + st.step * 7919);
  st.step++;
  const out = [];
  const say = (text, cls = '') => out.push({ text, cls });
  const sides = [['a', 'b'], ['b', 'a']];
  for (const [me] of sides) { st[me].guarding = acts[me] === 'def'; }
  // 防御は先に、それ以外は素早さ順
  const order = sides.slice().sort((x, y) => {
    const dx = acts[x[0]] === 'def' ? 1 : 0, dy = acts[y[0]] === 'def' ? 1 : 0;
    if (dx !== dy) return dy - dx;
    const sx = st[x[0]].spd * (0.9 + r() * 0.2), sy = st[y[0]].spd * (0.9 + r() * 0.2);
    return sy - sx;
  });

  // 長引いたら少しずつダメージが増える（ヒートアップ）
  const heat = st.turn > 15 ? 1 + 0.12 * (st.turn - 15) : 1;
  if (st.turn === 16) say('🔥 ヒートアップ！ ここからダメージがどんどん増えていく', 'crit');
  const dealDamage = (atkr, dfdr, raw, opt = {}) => {
    let dmg = raw * heat;
    const crit = !opt.noCrit && r() < atkr.crit;
    if (crit) dmg *= 1.6;
    if (dfdr.guarding) dmg *= 0.5;
    const guard = fxv(dfdr, 'guard');
    if (guard) dmg *= 1 - Math.min(0.85, guard);
    dmg = Math.max(1, Math.round(dmg * (0.9 + r() * 0.2)));
    dfdr.hp = Math.max(0, dfdr.hp - dmg);
    say(`${crit ? '会心！ ' : ''}${dfdr.name}に ${dmg} ダメージ`, crit ? 'crit' : 'dmg');
    const counter = fxv(dfdr, 'counter');
    if (counter && dfdr.hp > 0 && !opt.reflected) {
      const back = Math.max(1, Math.round(dmg * counter));
      atkr.hp = Math.max(0, atkr.hp - back);
      say(`${dfdr.name}の反撃！ ${atkr.name}に ${back} ダメージ`, 'dmg');
    }
    return dmg;
  };
  const power = (atkr, dfdr, mult, pierce) => {
    const atk = atkr.atk * (1 + fxv(atkr, 'atkUp'));
    const def = dfdr.def * Math.max(0.2, 1 - fxv(dfdr, 'defDown'));
    return pierce ? atk * mult * 0.85 : atk * mult * (atk / (atk + def));
  };

  for (const [me, op] of order) {
    const A = st[me], D = st[op];
    if (st.over || A.hp <= 0) continue;
    const act = acts[me] || 'atk';
    if (A.stunned) { A.stunned = false; say(`${A.name}は動けない！`, 'stun'); continue; }
    if (act === 'def') { const h = Math.round(A.maxHp * 0.05); A.hp = Math.min(A.maxHp, A.hp + h); say(`${A.name}は身を守っている（+${h}）`, 'heal'); continue; }
    if (act.startsWith('skill')) {
      const i = +act.slice(5), sk = A.skills[i];
      if (sk && A.cds[i] === 0) {
        A.cds[i] = sk.cd + 1;
        const p = sk.p;
        say(`${A.name}の「${sk.name}」！`, 'skill');
        switch (sk.type) {
          case 'strike': dealDamage(A, D, power(A, D, p.mult)); break;
          case 'multi': for (let h = 0; h < p.hits && D.hp > 0; h++) dealDamage(A, D, power(A, D, p.mult)); break;
          case 'pierce': dealDamage(A, D, power(A, D, p.mult, true)); break;
          case 'drain': { const d = dealDamage(A, D, power(A, D, p.mult)); const h = Math.round(d * p.ratio); A.hp = Math.min(A.maxHp, A.hp + h); say(`${A.name}は ${h} 回復`, 'heal'); break; }
          case 'heal': { const h = Math.round(A.maxHp * p.pct); A.hp = Math.min(A.maxHp, A.hp + h); say(`${A.name}は ${h} 回復`, 'heal'); break; }
          case 'guard': A.fx.push({ k: 'guard', v: p.pct, t: p.turns }); say(`${A.name}は守りを固めた`, 'buff'); break;
          case 'burn': dealDamage(A, D, power(A, D, p.mult)); if (D.hp > 0) { D.fx.push({ k: 'burn', v: p.dot, t: p.turns }); say(`${D.name}は燃えている！`, 'debuff'); } break;
          case 'stun': dealDamage(A, D, power(A, D, p.mult)); if (D.hp > 0 && r() < p.chance) { D.stunned = true; say(`${D.name}は気絶した！`, 'stun'); } break;
          case 'rage': A.fx.push({ k: 'atkUp', v: p.up, t: p.turns }); say(`${A.name}の攻撃力が上がった！`, 'buff'); break;
          case 'weaken': dealDamage(A, D, power(A, D, p.mult)); D.fx.push({ k: 'defDown', v: p.down, t: p.turns }); say(`${D.name}の防御が下がった`, 'debuff'); break;
          case 'execute': { const low = D.hp / D.maxHp <= 0.35; if (low) say('とどめの一撃！', 'crit'); dealDamage(A, D, power(A, D, p.mult * (low ? 2 : 1))); break; }
          case 'gamble': { const m = p.min + r() * (p.max - p.min); say(`倍率 ×${m.toFixed(2)}`, m > (p.min + p.max) / 2 ? 'crit' : ''); dealDamage(A, D, power(A, D, m), { noCrit: true }); break; }
          case 'counter': A.fx.push({ k: 'counter', v: p.pct, t: p.turns }); say(`${A.name}は反撃の構え`, 'buff'); break;
        }
      } else { say(`${A.name}の攻撃`, ''); dealDamage(A, D, power(A, D, 1)); }
    } else { say(`${A.name}の攻撃`, ''); dealDamage(A, D, power(A, D, 1)); }
    if (D.hp <= 0 || A.hp <= 0) break;
  }

  // ターン終わり：継続ダメージ・自然回復・効果時間・クールダウン
  for (const [me, op] of sides) {
    const F = st[me];
    if (F.hp <= 0 || st[op].hp <= 0) continue;
    const burn = fxv(F, 'burn');
    if (burn) { const d = Math.max(1, Math.round(F.maxHp * burn)); F.hp = Math.max(0, F.hp - d); say(`${F.name}は炎で ${d} ダメージ`, 'dmg'); }
    if (F.regen && F.hp > 0) { const h = Math.round(F.maxHp * F.regen); F.hp = Math.min(F.maxHp, F.hp + h); }
  }
  for (const [me] of sides) {
    const F = st[me];
    F.fx.forEach((e) => e.t--); F.fx = F.fx.filter((e) => e.t > 0);
    F.cds = F.cds.map((c) => Math.max(0, c - 1));
    F.guarding = false;
  }
  st.turn++;
  if (st.a.hp <= 0 || st.b.hp <= 0) {
    st.over = true;
    st.winner = st.a.hp > 0 ? 'a' : st.b.hp > 0 ? 'b' : (st.a.hp >= st.b.hp ? 'a' : 'b');
  } else if (st.turn > 40) {
    st.over = true;
    st.winner = st.a.hp / st.a.maxHp >= st.b.hp / st.b.maxHp ? 'a' : 'b';
    say('時間切れ！ 残りHPの割合で決着', 'skill');
  }
  st.log.push(...out);
  if (st.log.length > 200) st.log.splice(0, st.log.length - 200);
  return out;
}

// 画面表示用：総合戦闘力
export function fighterPower(f) {
  return Math.round(f.maxHp * 0.25 + f.atk * 2 + f.def * 1.2 + f.spd * 2);
}
export { tierOf, powerOf };
