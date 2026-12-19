// 箱庭マップ。広場（ハブ）・各エリアの3マップ（草むら→奥地→ボスの間）・闘技場。
// 座標は x（左右）と z（手前が＋）。w, d はマップの半分の幅・奥行き。
// ポータルはマップの端に置き、to のマップの at ポータルの前に出る。
import { AREAS } from '../data.js?v=1.15.0';

export const HUB = 'hub', ARENA = 'arena', TOWER = 'tower';
export const MAPS = {};
const portal = (id, side, along, to, at) => ({ id, side, along, to, at });

// エリアごとのマップの名前
const NAMES = {
  grass: ['そよ風の草むら', '木漏れ日の丘', '竜の巣'],
  station: ['星陽ターミナル前', '回送線の操車場', '終着駅ホーム'],
  rift: ['狭間の入口', '分岐する回廊', '守護者の間'],
  shrine: ['参道', '鳴り止まぬ境内', '雷神の舞台'],
  void: ['虚ろの浜', '忘却の海', '名もなき玉座'],
  nebula: ['星屑の小径', '星雲の渦', '星の揺りかご'],
  abyss: ['錆びた歯車の庭', '逆さまの階段', '鐘楼の頂'],
  apex: ['雲上の参道', '黄金の回廊', '全界の玉座'],
  dream: ['まどろみの入口', '夢と現の境', 'ソムニアの寝所'],
};

AREAS.forEach((A, i) => {
  const prev = i === 0 ? null : AREAS[i - 1].id, next = AREAS[i + 1]?.id;
  const [n1, n2, n3] = NAMES[A.id];
  const mid = A.m0 + (A.m1 - A.m0) * 0.45;
  MAPS[A.id + '-1'] = {
    id: A.id + '-1', area: A.id, kind: 'field', name: n1, w: 27, d: 19, seed: i * 7 + 1,
    portals: [
      portal('w', 'w', 0, prev ? prev + '-3' : HUB, prev ? 'e' : A.id),
      portal('e', 'e', 0.2, A.id + '-2', 'w'),
      portal('s', 's', -0.55, HUB, A.id),
    ],
    foes: { n: 6, idx: [0, 1, 2, 3], m: [A.m0, mid] },
  };
  MAPS[A.id + '-2'] = {
    id: A.id + '-2', area: A.id, kind: 'field', name: n2, w: 31, d: 21, seed: i * 7 + 2,
    portals: [portal('w', 'w', 0.2, A.id + '-1', 'e'), portal('e', 'e', -0.3, A.id + '-3', 'w')],
    foes: { n: 7, idx: [4, 5, 6, 7, 8], m: [mid, A.m1] },
  };
  MAPS[A.id + '-3'] = {
    id: A.id + '-3', area: A.id, kind: 'boss', name: n3, w: 22, d: 22, seed: i * 7 + 3,
    portals: [portal('w', 'w', -0.3, A.id + '-2', 'e'), ...(next ? [portal('e', 'e', 0, next + '-1', 'w')] : [])],
    foes: { n: 2, idx: [6, 7, 8], m: [A.m1 * 0.7, A.m1 * 0.7], boss: true },
  };
});

// 広場：各エリアの入口と闘技場へのポータルが並ぶ。敵は出ない
MAPS[HUB] = {
  id: HUB, area: 'grass', kind: 'hub', name: '全部連携の広場', w: 26, d: 20, seed: 99,
  portals: [
    ...AREAS.map((A, i) => portal(A.id, i < 4 ? 'n' : 'e', i < 4 ? -0.72 + i * 0.48 : -0.72 + (i - 4) * 0.36, A.id + '-1', 's')),
    portal('arena', 'w', -0.35, ARENA, 'hub'),
    portal('tower', 'w', 0.35, TOWER, 'hub'),
  ],
};
// 挑戦の塔：階を登るほど敵が強くなる。ひとりで挑む（マルチなし）
MAPS[TOWER] = {
  id: TOWER, area: 'void', kind: 'tower', name: '挑戦の塔', w: 20, d: 20, seed: 55,
  portals: [portal('hub', 's', 0, HUB, 'tower')],
};
// 闘技場：プレイヤー同士で戦える唯一の場所
MAPS[ARENA] = {
  id: ARENA, area: 'grass', kind: 'arena', name: '闘技場', w: 19, d: 19, seed: 77,
  portals: [portal('hub', 'e', 0, HUB, 'arena')],
};

// ポータルの位置（マップの端）と、そこから出てくる位置
export function portalPos(map, p) {
  const { w, d } = map;
  switch (p.side) {
    case 'n': return { x: p.along * w, z: -d, face: 0 };
    case 's': return { x: p.along * w, z: d, face: Math.PI };
    case 'w': return { x: -w, z: p.along * d, face: Math.PI / 2 };
    default: return { x: w, z: p.along * d, face: -Math.PI / 2 };
  }
}
export function arrivePos(map, portalId) {
  const p = map.portals.find((q) => q.id === portalId);
  if (!p) return { x: 0, z: map.d * 0.4, face: Math.PI };
  const q = portalPos(map, p), inset = 3.4;
  const nx = q.x === map.w ? -1 : q.x === -map.w ? 1 : 0, nz = q.z === map.d ? -1 : q.z === -map.d ? 1 : 0;
  return { x: q.x + nx * inset, z: q.z + nz * inset, face: Math.atan2(nx, nz) };
}
