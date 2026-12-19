// 戦闘データ（称号・敵のステータス）。実際の戦闘は js/action/ の3Dアクション
import { TITLE, SHAPES, titleStats, skillParams, SKILL_TYPES, tierOf, powerOf } from './data.js?v=1.11.0';

// プレイヤーの戦闘データ（装備中の称号から作る）
// bonus: スキルツリーの {hp, atk, def}（割合）
export function playerFighter(name, titleIds, bonus = {}) {
  const main = TITLE[titleIds[0]] || TITLE.b01;
  const sub = titleIds[1] && !TITLE[titleIds[1]]?.sealed ? TITLE[titleIds[1]] : null; // 封印級はサブにできない
  const a = titleStats(main), b = sub ? titleStats(sub) : null;
  const st = { hp: a.hp, atk: a.atk, def: a.def, spd: a.spd };
  if (b) { st.hp += b.hp * 0.5; st.atk += b.atk * 0.5; st.def += b.def * 0.5; st.spd += b.spd * 0.25; }
  const passives = [main.passive, sub && sub.passive].filter(Boolean);
  const pv = (k) => passives.filter((p) => p.type === k).reduce((s, p) => s + p.v, 0);
  st.hp *= 1 + (bonus.hp || 0);
  st.atk *= 1 + (bonus.atk || 0) + pv('atk') / 100;
  st.def *= 1 + (bonus.def || 0) + pv('def') / 100;
  st.spd *= 1 + pv('spd') / 100 + (bonus.spd || 0);
  const skills = [main, sub].filter(Boolean).map((t) => ({ ...t.skill, from: t.name }));
  return {
    name, title: main.name, titleId: main.id, sub: sub ? sub.name : null, tier: main.tier,
    maxHp: Math.round(st.hp), atk: Math.round(st.atk), def: Math.round(st.def), spd: Math.round(st.spd),
    crit: Math.min(0.6, 0.08 + pv('crit') / 100 + (bonus.crit || 0)), critMul: 1.6 + (bonus.critMul || 0), regen: pv('regen') / 100 + (bonus.regen || 0), skills,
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

// 画面表示用：総合戦闘力
export function fighterPower(f) {
  return Math.round(f.maxHp * 0.25 + f.atk * 2 + f.def * 1.2 + f.spd * 2);
}
export { tierOf, powerOf };
