// 全部連携RNG — 称号・エリア・スキルツリー・ポーション・連携ゲームの定義

// ---------- ログインできるユーザー ----------
// パスコードはハッシュだけを置く（sha256("zrng:<名前>:<パスコード>")）
export const USERS = [
  { id: 'Lencie', hash: '43cc97cdfedbe964f13f8b2f6773a8abb3008db153997ffb5114f0140fd4b51e' },
  { id: 'Goyo_Ota', hash: '946752939f8c22c3379086721f1b1bf482318d98f666ea394f66087a77062f6f' },
  { id: 'tamakomugi', hash: 'ccda4ac85e26ba59a823699447fd126f9ed80638c52de508a9c165db317baaf0' },
];

// ---------- レアリティ ----------
export const RARITY = [
  { key: 'common', name: 'コモン', min: 1, color: '#c3cad6' },
  { key: 'uncommon', name: 'アンコモン', min: 10, color: '#5fe08f' },
  { key: 'rare', name: 'レア', min: 100, color: '#52b0ff' },
  { key: 'epic', name: 'エピック', min: 1000, color: '#b97bff' },
  { key: 'legendary', name: 'レジェンド', min: 10000, color: '#ffcb3d' },
  { key: 'mythic', name: 'ミシック', min: 100000, color: '#ff5c95' },
  { key: 'exalted', name: '全界級', min: 1000000, color: '#ffffff' },
  { key: 'transcend', name: '超越級', min: 10000000, color: '#000000' },
  // 全プレイヤーが羨む最上位。称号ごとに固有スキルがあり、サブには付けられない
  { key: 'sealed', name: '封印級', min: 100000000, color: '#ff1744' },
];
export const SEALED_TIER = 8;
export const tierOf = (n) => { let t = 0; RARITY.forEach((r, i) => { if (n >= r.min) t = i; }); return t; };

// ---------- 能力（スキル）の種類 ----------
// 戦闘で使う「称号スキル」。tier（レアリティ段階）で効果量が伸びる
export const SKILL_TYPES = {
  strike: { label: '強打', cd: 4, desc: (p) => `前方を大きく斬る（攻撃力の${pct(p.mult)}）` },
  multi: { label: '連撃', cd: 6, desc: (p) => `光弾を${p.hits}発、扇状に撃つ（1発 攻撃力の${pct(p.mult)}）` },
  pierce: { label: '貫通', cd: 6, desc: (p) => `前方に一直線のビーム。防御無視で攻撃力の${pct(p.mult)}` },
  drain: { label: '吸収', cd: 7, desc: (p) => `周りの敵に攻撃力の${pct(p.mult)}、与えた分の${pct(p.ratio)}回復` },
  heal: { label: '回復', cd: 10, desc: (p) => `最大HPの${pct(p.pct)}回復` },
  guard: { label: '守護', cd: 9, desc: (p) => `${p.turns * 1.5}秒間バリア。受けるダメージ${pct(p.pct)}カット` },
  burn: { label: '炎上', cd: 8, desc: (p) => `火球を投げて炎の床を作る（${p.turns}秒間 毎秒 最大HPの${pct(p.dot)}）` },
  stun: { label: '気絶', cd: 9, desc: (p) => `衝撃波（攻撃力の${pct(p.mult)}）。${pct(p.chance)}で敵を1.2秒気絶` },
  rage: { label: '強化', cd: 12, desc: (p) => `${p.turns * 2}秒間、攻撃力+${pct(p.up)}` },
  weaken: { label: '弱体', cd: 8, desc: (p) => `呪いの弾（攻撃力の${pct(p.mult)}）。当たると${p.turns * 2}秒間 防御-${pct(p.down)}` },
  execute: { label: '処刑', cd: 6, desc: (p) => `前方へ突進して斬る（攻撃力の${pct(p.mult)}）。HP35%以下の敵には2倍` },
  gamble: { label: '博打', cd: 4, desc: (p) => `近くの敵に隕石。攻撃力の${pct(p.min)}〜${pct(p.max)}` },
  counter: { label: '反撃', cd: 9, desc: (p) => `${p.turns * 1.5}秒間、受けたダメージの${pct(p.pct)}をはね返す` },
  // 封印級の固有スキル（その称号だけが使える。再使用 20〜30秒）
  hate: { label: '固有', cd: 22, unique: true, desc: (p) => `前後左右に大きな光のレーザーを${p.dur}秒照射。レーザーは自分を軸に回転し、当たった敵に0.5秒ごとに攻撃力の${pct(p.mult)}` },
};
function pct(v) { return Math.round(v * 100) + '%'; }

export function skillParams(type, tier) {
  const T = tier;
  switch (type) {
    case 'strike': return { mult: 1.5 + 0.14 * T };
    case 'multi': return { hits: Math.min(5, 2 + Math.floor(T / 2)), mult: 0.62 + 0.06 * T };
    case 'pierce': return { mult: 1.25 + 0.12 * T };
    case 'drain': return { mult: 1.2 + 0.1 * T, ratio: 0.5 + 0.04 * T };
    case 'heal': return { pct: 0.25 + 0.03 * T };
    case 'guard': return { pct: Math.min(0.8, 0.5 + 0.04 * T), turns: 2 };
    case 'burn': return { mult: 0.8 + 0.06 * T, dot: 0.05 + 0.008 * T, turns: 3 };
    case 'stun': return { mult: 0.9 + 0.08 * T, chance: Math.min(0.85, 0.45 + 0.06 * T) };
    case 'rage': return { up: 0.4 + 0.08 * T, turns: 3 };
    case 'weaken': return { mult: 1.0 + 0.08 * T, down: 0.4, turns: 3 };
    case 'execute': return { mult: 1.2 + 0.1 * T };
    case 'gamble': return { min: 0.2, max: 2.6 + 0.4 * T };
    case 'counter': return { pct: 0.5 + 0.08 * T, turns: 2 };
    case 'hate': return { mult: 0.85, dur: 6, beams: 4, len: 12, w: 1.6, spin: 1.25 };
  }
  return {};
}

export const PASSIVES = {
  crit: (v) => `会心率+${v}%`,
  atk: (v) => `攻撃力+${v}%`,
  def: (v) => `防御力+${v}%`,
  spd: (v) => `素早さ+${v}%`,
  regen: (v) => `毎秒 最大HPの${v / 4}%回復`,
  coin: (v) => `装備中、被りコイン+${v}%`,
};

export const SHAPES = {
  bal: { name: 'バランス', hp: 1, atk: 1, def: 1, spd: 1 },
  atk: { name: 'アタッカー', hp: 0.9, atk: 1.3, def: 0.8, spd: 1 },
  tank: { name: 'タンク', hp: 1.35, atk: 0.85, def: 1.3, spd: 0.8 },
  spd: { name: 'スピード', hp: 0.9, atk: 1.05, def: 0.85, spd: 1.4 },
};

// ---------- 称号 ----------
// [id, 名前, 1/N, 型, スキル種類, スキル名, 追加]
// 追加: area=出現エリア限定 / game=連携ゲーム / cond=解禁条件 / only=取得できるユーザー / pas=[種類,値] / d=説明
const RAW = [
  // --- 基本（どのエリアでも出る） ---
  ['b01', '通りすがり', 2, 'bal', 'strike', 'ふつうのパンチ', { d: 'どこにでもいる。でも、ここにいる。' }],
  ['b02', '見習い', 3, 'bal', 'guard', '見よう見まねの構え', { d: '何事も最初は見習いから。' }],
  ['b03', '寝坊助', 4, 'tank', 'heal', '二度寝', { d: 'あと5分……。' }],
  ['b04', '元気っ子', 5, 'spd', 'multi', 'ぐるぐるパンチ', { d: '元気だけは誰にも負けない。' }],
  ['b05', '迷子', 6, 'bal', 'gamble', '行き当たりばったり', { d: 'ここはどこ？' }],
  ['b06', '早起き', 8, 'spd', 'stun', '朝日の目くらまし', { d: '三文の徳を積んでいる。' }],
  ['b07', '幸運の卵', 12, 'bal', 'gamble', '孵化するかも', { pas: ['coin', 5], d: '何が生まれるかは、まだ誰も知らない。' }],
  ['b08', '放課後の英雄', 16, 'atk', 'strike', '下校ダッシュ', { d: 'チャイムと同時に変身する。' }],
  ['b09', '駆け出し剣士', 25, 'atk', 'multi', '二連斬り', { d: '剣は重いが、夢はもっと重い。' }],
  ['b10', '星見る者', 32, 'bal', 'pierce', '流星の視線', { d: '夜空の向こうに答えがある。' }],
  ['b11', '雨宿り', 45, 'tank', 'guard', '軒下の守り', { d: '止まない雨はない。' }],
  ['b12', '夜更かし', 64, 'spd', 'rage', '深夜テンション', { d: '午前2時がいちばん強い。' }],
  ['b13', '小さな魔法使い', 80, 'bal', 'burn', 'ちいさな火球', { d: 'ろうそく一本ぶんの炎。' }],
  ['b14', '風を読む者', 128, 'spd', 'multi', '風切り', { d: '風向きひとつで未来が変わる。' }],
  ['b15', '鉄壁', 200, 'tank', 'counter', '鉄の意志', { d: '一歩も引かない。' }],
  ['b16', '炎の継承者', 256, 'atk', 'burn', '継がれし炎', { d: '受け継いだ火は消えない。' }],
  ['b17', '氷結の歌姫', 400, 'bal', 'stun', '凍てつく歌声', { d: 'その歌は時間さえ凍らせる。' }],
  ['b18', '雷鳴', 512, 'spd', 'pierce', '迅雷', { d: '光った時には、もう遅い。' }],
  ['b19', '影踏み', 750, 'spd', 'weaken', '影縫い', { d: '影を踏まれたら動けない。' }],
  ['b20', '月下の剣聖', 1024, 'atk', 'execute', '月影一閃', { pas: ['crit', 10], d: '月の夜にだけ現れる剣の達人。' }],
  ['b21', '時計仕掛け', 2048, 'tank', 'stun', '時間停止', { pas: ['def', 10], d: 'チクタク、チクタク。' }],
  ['b22', '竜の血族', 3000, 'atk', 'burn', '竜の息吹', { pas: ['atk', 10], d: '体に流れるのは竜の血。' }],
  ['b23', '夢喰い', 5000, 'bal', 'drain', '悪夢の晩餐', { pas: ['regen', 3], d: '悪い夢ほどおいしい。' }],
  ['b24', '七色の旅人', 8192, 'spd', 'multi', 'プリズムレイン', { pas: ['spd', 10], d: '虹の端から端まで歩いた。' }],
  ['b25', '天の川を渡る者', 16384, 'bal', 'pierce', '銀河横断', { pas: ['crit', 12], d: '星の川も、ひとまたぎ。' }],
  ['b26', '黄昏の王', 32768, 'tank', 'counter', '斜陽の玉座', { pas: ['regen', 4], d: '沈む夕日を統べる王。' }],
  ['b27', '運命改変者', 65536, 'bal', 'gamble', '運命のサイコロ', { pas: ['coin', 25], d: '確率なんて書き換えればいい。' }],
  ['b28', '無限の観測者', 250000, 'bal', 'weaken', '無限視', { pas: ['crit', 15], d: 'すべての世界線を同時に見ている。' }],
  ['b29', '全界の祝福', 500000, 'tank', 'heal', '全界の加護', { pas: ['regen', 6], d: 'あらゆる世界から祝われし者。' }],
  ['b30', '森羅万象', 1000000, 'atk', 'execute', '森羅万象', { pas: ['atk', 25], d: 'この世のすべてが味方する。' }],

  // --- エリア限定 ---
  ['s01', '始発列車', 40, 'spd', 'strike', '一番列車', { area: 'station', d: 'まだ誰もいないホームから。' }],
  ['s02', '終電ハンター', 300, 'spd', 'execute', '駆け込み乗車', { area: 'station', d: '閉まるドアには間に合う主義。' }],
  ['s03', '星陽の駅長', 4000, 'tank', 'guard', '指差喚呼', { area: 'station', pas: ['def', 15], d: '安全確認、ヨシ！' }],
  ['s04', '銀河鉄道の車掌', 40000, 'bal', 'multi', '銀河ダイヤ', { area: 'station', pas: ['spd', 15], d: '次は、終点・アンドロメダ。' }],
  ['r01', '狭間の迷い人', 60, 'bal', 'gamble', 'どこかへの扉', { area: 'rift', d: '扉を開けたら別の世界だった。' }],
  ['r02', '世界線の観測者', 900, 'bal', 'weaken', '分岐観測', { area: 'rift', d: 'あの日の選択の先を見ている。' }],
  ['r03', '次元を縫う者', 9000, 'spd', 'pierce', '次元縫合', { area: 'rift', pas: ['crit', 12], d: 'ほつれた次元を針と糸で。' }],
  ['r04', '全界の調停者', 120000, 'tank', 'counter', '調停の天秤', { area: 'rift', pas: ['regen', 5], d: 'すべての世界の均衡を保つ。' }],
  ['h01', '太鼓の申し子', 100, 'atk', 'multi', 'ドドンカッ', { area: 'shrine', d: '生まれた時からバチを握っていた。' }],
  ['h02', '連打の鬼', 1500, 'atk', 'multi', '鬼連打', { area: 'shrine', pas: ['atk', 12], d: '1秒間に何回叩けるか、試してみる？' }],
  ['h03', 'リズムの化身', 20000, 'spd', 'stun', '完璧なリズム', { area: 'shrine', pas: ['spd', 15], d: '心臓の鼓動さえ譜面どおり。' }],
  ['h04', '神楽の奏者', 300000, 'bal', 'heal', '神楽舞', { area: 'shrine', pas: ['regen', 6], d: '神に捧げる音を鳴らす。' }],
  ['v01', '虚ろなる者', 500, 'bal', 'drain', '虚ろな抱擁', { area: 'void', d: '中身はどこかに落としてきた。' }],
  ['v02', '虚空の王', 50000, 'atk', 'burn', '虚無の炎', { area: 'void', pas: ['atk', 20], d: '何もない場所の、唯一の王。' }],
  ['v03', '終焉を告げる者', 750000, 'atk', 'execute', '終焉宣告', { area: 'void', pas: ['crit', 20], d: '物語の最後の1ページ。' }],
  ['v04', '零', 3000000, 'bal', 'pierce', 'ゼロ', { area: 'void', pas: ['atk', 30], d: 'すべてはここから始まり、ここで終わる。' }],
  // --- 星雲の回廊 ---
  ['n01', '星屑の旅人', 800, 'spd', 'multi', '星屑の雨', { area: 'nebula', d: 'ポケットいっぱいの星屑が道しるべ。' }],
  ['n02', '星雲を泳ぐ者', 8000, 'spd', 'pierce', '流星ストローク', { area: 'nebula', pas: ['spd', 12], d: '重さのない海を、ひとかきで渡る。' }],
  ['n03', '銀河の羅針盤', 120000, 'bal', 'weaken', '北を失う針', { area: 'nebula', pas: ['crit', 12], d: 'どの星を指しても、それが北になる。' }],
  ['n04', '星々の産声', 1500000, 'atk', 'burn', '超新星', { area: 'nebula', pas: ['atk', 22], d: '生まれたての星は、いちばん熱い。' }],
  ['n05', '天の川の織り手', 6000000, 'bal', 'heal', '星糸の繕い', { area: 'nebula', pas: ['regen', 8], d: '夜空のほころびを、ひと針ずつ縫い合わせる。' }],
  // --- 深淵の時計塔 ---
  ['d01', '時計塔の番人', 1200, 'tank', 'guard', '振り子の盾', { area: 'abyss', d: '鐘が鳴るまで、ここは誰も通さない。' }],
  ['d02', '逆さまの秒針', 25000, 'spd', 'counter', '巻き戻し', { area: 'abyss', pas: ['spd', 14], d: '一秒前のあなたに、もう一度会いに行く。' }],
  ['d03', '深淵を覗く者', 400000, 'atk', 'drain', '深淵の視線', { area: 'abyss', pas: ['atk', 18], d: '覗き返されていることには、まだ気づいていない。' }],
  ['d04', '刻を喰らうもの', 4000000, 'atk', 'execute', '刻食み', { area: 'abyss', pas: ['crit', 18], d: '止まった時計の針は、すべてこれの食べ残し。' }],
  ['d05', '永劫の振り子', 12000000, 'tank', 'stun', '永劫回帰', { area: 'abyss', pas: ['def', 30], d: '右へ、左へ。終わりは来ない。' }],
  // --- 全界の頂 ---
  ['z01', '頂を目指す者', 2000, 'bal', 'strike', '一歩踏み出す', { area: 'apex', d: '雲の上にも、まだ道は続いている。' }],
  ['z02', '全界の旗手', 50000, 'atk', 'rage', '旗揚げ', { area: 'apex', pas: ['atk', 15], d: '掲げた旗の数だけ、世界がついてくる。' }],
  ['z03', '天上の審判', 900000, 'bal', 'pierce', '天秤の光', { area: 'apex', pas: ['crit', 16], d: '頂では、運さえも裁かれる。' }],
  ['z04', '全界の覇者', 8000000, 'atk', 'multi', '全界総攻撃', { area: 'apex', pas: ['atk', 28], d: 'すべての世界線が、この名前を知っている。' }],
  ['z05', '全てを連携する者', 40000000, 'bal', 'gamble', '全部連携', { area: 'apex', pas: ['coin', 40], d: 'あらゆる記録が一本の糸になる。その端を握る者。' }],

  // --- 連携（確率は旧版の100倍レア） ---
  // 重ね太鼓
  ['kt1', '太鼓デビュー', 2000, 'bal', 'multi', 'ドン・カッ', { game: 'kasane', cond: '重ね太鼓を1曲プレイする' }],
  ['kt6', '太鼓の常連', 30000, 'spd', 'multi', '百叩き', { game: 'kasane', cond: '合計100回演奏する' }],
  ['kt2', 'フルコンボの達人', 50000, 'atk', 'multi', 'フルコンボ連打', { game: 'kasane', cond: 'いずれかの譜面でフルコンボ以上' }],
  ['kt8', '戦記の勇者', 150000, 'atk', 'strike', '戦記の一撃', { game: 'kasane', cond: '戦記で敵を100体倒す' }],
  ['kt3', '段位認定者', 250000, 'tank', 'guard', '段位の構え', { game: 'kasane', cond: '段位道場でいずれかの段位に合格' }],
  ['kt9', 'フルコンボ職人', 400000, 'spd', 'multi', '十連フルコンボ', { game: 'kasane', pas: ['spd', 10], cond: '10譜面以上でフルコンボ以上' }],
  ['kt4', '全良の求道者', 600000, 'spd', 'pierce', '全良一閃', { game: 'kasane', pas: ['crit', 10], cond: 'いずれかの譜面で全良以上' }],
  ['kt7', '金の段位', 2000000, 'tank', 'counter', '金色の構え', { game: 'kasane', pas: ['def', 20], cond: 'いずれかの段位で金合格' }],
  ['kt5', '全特良の神', 8000000, 'atk', 'multi', '全特良ラッシュ', { game: 'kasane', pas: ['atk', 25], cond: 'いずれかの譜面で全特良' }],
  ['kt10', '八星の鼓手', 1000000, 'bal', 'strike', '八重の轟打', { game:'kasane', stars:8, accent:'#69f9e7', pas:['def',18], d:'八つの星が、最初の一打を待っている。' }],
  ['kt11', '九天の奏者', 2000000, 'spd', 'multi', '九天連奏', { game:'kasane', stars:9, accent:'#78beff', pas:['spd',20], d:'走る音符を追い越し、晴れた空へ響かせる。' }],
  ['kt12', '十星の雷鳴', 5000000, 'atk', 'stun', '雷鼓の波動', { game:'kasane', stars:10, accent:'#c3a0ff', pas:['crit',15], d:'ひとたび打てば、空気さえ一拍止まる。' }],
  ['kt13', '十一夜の残響', 10000000, 'bal', 'drain', '月影返し', { game:'kasane', stars:11, accent:'#ff8aad', pas:['atk',24], d:'夜を渡った残響が、奏者の力となって帰ってくる。' }],
  ['kt14', '十二天の鼓神', 30000000, 'atk', 'execute', '終曲・天地一閃', { game:'kasane', stars:12, accent:'#ffda75', pas:['atk',35], d:'一音も欠けなかった夜。十二の星が一斉に鳴る。' }],
  // 全界軌跡
  ['zk1', '軌跡の新人', 2000, 'bal', 'strike', 'はじめの一歩', { game: 'zukan', cond: '全界軌跡でガチャを1回引く' }],
  ['zk2', '引き寄せる者', 40000, 'bal', 'gamble', '天井突破', { game: 'zukan', cond: 'ガチャを累計300回引く' }],
  ['zk5', 'ガチャの化身', 300000, 'bal', 'gamble', '千連の祈り', { game: 'zukan', pas: ['coin', 10], cond: 'ガチャを累計1000回引く' }],
  ['zk3', '全界の蒐集家', 400000, 'tank', 'guard', 'コレクション防壁', { game: 'zukan', pas: ['def', 10], cond: '100種類以上のキャラを所持' }],
  ['zk6', '全界図鑑', 2500000, 'tank', 'heal', '図鑑の加護', { game: 'zukan', pas: ['regen', 4], cond: '200種類以上のキャラを所持' }],
  ['zk4', '天を衝く塔主', 3000000, 'atk', 'execute', '塔頂の一撃', { game: 'zukan', pas: ['atk', 15], cond: '塔を100階まで突破' }],
  ['zk7', '塔の頂', 12000000, 'atk', 'pierce', '天頂', { game: 'zukan', pas: ['atk', 30], cond: '塔を200階まで突破' }],
  // オリキャラ多元宇宙
  ['mv1', '多元宇宙の観測者', 2500, 'bal', 'weaken', '世界線ウォッチ', { game: 'multiverse', cond: '多元宇宙を開いて世界を記録する' }],
  ['mv2', '推し活の民', 15000, 'spd', 'rage', '推しへの声援', { game: 'multiverse', cond: '推しキャラを設定する' }],
  ['mv3', 'すごろく遊戯人', 70000, 'bal', 'gamble', 'サイコロ勝負', { game: 'multiverse', cond: 'すごろくを遊ぶ' }],
  ['mv5', '箱推し', 120000, 'spd', 'rage', '全員推し', { game: 'multiverse', cond: '推しキャラを5人以上設定する' }],
  ['mv4', '世界の年代記', 500000, 'tank', 'heal', '年代記の加護', { game: 'multiverse', pas: ['regen', 3], cond: '世界の出来事が200件以上たまる' }],
  // ぽかぽか鉄道カンパニー
  ['pk1', '新米鉄道員', 2000, 'spd', 'strike', '出発進行', { game: 'pokapoka', cond: '駅を1つ建てる' }],
  ['pk5', '駅ネットワーク', 30000, 'bal', 'multi', '乗り換え案内', { game: 'pokapoka', cond: '駅を10個建てる' }],
  ['pk2', '路線網の主', 60000, 'tank', 'guard', '複々線', { game: 'pokapoka', cond: '目標を12個達成' }],
  ['pk6', '大車両基地', 250000, 'tank', 'counter', '車両基地', { game: 'pokapoka', cond: '列車を20編成以上走らせる' }],
  ['pk3', '乗客30万人の鉄道王', 800000, 'bal', 'multi', '満員電車', { game: 'pokapoka', pas: ['coin', 15], cond: '累計乗客30万人' }],
  ['pk7', '億万長者の鉄道会社', 1500000, 'bal', 'gamble', '株主総会', { game: 'pokapoka', pas: ['coin', 25], cond: '資金10億円以上' }],
  ['pk4', '伝説の鉄道会社', 9000000, 'atk', 'pierce', 'リニア特急', { game: 'pokapoka', pas: ['spd', 20], cond: 'すべての目標を達成' }],
  ['pk8', '百万人の車掌', 12000000, 'tank', 'guard', '銀河の環状線', { game:'pokapoka', cond:'累計乗客が100万人に到達', accent:'#89e7bf', pas:['def',28] }],
  // 駅読みダッシュ
  ['ey1', '駅名ビギナー', 1500, 'bal', 'strike', '駅名コール', { game: 'ekiyomi', cond: '駅読みダッシュを1回遊ぶ' }],
  ['ey2', 'パーフェクト乗車', 25000, 'spd', 'multi', '各駅停車', { game: 'ekiyomi', cond: 'いずれかのモードで10問全問正解' }],
  ['ey3', 'ゲキムズ駅読み', 350000, 'spd', 'stun', '難読駅の呪文', { game: 'ekiyomi', cond: 'ゲキムズ以上のモードで全問正解' }],
  ['ey5', 'ヘル駅読み', 1200000, 'atk', 'burn', '地獄の駅名', { game: 'ekiyomi', pas: ['atk', 15], cond: 'ヘルで全問正解' }],
  ['ey4', 'ガチ・ゲキムズ覇者', 6000000, 'atk', 'execute', '終着駅', { game: 'ekiyomi', pas: ['crit', 15], cond: 'ガチ・ゲキムズで全問正解' }],
  ['ey6', '全駅制覇', 15000000, 'spd', 'pierce', '全線踏破', { game: 'ekiyomi', pas: ['spd', 30], cond: '全7モードで全問正解' }],
  // ZENKAI RPG
  ['rp1', '全界の冒険者', 2000, 'bal', 'strike', '冒険の一太刀', { game: 'rpg', cond: '冒険を始めてLv2になる' }],
  ['rp2', '熟練の冒険者', 80000, 'atk', 'multi', '熟練の連撃', { game: 'rpg', cond: 'Lv30に到達' }],
  ['rp3', 'ボスバスター', 150000, 'atk', 'execute', 'ボス討伐', { game: 'rpg', cond: 'ワールドボスを倒す' }],
  ['rp7', '魔物キラー', 400000, 'atk', 'multi', '千体斬り', { game: 'rpg', pas: ['atk', 10], cond: '魔物を1000体倒す' }],
  ['rp6', '多元宇宙の旅人', 600000, 'spd', 'pierce', '星渡り', { game: 'rpg', pas: ['spd', 15], cond: '60の世界線を訪れる' }],
  ['rp8', 'みんな推し', 900000, 'bal', 'heal', '着せ替え', { game: 'rpg', pas: ['regen', 3], cond: '50人のキャラで遊ぶ' }],
  ['rp4', '塔の覇者', 2000000, 'tank', 'counter', '試練の塔', { game: 'rpg', pas: ['def', 15], cond: '試練の塔30階を突破' }],
  ['rp5', 'ZENKAIの覇者', 20000000, 'atk', 'pierce', '覇者の剣', { game: 'rpg', pas: ['atk', 30], cond: 'Lv100に到達' }],
  ['rp9', '王を狩る者', 6000000, 'atk', 'rage', '五十王の闘志', { game:'rpg', cond:'ボスを累計50体撃破', accent:'#ff9172', pas:['atk',18] }],
  // Super Feather
  ['sf1', '羽ばたき初心者', 1500, 'spd', 'multi', 'ぱたぱた', { game: 'feather', cond: '1曲遊んで記録を残す' }],
  ['sf6', '羽ばたき常連', 40000, 'spd', 'rage', '大空の常連', { game: 'feather', cond: '20譜面以上で記録を残す' }],
  ['sf2', '天翔けるフルコンボ', 70000, 'spd', 'multi', 'フェザーコンボ', { game: 'feather', cond: 'いずれかの譜面でFULL COMBO' }],
  ['sf3', 'ALL PERFECT', 800000, 'spd', 'stun', 'パーフェクト・グライド', { game: 'feather', pas: ['spd', 12], cond: 'いずれかの譜面でALL PERFECT' }],
  ['sf5', '十の翼', 900000, 'spd', 'multi', '十連フェザー', { game: 'feather', pas: ['crit', 10], cond: '10譜面以上でFULL COMBO' }],
  ['sf4', 'ALL PERFECT+', 10000000, 'atk', 'pierce', '至高の羽', { game: 'feather', pas: ['crit', 20], cond: 'いずれかの譜面でALL PERFECT+' }],
  ['sf7', '白羽の指揮者', 7500000, 'spd', 'pierce', '白翼光線', { game:'feather', cond:'5譜面でAP以上を達成', accent:'#85dbff', pas:['crit',14] }],
  // 全界軌跡AT
  ['at1', '軌跡の継承者', 2000, 'bal', 'strike', '継承の一撃', { game: 'at', cond: '全界軌跡ATを始める' }],
  ['at2', 'ステージ踏破者', 70000, 'bal', 'multi', '踏破の連撃', { game: 'at', cond: '20ステージをクリア' }],
  ['at6', '軌跡の祈り手', 150000, 'bal', 'gamble', '虹の祈り', { game: 'at', cond: 'ガチャを累計300回引く' }],
  ['at5', '仲間30人', 200000, 'tank', 'guard', '仲間の盾', { game: 'at', cond: '30人以上のキャラを仲間にする' }],
  ['at3', 'ハード制覇者', 600000, 'atk', 'weaken', 'ハードモード', { game: 'at', pas: ['atk', 10], cond: 'ハードで15ステージをクリア' }],
  ['at4', '軌跡の極致', 5000000, 'tank', 'heal', '軌跡の極光', { game: 'at', pas: ['regen', 5], cond: 'ハードで★3を30ステージ' }],
  // オリキャラ不思議のダンジョン
  ['dg1', '探検隊見習い', 2000, 'bal', 'strike', 'たいあたり', { game: 'dungeon', cond: '探検隊を結成する' }],
  ['dg2', '森の踏破者', 30000, 'spd', 'multi', 'ささやきの連撃', { game: 'dungeon', cond: 'ささやきの森をクリア' }],
  ['dg6', '大所帯の探検隊', 250000, 'tank', 'guard', '隊列', { game: 'dungeon', cond: '仲間を20人以上集める' }],
  ['dg3', '深淵の探検家', 500000, 'tank', 'drain', '深海の圧', { game: 'dungeon', pas: ['regen', 3], cond: '深淵の海溝をクリア' }],
  ['dg7', '熟練探検家', 700000, 'bal', 'multi', '踏破の記録', { game: 'dungeon', pas: ['crit', 8], cond: 'ダンジョンを50回クリア' }],
  ['dg4', 'ガチ勢探検家', 2500000, 'atk', 'burn', 'ガチの炎', { game: 'dungeon', pas: ['atk', 15], cond: 'Lv6難易度でいずれかのダンジョンをクリア' }],
  ['dg5', '全界の果てを見た者', 7000000, 'bal', 'pierce', '果ての光', { game: 'dungeon', pas: ['crit', 15], cond: '全界の果てをクリア' }],
  ['dg8', '迷宮の道しるべ', 8000000, 'bal', 'heal', '帰還の灯火', { game:'dungeon', cond:'ダンジョンを累計100回クリア', accent:'#c593ff', pas:['regen',5] }],
  // C組ガチャ
  ['cc1', 'C組の新入生', 1500, 'bal', 'gamble', '入学ガチャ', { game: 'cclass', cond: 'C組ガチャを1回引く' }],
  ['cc2', 'C組の常連', 50000, 'bal', 'multi', '十連', { game: 'cclass', cond: '累計200回引く' }],
  ['cc3', '名前当て名人', 200000, 'spd', 'pierce', '名前当て', { game: 'cclass', cond: '名前当てで記録を残す' }],
  ['cc4', 'C組名簿マスター', 500000, 'tank', 'guard', '学級名簿', { game: 'cclass', pas: ['coin', 10], cond: '100種類以上のカードを所持' }],
  ['cc5', 'C組ガチャ廃人', 900000, 'bal', 'gamble', '千連', { game: 'cclass', pas: ['coin', 15], cond: '累計1000回引く' }],
  ['cc6', 'C組完全名簿', 3000000, 'tank', 'counter', '卒業アルバム', { game: 'cclass', pas: ['def', 20], cond: '200種類以上のカードを所持' }],
  // オリキャラ頂上クイズ（連携コード）
  ['qz1', 'クイズ挑戦者', 2000, 'bal', 'strike', '早押し', { game: 'quiz', cond: 'クイズに1回挑戦する' }],
  ['qz3', '壱の突破者', 20000, 'bal', 'multi', '連続正解', { game: 'quiz', cond: 'コース壱をクリア' }],
  ['qz6', 'クイズ常連', 60000, 'spd', 'rage', '早押しの勘', { game: 'quiz', cond: '30回挑戦する' }],
  ['qz4', '参の突破者', 120000, 'spd', 'stun', '引っかけ問題', { game: 'quiz', cond: 'コース参をクリア' }],
  ['qz5', '陸の突破者', 400000, 'atk', 'weaken', '踏み込んだ問題', { game: 'quiz', pas: ['crit', 8], cond: 'コース陸をクリア' }],
  ['qz2', '頂上の賢者', 1000000, 'bal', 'stun', '頂上問題', { game: 'quiz', pas: ['crit', 12], cond: '最終コース捌をクリア' }],
  // 全界アリーナ（連携コード）
  ['ar1', 'アリーナ初陣', 2000, 'atk', 'strike', '初陣', { game: 'arena', cond: 'アリーナで1回戦う' }],
  ['ar3', 'アリーナ常連', 80000, 'atk', 'multi', '百勝の拳', { game: 'arena', cond: '累計100勝' }],
  ['ar5', 'アリーナのガチャ師', 100000, 'bal', 'gamble', '召喚陣', { game: 'arena', cond: 'ガチャを累計300回引く' }],
  ['ar4', 'ボスハンター', 150000, 'atk', 'execute', 'ボス狩り', { game: 'arena', cond: 'ボスを20体倒す' }],
  ['ar6', 'アリーナの塔主', 600000, 'tank', 'counter', '塔の守り', { game: 'arena', pas: ['def', 12], cond: '塔で30階に到達' }],
  ['ar2', 'アリーナ王者', 1500000, 'atk', 'execute', '王者の拳', { game: 'arena', pas: ['atk', 15], cond: 'すべてのステージをクリア' }],
  // プチプラ武器ランク（Lencie専用・連携コード）
  ['pp1', 'プチプラ鑑定士', 5000, 'bal', 'weaken', 'プチプラ鑑定', { game: 'petit', only: ['Lencie'], cond: 'プチプラ武器ランクを開く' }],
  ['pp3', '武器コレクター', 200000, 'atk', 'multi', '武器庫', { game: 'petit', only: ['Lencie'], cond: '武器を30個以上所持' }],
  ['pp2', '武器ランクの支配者', 2000000, 'atk', 'pierce', 'ランク外の一撃', { game: 'petit', only: ['Lencie'], pas: ['atk', 20], cond: '武器の8割以上を所持' }],
  ['pp4', '夢追う星詠み', 10000000, 'atk', 'multi', '群星のパレード', { game:'petit', only:['Lencie'], cond:'夢追う群星のステッキ（完全体）を所持', accent:'#ffb5e6', pas:['crit',18], d:'完成したステッキをひと振り。小さな星たちが銀河を描く。' }],
  // 封印級（1/1億〜）。解放条件は seal に書く（いくつ以上満たせばよいか＋条件の一覧）
  ['sx1', '儚き天界の姫', 100000000, 'atk', 'hate', '魂のハテ', { game:'kasane', accent:'#ffc8ec', pas:['regen',8],
    seal:{ need:2, of:[
      { title:'pp4', label:'称号「夢追う星詠み」を入手' },
      { chart:'n:lencie - news::Oni', label:'重ね太鼓「フィレイシェーNEWS」（おに）を全良' },
      { chart:'u:yume_ak - 恋月星::Oni', label:'重ね太鼓「恋月星」（おに）を全良' },
      { chart:'editor:0804f6bc-5e70-4dc0-a93b-30d6e8bec293::おに', label:'重ね太鼓「ミルキキシェー★」（おに）を全良' },
    ] },
    d:'天の果てから舞い降りた、触れれば消えてしまいそうな姫。その祈りは光の刃となって、四方の闇を切り払う。' }],
  // オリキャラTCG（連携コード）
  ['tc1', 'デュエリスト', 2000, 'bal', 'gamble', 'ドロー！', { game: 'tcg', cond: 'TCGで1回対戦する' }],
  ['tc3', 'パック開封師', 60000, 'bal', 'gamble', '開封の儀', { game: 'tcg', cond: 'パックを50個開ける' }],
  ['tc4', 'カードコレクター', 300000, 'tank', 'guard', 'バインダー', { game: 'tcg', pas: ['def', 10], cond: '100種類以上のカードを所持' }],
  ['tc5', 'デュエル皆勤', 500000, 'spd', 'rage', '皆勤賞', { game: 'tcg', cond: '100回対戦する' }],
  ['tc2', 'TCGの覇者', 1200000, 'bal', 'multi', 'ターンエンド無し', { game: 'tcg', pas: ['crit', 10], cond: '累計50勝' }],
  // 四次元大富豪（連携コード）
  ['df1', '大富豪見習い', 2000, 'bal', 'gamble', '革命？', { game: 'daifugo', cond: '大富豪を1回遊ぶ（これからカウント）' }],
  ['df3', '初あがり', 20000, 'spd', 'strike', 'あがり', { game: 'daifugo', cond: '1回勝つ' }],
  ['df4', '時間崩壊の目撃者', 200000, 'bal', 'weaken', '時間崩壊', { game: 'daifugo', cond: '時間崩壊が起きた試合を最後まで遊ぶ' }],
  ['df2', '四次元の大富豪', 1500000, 'tank', 'counter', '四次元革命', { game: 'daifugo', pas: ['coin', 20], cond: '10回勝つ' }],
  // 星陽駅名タイピング（連携コード）
  ['tp1', 'タイピング入門', 1500, 'spd', 'multi', 'タタタッ', { game: 'typing', cond: '1回遊ぶ（これからカウント）' }],
  ['tp4', 'タイピング常連', 80000, 'spd', 'rage', '毎日打鍵', { game: 'typing', cond: '50回遊ぶ' }],
  ['tp3', 'A級運転士', 150000, 'spd', 'multi', '定刻運行', { game: 'typing', cond: 'ランクAを取る' }],
  ['tp2', '駅名タイピング神', 1200000, 'spd', 'multi', '神速タイピング', { game: 'typing', pas: ['spd', 15], cond: 'ランクSを取る' }],
  // ===== v1.7 追加の称号 =====
  // 基本（どのエリアでも出る）
  ['b31', '寝ぐせ', 7, 'bal', 'strike', '寝ぐせアタック', {}],
  ['b32', '道草', 10, 'spd', 'multi', '寄り道', {}],
  ['b33', '小さな勇気', 20, 'bal', 'guard', '一歩前へ', {}],
  ['b34', '口笛吹き', 40, 'spd', 'multi', 'ピューイ', {}],
  ['b35', '昼寝の達人', 100, 'tank', 'heal', 'ひなたぼっこ', {}],
  ['b36', '流れ星を見た', 160, 'spd', 'pierce', '願いの一筋', {}],
  ['b37', '雨上がりの虹', 300, 'bal', 'heal', '七色の雫', {}],
  ['b38', '四つ葉探し', 640, 'bal', 'gamble', '幸運の葉', {}],
  ['b39', '夜更かしの王', 1500, 'atk', 'rage', '深夜テンション', {}],
  ['b40', '蒼い焔', 4000, 'atk', 'burn', '蒼炎', {}],
  ['b41', '月下の剣士', 12000, 'atk', 'strike', '月影斬り', {}],
  ['b42', '黄金の羅針盤', 24000, 'bal', 'multi', '指し示す光', { pas: ['coin', 5] }],
  ['b43', '星を継ぐ者', 100000, 'atk', 'pierce', '継承の光', { pas: ['crit', 6] }],
  ['b44', '黎明の騎士', 180000, 'tank', 'guard', '夜明けの盾', { pas: ['def', 8] }],
  ['b45', '虹の果ての住人', 350000, 'spd', 'multi', '虹渡り', { pas: ['spd', 10] }],
  ['b46', '運命を編む者', 2000000, 'bal', 'gamble', '運命の糸', { pas: ['coin', 15] }],
  ['b47', '無限の旅人', 4000000, 'spd', 'execute', '果てなき一歩', { pas: ['spd', 12] }],
  ['b48', '時を止める者', 15000000, 'atk', 'stun', '時間停止', { pas: ['crit', 12] }],
  ['b49', '全てを照らす光', 25000000, 'bal', 'drain', '万象の灯', { pas: ['regen', 6] }],
  ['b50', '星海の覇王', 60000000, 'atk', 'strike', '覇王の一閃', { pas: ['atk', 18] }],
  // エリア限定
  ['g01', '草むらの冒険者', 30, 'bal', 'strike', '草刈り', { area: 'grass' }],
  ['g02', '風の通り道', 700, 'spd', 'multi', 'そよ風', { area: 'grass' }],
  ['g03', '草原の守り神', 15000, 'tank', 'guard', '若葉の盾', { area: 'grass' }],
  ['g04', '緑竜の加護', 600000, 'tank', 'counter', '竜鱗', { area: 'grass', pas: ['def', 10] }],
  ['s05', '時刻表マニア', 150, 'spd', 'multi', 'ダイヤ改正', { area: 'station' }],
  ['s06', '終電の住人', 7000, 'spd', 'execute', '駆け込み乗車', { area: 'station' }],
  ['s07', '星陽の車掌長', 2500000, 'bal', 'stun', '発車ベル', { area: 'station', pas: ['spd', 12] }],
  ['r05', '裂け目の観測者', 250, 'bal', 'pierce', '観測の眼', { area: 'rift' }],
  ['r06', '次元の迷子', 12000, 'spd', 'gamble', 'どこかへワープ', { area: 'rift' }],
  ['r07', '狭間の調律師', 1800000, 'bal', 'weaken', '不協和音', { area: 'rift', pas: ['crit', 10] }],
  ['h05', '太鼓の音を聞く者', 400, 'bal', 'stun', 'ドン', { area: 'shrine' }],
  ['h06', '神楽の舞手', 30000, 'spd', 'multi', '神楽舞', { area: 'shrine' }],
  ['h07', '神殿の守り人', 2200000, 'tank', 'guard', '結界', { area: 'shrine', pas: ['def', 14] }],
  ['v05', '虚ろな瞳', 2500, 'atk', 'weaken', '虚ろな視線', { area: 'void' }],
  ['v06', '虚空の放浪者', 150000, 'spd', 'execute', '虚無の足音', { area: 'void' }],
  ['v07', '無を抱く者', 9000000, 'atk', 'drain', '無の抱擁', { area: 'void', pas: ['regen', 5] }],
  ['n06', '星屑拾い', 3000, 'bal', 'multi', 'きらきら', { area: 'nebula' }],
  ['n07', '星雲の歌姫', 60000, 'bal', 'heal', '星の子守唄', { area: 'nebula' }],
  ['n08', '銀河の夜明け', 3500000, 'atk', 'pierce', '銀河光線', { area: 'nebula', pas: ['atk', 12] }],
  ['d06', '錆びた歯車', 5000, 'tank', 'counter', 'ギシギシ', { area: 'abyss' }],
  ['d07', '時計塔の亡霊', 200000, 'spd', 'weaken', '止まった時', { area: 'abyss' }],
  ['d08', '止まらぬ時計', 7000000, 'spd', 'rage', '秒針加速', { area: 'abyss', pas: ['spd', 15] }],
  ['z06', '頂の風', 8000, 'spd', 'multi', '吹きおろし', { area: 'apex' }],
  ['z07', '天上の旗', 300000, 'bal', 'rage', '旗印', { area: 'apex', pas: ['atk', 8] }],
  ['z08', '全界の頂点', 20000000, 'atk', 'execute', '頂点の一撃', { area: 'apex', pas: ['atk', 16] }],
  // ===== v1.10 追加の称号 =====
  // 基本（どのエリアでも出る）
  ['b51', 'くしゃみ', 2, 'bal', 'stun', 'へっくしょん', { d: '止めようとすると、余計に出る。' }],
  ['b52', '鼻歌まじり', 3, 'spd', 'multi', 'ふんふん', { d: '機嫌がいい日は、何でもうまくいく。' }],
  ['b53', '傘を忘れた人', 5, 'bal', 'guard', '鞄で雨よけ', { d: '天気予報は見ていた。' }],
  ['b54', '二度見', 9, 'spd', 'pierce', '振り返りざま', { d: '今の、なに？' }],
  ['b55', '自販機の当たり', 14, 'bal', 'gamble', 'もう一本', { pas: ['coin', 3], d: 'ピピピピ……当たり！' }],
  ['b56', '朝練帰り', 22, 'atk', 'strike', '素振り百回', { d: '眠いけど、強くなった気がする。' }],
  ['b57', '路地裏の猫使い', 36, 'spd', 'multi', 'にゃんこ隊', { d: '猫に好かれる才能がある。' }],
  ['b58', '図書室の主', 55, 'tank', 'weaken', '静かにしてください', { d: 'あの席はいつも空いていない。' }],
  ['b59', '流しの吟遊詩人', 90, 'bal', 'heal', '旅の歌', { d: '歌えば、少し元気が出る。' }],
  ['b60', '真夜中の散歩者', 180, 'spd', 'execute', '月明かりの足取り', { d: '街灯の数だけ、物語がある。' }],
  ['b61', '琥珀の瞳', 350, 'bal', 'drain', '琥珀の眼差し', { d: '見つめられると、時間が溶ける。' }],
  ['b62', '銀の鍵', 600, 'bal', 'counter', '開かずの扉', { d: 'どの扉の鍵なのかは、まだ分からない。' }],
  ['b63', '雪解けの剣士', 2500, 'atk', 'multi', '春一番', { pas: ['atk', 6], d: '凍った刃が、春に溶けて鋭くなった。' }],
  ['b64', '灯台守', 6000, 'tank', 'guard', '導きの灯', { pas: ['def', 8], d: '迷った船を、今夜も待っている。' }],
  ['b65', '星読みの魔女', 20000, 'bal', 'burn', '星火', { pas: ['crit', 8], d: '星の並びで、明日の天気と運命を占う。' }],
  ['b66', '千年樹の守り手', 45000, 'tank', 'heal', '千年の木漏れ日', { pas: ['regen', 4], d: '千年分の年輪が、傷を癒やす。' }],
  ['b67', '暁の旗手', 140000, 'atk', 'rage', '夜明けの号令', { pas: ['atk', 10], d: 'この旗が見えたら、朝が来る。' }],
  ['b68', '万華鏡の主', 700000, 'bal', 'gamble', '万華の煌めき', { pas: ['coin', 12], d: '回すたびに、違う世界が見える。' }],
  ['b69', '天秤を傾ける者', 3000000, 'bal', 'weaken', '傾く天秤', { pas: ['crit', 10], d: '運命の天秤に、そっと指を乗せた。' }],
  ['b70', '億光年の約束', 30000000, 'spd', 'pierce', '億光年の光', { pas: ['spd', 16], d: 'その光が届く頃、約束は果たされる。' }],
  // エリア限定
  ['g05', 'てんとう虫の友達', 12, 'bal', 'heal', '葉っぱの上で', { area: 'grass', d: '七つの星を背負った、小さな友達。' }],
  ['g06', 'スライム使い', 90, 'tank', 'counter', 'ぷるぷるボディ', { area: 'grass', d: '最初の仲間は、いつだってスライム。' }],
  ['g07', '若葉の騎士', 4000, 'atk', 'strike', '新緑斬り', { area: 'grass', pas: ['atk', 6] }],
  ['g08', '草原を渡る竜', 2500000, 'spd', 'burn', '翠竜の息吹', { area: 'grass', pas: ['spd', 12], d: '草原の主の、さらに古い祖先。' }],
  ['s08', '各駅停車', 20, 'bal', 'guard', '次は〜', { area: 'station' }],
  ['s09', '乗り換え名人', 900, 'spd', 'multi', '最短ルート', { area: 'station' }],
  ['s10', '鉄道写真家', 20000, 'bal', 'pierce', '流し撮り', { area: 'station', pas: ['crit', 6] }],
  ['s11', '星陽の運行指令', 400000, 'tank', 'stun', '運転見合わせ', { area: 'station', pas: ['def', 10] }],
  ['s12', '銀河の終着駅', 12000000, 'atk', 'execute', '終点です', { area: 'station', pas: ['atk', 15], d: 'この先には、もう線路がない。' }],
  ['r08', '世界線の落とし物', 30, 'bal', 'gamble', '拾った可能性', { area: 'rift' }],
  ['r09', 'もう一人の自分', 1600, 'bal', 'drain', '鏡写しの一撃', { area: 'rift' }],
  ['r10', '分岐点の門番', 45000, 'tank', 'counter', '通行止め', { area: 'rift', pas: ['def', 8] }],
  ['r11', '因果を断つ者', 700000, 'atk', 'execute', '因果断ち', { area: 'rift', pas: ['crit', 12] }],
  ['r12', '全界線の観測者', 14000000, 'bal', 'pierce', '全線観測', { area: 'rift', pas: ['crit', 14], d: 'すべての世界線を、同時に見ている。' }],
  ['h08', '撥を持つ子', 50, 'spd', 'multi', 'ドンカッ', { area: 'shrine' }],
  ['h09', '祭囃子', 2200, 'bal', 'rage', 'お囃子', { area: 'shrine' }],
  ['h10', '雷鼓の継承者', 60000, 'atk', 'stun', '雷鼓', { area: 'shrine', pas: ['atk', 8] }],
  ['h11', '千本鳥居の先', 900000, 'spd', 'pierce', '鳥居くぐり', { area: 'shrine', pas: ['spd', 12] }],
  ['h12', '轟く神鳴り', 18000000, 'atk', 'strike', '神鳴り', { area: 'shrine', pas: ['atk', 16], d: '雷神さえ、この一打には耳をふさいだ。' }],
  ['v08', '虚空の砂粒', 150, 'bal', 'weaken', 'さらさら', { area: 'void' }],
  ['v09', '名前を失った騎士', 15000, 'tank', 'guard', '名もなき盾', { area: 'void', pas: ['def', 10] }],
  ['v10', '空白の書', 90000, 'bal', 'drain', '白紙の頁', { area: 'void' }],
  ['v11', '虚無の皇帝', 5000000, 'atk', 'execute', '虚無の勅命', { area: 'void', pas: ['atk', 18] }],
  ['n09', 'ほうき星の尾', 1200, 'spd', 'multi', '尾を引く光', { area: 'nebula' }],
  ['n10', '星図の書き手', 40000, 'bal', 'pierce', '星図', { area: 'nebula', pas: ['crit', 8] }],
  ['n11', '超新星', 800000, 'atk', 'burn', '超新星爆発', { area: 'nebula', pas: ['atk', 14] }],
  ['n12', '星雲の揺りかご', 22000000, 'tank', 'heal', '星の誕生', { area: 'nebula', pas: ['regen', 7], d: 'ここで、新しい星が眠っている。' }],
  ['d09', '油差し', 2000, 'bal', 'heal', 'ギアオイル', { area: 'abyss' }],
  ['d10', '振り子の騎士', 70000, 'tank', 'counter', '往復の盾', { area: 'abyss', pas: ['def', 10] }],
  ['d11', '時の番人', 1600000, 'bal', 'stun', '時間停止', { area: 'abyss', pas: ['crit', 12] }],
  ['d12', '深淵の時計職人', 30000000, 'bal', 'weaken', '時を刻む手', { area: 'abyss', pas: ['spd', 18], d: '塔の時計は、すべてこの人が作った。' }],
  ['z09', '雲を踏む者', 5000, 'spd', 'multi', '雲渡り', { area: 'apex' }],
  ['z10', '黄金の獅子', 150000, 'atk', 'rage', '獅子吼', { area: 'apex', pas: ['atk', 10] }],
  ['z11', '天上の楽団', 3000000, 'bal', 'heal', '天上の調べ', { area: 'apex', pas: ['regen', 6] }],
  ['m01', 'まどろみ', 80, 'bal', 'heal', 'うたた寝', { area: 'dream', d: 'ここは、眠る前のいちばん気持ちいい時間。' }],
  ['m02', '夢見る旅人', 1500, 'spd', 'multi', '夢渡り', { area: 'dream' }],
  ['m03', '羊を数える者', 6000, 'tank', 'stun', '九百九十九匹目', { area: 'dream', d: 'あと一匹で、眠れる気がする。' }],
  ['m04', '白昼夢の住人', 40000, 'bal', 'gamble', '白昼夢', { area: 'dream', pas: ['coin', 8] }],
  ['m05', '明晰夢の使い手', 250000, 'atk', 'pierce', '夢の書き換え', { area: 'dream', pas: ['crit', 12], d: '夢だと気づいた瞬間、なんでもできる。' }],
  ['m06', '悪夢を祓う者', 1200000, 'atk', 'execute', '夢祓い', { area: 'dream', pas: ['atk', 16] }],
  ['m07', '走馬灯の記録者', 5000000, 'bal', 'drain', '走馬灯', { area: 'dream', pas: ['regen', 7], d: 'これまでの冒険が、ぜんぶ一瞬で流れていく。' }],
  ['m08', '夢幻の旅人', 16000000, 'spd', 'multi', '幻想の足音', { area: 'dream', pas: ['spd', 18] }],
  ['m09', 'ソムニアの寵愛', 45000000, 'tank', 'guard', '眠りの帳', { area: 'dream', pas: ['def', 28], d: '夢幻の主に、いちばん愛された者。' }],
  ['m10', '夢と現の境界', 80000000, 'bal', 'weaken', '境界の揺らぎ', { area: 'dream', pas: ['crit', 18], d: 'どちらが夢で、どちらが現か。もう誰にも分からない。' }],
  ['z12', '全界の王冠', 50000000, 'tank', 'guard', '王の守り', { area: 'apex', pas: ['def', 30], d: '全界の王・オムニスが、かつて被っていた冠。' }],
  // ===== v1.14 追加の称号 =====
  // 基本（どのエリアでも出る）
  ['b71', 'あくび', 2, 'tank', 'heal', 'ふわぁ', { d: 'うつる。' }],
  ['b72', '忘れ物名人', 4, 'bal', 'gamble', 'あ、家に', { d: '今日は何を忘れたでしょう。' }],
  ['b73', 'おやつ係', 6, 'bal', 'heal', '分けっこ', { d: 'みんなの分、ちゃんとある。' }],
  ['b74', '日向ぼっこの猫', 11, 'spd', 'counter', '猫パンチ', { d: '邪魔をすると、ひっかく。' }],
  ['b75', '紙飛行機', 18, 'spd', 'pierce', 'よく飛ぶ一機', { d: '折り方には、こだわりがある。' }],
  ['b76', '早弁', 28, 'atk', 'rage', '二時間目の握り飯', { d: '昼休みには、もう何もない。' }],
  ['b77', '虫取り少年', 50, 'spd', 'multi', '網さばき', { d: '夏休みの主役。' }],
  ['b78', '星座早見盤', 110, 'bal', 'pierce', '今夜の星', { d: '回すと、今日の空が分かる。' }],
  ['b79', '秘密基地の主', 230, 'tank', 'guard', '段ボールの砦', { d: '合言葉を知らないと入れない。' }],
  ['b80', '夕焼け番長', 480, 'atk', 'strike', '夕日の拳', { d: '河原で、決着をつけよう。' }],
  ['b81', '花火職人', 1800, 'bal', 'burn', '尺玉', { pas: ['atk', 5], d: '夜空に、一瞬だけの花を咲かせる。' }],
  ['b82', '流浪の料理人', 9000, 'tank', 'heal', '旅のまかない', { pas: ['regen', 3], d: 'どこでも、あり合わせで最高の一皿。' }],
  ['b83', '天気を当てる人', 70000, 'spd', 'stun', '降水確率100%', { pas: ['spd', 8], d: '外れたことは、一度もない。' }],
  ['b84', '運命の分岐点', 1500000, 'bal', 'gamble', '分かれ道', { pas: ['coin', 14], d: 'ここで選んだ道が、すべてを変える。' }],
  ['b85', '永遠の放課後', 40000000, 'spd', 'multi', '終わらない夕焼け', { pas: ['spd', 17], d: 'チャイムは、もう鳴らない。' }],
  // エリア限定
  ['g09', 'たんぽぽの綿毛', 45, 'spd', 'multi', 'ふわり', { area: 'grass' }],
  ['g10', '草原の吟遊詩人', 120000, 'bal', 'heal', '草笛の歌', { area: 'grass', pas: ['regen', 4] }],
  ['s13', '忘れ物センター', 600, 'tank', 'guard', 'お預かりします', { area: 'station' }],
  ['s14', '寝台特急の旅人', 220000, 'spd', 'pierce', '夜行列車', { area: 'station', pas: ['spd', 10] }],
  ['r13', '鏡の向こう側', 3500, 'bal', 'counter', '反転世界', { area: 'rift' }],
  ['r14', '世界線の編纂者', 3500000, 'bal', 'weaken', '世界線編纂', { area: 'rift', pas: ['crit', 12] }],
  ['h13', '盆踊りの輪', 800, 'bal', 'multi', 'よさよさ', { area: 'shrine' }],
  ['h14', '太鼓の神', 8000000, 'atk', 'stun', '神の一打', { area: 'shrine', pas: ['atk', 14] }],
  ['v12', '空っぽの器', 9000, 'tank', 'drain', '満たされぬ渇き', { area: 'void' }],
  ['v13', '虚空に響く声', 1800000, 'bal', 'stun', '残響', { area: 'void', pas: ['crit', 12] }],
  ['n13', '星の欠片集め', 15000, 'bal', 'gamble', '流れ星拾い', { area: 'nebula', pas: ['coin', 6] }],
  ['n14', '銀河を渡る鯨', 10000000, 'tank', 'heal', '星の潮吹き', { area: 'nebula', pas: ['regen', 7] }],
  ['d13', '止まった時刻', 25000, 'bal', 'stun', '午前零時', { area: 'abyss' }],
  ['d14', '時を巻き戻す者', 9500000, 'spd', 'drain', '巻き戻し', { area: 'abyss', pas: ['regen', 6] }],
  ['z13', '天上の庭師', 60000, 'bal', 'heal', '天の剪定', { area: 'apex' }],
  ['z14', '全界を見届ける者', 12000000, 'bal', 'pierce', '見届けの眼', { area: 'apex', pas: ['crit', 14] }],
  ['m11', '夢の続き', 400, 'bal', 'heal', 'もう一度眠る', { area: 'dream' }],
  ['m12', '目覚まし時計の敵', 600000, 'atk', 'execute', 'スヌーズ', { area: 'dream', pas: ['atk', 12], d: 'あと5分を、何度でも勝ち取る。' }],
  // ===== 期間限定イベントの称号（期間中だけ、どのエリアでも出る） =====
  ['x01', 'サンタの見習い', 30, 'bal', 'heal', 'プレゼント配り', { event: 'xmas', d: '今年はじめて、ソリに乗せてもらえた。' }],
  ['x02', 'トナカイの赤い鼻', 300, 'spd', 'pierce', '赤い光', { event: 'xmas', d: '霧の夜ほど、よく光る。' }],
  ['x03', '雪だるま職人', 2000, 'tank', 'guard', '雪玉の壁', { event: 'xmas' }],
  ['x04', 'ツリーのてっぺんの星', 15000, 'bal', 'multi', '星の飾り', { event: 'xmas', pas: ['coin', 6] }],
  ['x05', '聖夜の鐘', 120000, 'bal', 'stun', 'ジングルベル', { event: 'xmas', pas: ['regen', 5] }],
  ['x06', '真夜中のサンタクロース', 1500000, 'spd', 'gamble', '煙突の向こう', { event: 'xmas', pas: ['coin', 15], d: '寝ている間に、そっと来る。' }],
  ['x07', '雪の結晶の王', 9000000, 'tank', 'weaken', '六花の呪い', { event: 'xmas', pas: ['def', 22] }],
  ['x08', '聖夜の奇跡', 50000000, 'bal', 'heal', '聖夜の奇跡', { event: 'xmas', pas: ['regen', 8], d: '一年に一度だけ、本当に起きる。' }],
  ['y01', 'お年玉', 20, 'bal', 'gamble', 'ぽち袋', { event: 'newyear', pas: ['coin', 3] }],
  ['y02', '初日の出', 250, 'atk', 'pierce', 'ご来光', { event: 'newyear', d: '寒いけど、見に来てよかった。' }],
  ['y03', 'おみくじ大吉', 1800, 'bal', 'gamble', '大吉', { event: 'newyear', pas: ['coin', 5] }],
  ['y04', '鏡餅', 12000, 'tank', 'guard', '二段重ね', { event: 'newyear', pas: ['def', 8] }],
  ['y05', '獅子舞', 100000, 'atk', 'rage', '獅子の舞', { event: 'newyear', pas: ['atk', 8], d: '頭をかまれると、一年元気でいられる。' }],
  ['y06', '門松の守り', 800000, 'tank', 'counter', '竹の守り', { event: 'newyear', pas: ['def', 14] }],
  ['y07', '初夢の一富士', 6000000, 'bal', 'pierce', '一富士二鷹三茄子', { event: 'newyear', pas: ['crit', 14] }],
  ['y08', '新春の年神', 40000000, 'bal', 'drain', '年神の恵み', { event: 'newyear', pas: ['regen', 7], d: '新しい年を連れてくる神さま。' }],
  // ===== ごほうびの称号（ロールでは出ない。条件を満たすと1枚もらえる） =====
  ['tw1', '二十階の窓辺', 50000, 'atk', 'strike', '一段飛ばし', { reward: { tower: 20 }, pas: ['atk', 8], d: '20階の窓から、広場の噴水が見えた。' }],
  ['tw2', '塔の征服者', 500000, 'tank', 'guard', '踊り場の守り', { reward: { tower: 40 }, pas: ['def', 12] }],
  ['tw3', '天を衝く者', 5000000, 'spd', 'pierce', '天衝', { reward: { tower: 60 }, pas: ['spd', 15], d: 'ここから先は、雲の上。' }],
  ['tw4', '塔の主', 30000000, 'atk', 'execute', '頂上の一撃', { reward: { tower: 80 }, pas: ['atk', 18] }],
  ['tw5', '無限回廊の覇者', 90000000, 'bal', 'drain', '無限回廊', { reward: { tower: 100 }, pas: ['crit', 18], d: '百階の扉の先にも、まだ階段は続いていた。' }],
  ['bk1', '草原の狩人', 20000, 'spd', 'multi', '草原狩り', { reward: { beast: 'grass', name: 'はじまりの草原' }, pas: ['atk', 6] }],
  ['bk2', '終着駅の守り手', 60000, 'tank', 'guard', '安全確認', { reward: { beast: 'station', name: '星陽ターミナル' }, pas: ['def', 8] }],
  ['bk3', '狭間の狩人', 150000, 'bal', 'pierce', '次元狩り', { reward: { beast: 'rift', name: '全界の狭間' }, pas: ['crit', 8] }],
  ['bk4', '神殿の狩人', 400000, 'atk', 'stun', '鬼退治', { reward: { beast: 'shrine', name: '太鼓の神殿' }, pas: ['atk', 10] }],
  ['bk5', '虚空の狩人', 1000000, 'spd', 'execute', '虚無狩り', { reward: { beast: 'void', name: '虚空' }, pas: ['spd', 12] }],
  ['bk6', '星雲の狩人', 2500000, 'bal', 'multi', '星狩り', { reward: { beast: 'nebula', name: '星雲の回廊' }, pas: ['crit', 12] }],
  ['bk7', '時計塔の狩人', 6000000, 'tank', 'counter', '時狩り', { reward: { beast: 'abyss', name: '深淵の時計塔' }, pas: ['def', 16] }],
  ['bk8', '頂の狩人', 15000000, 'atk', 'rage', '頂狩り', { reward: { beast: 'apex', name: '全界の頂' }, pas: ['atk', 16] }],
  ['bk9', '夢幻の狩人', 40000000, 'bal', 'drain', '夢狩り', { reward: { beast: 'dream', name: '夢幻の彼方' }, pas: ['regen', 7], d: '夢の中の魔物まで、すべて狩り尽くした。' }],
  // 連携（ローカルのゲーム）
  ['kt15', '擦り切れた撥', 100000, 'bal', 'multi', '連打', { game: 'kasane', cond: '500回演奏する' }],
  ['kt16', 'つなぎの名手', 900000, 'spd', 'multi', 'つなぐ一打', { game: 'kasane', pas: ['crit', 8], cond: 'フルコンボ以上を50譜面' }],
  ['kt17', '全良コレクター', 1500000, 'atk', 'pierce', '良の連なり', { game: 'kasane', pas: ['crit', 10], cond: '全良以上を10譜面' }],
  ['kt19', '戦記の英雄', 3000000, 'atk', 'strike', '戦記の一撃', { game: 'kasane', pas: ['atk', 12], cond: '戦記で1000体倒す' }],
  ['kt18', '良の極み', 6000000, 'atk', 'execute', '求道', { game: 'kasane', pas: ['atk', 15], cond: '全良以上を30譜面' }],
  ['zk8', '図鑑めくり', 100000, 'bal', 'guard', 'ページをめくる', { game: 'zukan', cond: '50種類以上を所持' }],
  ['zk9', '塔の中腹', 200000, 'tank', 'counter', '中腹の構え', { game: 'zukan', cond: '塔で50階に到達' }],
  ['zk10', 'ガチャの申し子', 5000000, 'bal', 'gamble', '三千連', { game: 'zukan', pas: ['coin', 15], cond: 'ガチャを累計3000回引く' }],
  ['mv6', '推しの多い人', 40000, 'bal', 'heal', '推し活', { game: 'multiverse', cond: '推しを3人登録' }],
  ['mv7', '世界線の記録者', 90000, 'bal', 'multi', '記録', { game: 'multiverse', cond: '出来事を50件ためる' }],
  ['mv8', '多元宇宙の語り部', 3000000, 'bal', 'drain', '語り継ぐ', { game: 'multiverse', pas: ['regen', 5], cond: '出来事を1000件ためる' }],
  ['pk11', '十万人の駅長', 200000, 'bal', 'multi', '満員電車', { game: 'pokapoka', cond: '累計乗客10万人' }],
  ['pk12', '億万長者の社長', 400000, 'bal', 'gamble', '大型投資', { game: 'pokapoka', pas: ['coin', 10], cond: '所持金1億円' }],
  ['pk9', '線路は続くよ', 700000, 'tank', 'guard', '路線網', { game: 'pokapoka', pas: ['def', 10], cond: '駅を25か所に建てる' }],
  ['pk10', '車庫の主', 2500000, 'tank', 'counter', '車両基地', { game: 'pokapoka', pas: ['def', 12], cond: '列車を50編成' }],
  ['ey7', '駅読み常連', 50000, 'spd', 'multi', '読み上げ', { game: 'ekiyomi', cond: '記録を10件残す' }],
  ['ey8', '駅名博士', 3000000, 'spd', 'pierce', '難読駅', { game: 'ekiyomi', pas: ['spd', 12], cond: '5つのモードで全問正解' }],
  ['rp13', '塔の挑戦者', 100000, 'tank', 'guard', '塔の守り', { game: 'rpg', cond: '塔で10階に到達' }],
  ['rp12', 'ボス狩りの心得', 300000, 'atk', 'execute', 'ボス狩り', { game: 'rpg', cond: 'ボスを10体倒す' }],
  ['rp10', '歴戦の冒険者', 700000, 'atk', 'strike', '歴戦の剣', { game: 'rpg', pas: ['atk', 8], cond: 'Lv60に到達' }],
  ['rp11', '五千斬り', 1800000, 'atk', 'multi', '千斬', { game: 'rpg', pas: ['crit', 8], cond: '敵を5000体倒す' }],
  ['sf8', '羽ばたく常連', 20000, 'spd', 'multi', '羽ばたき', { game: 'feather', cond: '10譜面で記録を残す' }],
  ['sf9', 'FCの羽', 300000, 'spd', 'pierce', 'つなぐ羽', { game: 'feather', cond: '5譜面でフルコンボ' }],
  ['sf10', '純白のAP', 2000000, 'spd', 'execute', '純白の舞', { game: 'feather', pas: ['spd', 12], cond: '3譜面でAP' }],
  ['at7', '軌跡の探索者', 30000, 'bal', 'strike', '探索', { game: 'at', cond: '10ステージをクリア' }],
  ['at9', '軌跡ガチャ好き', 50000, 'bal', 'gamble', '十連', { game: 'at', cond: 'ガチャを累計100回引く' }],
  ['at8', '仲間集め', 90000, 'bal', 'heal', '仲間の声援', { game: 'at', cond: '仲間を15人集める' }],
  ['dg10', '小さなギルド', 60000, 'bal', 'heal', 'ギルドの絆', { game: 'dungeon', cond: '仲間を10人集める' }],
  ['dg9', 'ダンジョン常連', 80000, 'bal', 'strike', '探索の剣', { game: 'dungeon', cond: 'ダンジョンを累計10回クリア' }],
  ['dg11', '踏破者', 1200000, 'tank', 'counter', '踏破の証', { game: 'dungeon', pas: ['def', 10], cond: '3つのダンジョンを踏破' }],
  ['cc8', 'C組の友達', 100000, 'bal', 'heal', '友達の輪', { game: 'cclass', cond: '50種類以上のカードを所持' }],
  ['cc7', 'C組の古株', 150000, 'bal', 'multi', '五百連', { game: 'cclass', cond: '累計500回引く' }],
  ['cc9', 'C組ガチャ神', 8000000, 'bal', 'gamble', '三千連', { game: 'cclass', pas: ['coin', 25], cond: '累計3000回引く' }],
];

export const TITLES = RAW.map(([id, name, n, shape, skill, skillName, x = {}]) => {
  const tier = tierOf(n);
  return {
    id, name, n, shape, tier,
    skill: { type: skill, name: skillName, cd: SKILL_TYPES[skill].cd, p: skillParams(skill, tier) },
    area: x.area || null, game: x.game || null, event: x.event || null, reward: x.reward || null, cond: x.stars ? `★${x.stars}以上の譜面で全良以上` : x.seal ? `次のうち${x.seal.need}つ以上：` + x.seal.of.map((c) => c.label).join('／') : x.reward ? (x.reward.tower ? `挑戦の塔で${x.reward.tower}階を突破する` : `${x.reward.name}の討伐図鑑を全部★4にする`) : x.cond || '', only: x.only || null,
    stars: x.stars || 0, accent: x.accent || null, seal: x.seal || null, sealed: tier >= SEALED_TIER,
    passive: x.pas ? { type: x.pas[0], v: x.pas[1] } : null, desc: x.d || '',
  };
});
export const TITLE = Object.fromEntries(TITLES.map((t) => [t.id, t]));

// 称号の基礎ステータス（レアなほど強い）
export function powerOf(n) {
  const p = Math.log10(Math.max(2, n));
  return 1 + 0.6 * p + 0.12 * Math.pow(p, 2.5);
}
export function titleStats(t) {
  const m = powerOf(t.n), s = SHAPES[t.shape], p = Math.log10(Math.max(2, t.n));
  return {
    hp: Math.round(120 * m * s.hp), atk: Math.round(20 * m * s.atk),
    def: Math.round(12 * m * s.def), spd: Math.round((10 + 4 * p) * s.spd),
  };
}

// ---------- 期間限定イベント ----------
// from・to は [月, 日]（その日も含む）。期間中は、どのエリアでもイベントの称号が出て、Luck +20%
export const EVENTS = [
  { id: 'xmas', name: '聖夜祭', icon: '🎄', color: '#ff7a7a', from: [12, 18], to: [12, 26] },
  { id: 'newyear', name: '新春祭', icon: '🎍', color: '#ffcb3d', from: [1, 1], to: [1, 7] },
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
export const EVENT_LUCK = 0.2;
export function eventOn(e, d = new Date()) {
  const k = (d.getMonth() + 1) * 100 + d.getDate();
  return k >= e.from[0] * 100 + e.from[1] && k <= e.to[0] * 100 + e.to[1];
}
export const eventSpan = (e) => `${e.from[0]}/${e.from[1]}〜${e.to[0]}/${e.to[1]}`;

// ---------- 連携ゲーム ----------
// kind: local = 同じドメインの保存データを直接読む / code = 連携コードで受け取る
export const GAMES = [
  { id: 'kasane', name: '重ね太鼓', url: 'https://lencie040.github.io/kasane_taiko/', kind: 'local' },
  { id: 'zukan', name: '全界軌跡', url: 'https://lencie040.github.io/oc_zukan/game/', kind: 'local' },
  { id: 'multiverse', name: 'オリキャラ多元宇宙', url: 'https://lencie040.github.io/oc-multiverse/', kind: 'local' },
  { id: 'pokapoka', name: 'ぽかぽか鉄道カンパニー', url: 'https://lencie040.github.io/pokapoka-railway/', kind: 'local' },
  { id: 'ekiyomi', name: '星陽ワールド 駅読みダッシュ！', url: 'https://lencie040.github.io/ekiyomi-dash/', kind: 'local' },
  { id: 'rpg', name: 'ZENKAI RPG', url: 'https://lencie040.github.io/zenkai-rpg/', kind: 'local' },
  { id: 'feather', name: 'Super Feather', url: 'https://lencie040.github.io/super-feather/', kind: 'local' },
  { id: 'at', name: '全界軌跡AT', url: 'https://lencie040.github.io/zenkai-kiseki-at/', kind: 'local' },
  { id: 'dungeon', name: 'オリキャラ不思議のダンジョン', url: 'https://lencie040.github.io/oc-mystery-dungeon/', kind: 'local' },
  { id: 'cclass', name: 'C組ガチャ', url: 'https://lencie040.github.io/c_class_gacha/', kind: 'local' },
  { id: 'quiz', name: 'オリキャラ頂上クイズ', url: 'https://claude.ai/artifact/EWEwkoZBUy4g1Y1uyy9BrM', kind: 'code' },
  { id: 'arena', name: '全界アリーナ', url: 'https://claude.ai/artifact/2ttbetLiWDhSLUeBbyGsXf', kind: 'code' },
  { id: 'petit', name: 'プチプラ武器ランク', url: 'https://claude.ai/artifact/6G3a1RaUU2zAEjvNEsjWye', kind: 'code', only: ['Lencie'] },
  { id: 'tcg', name: 'オリキャラTCG', url: 'https://claude.ai/artifact/2pUm7dgKPssNGcPp1BvbY9', kind: 'code' },
  { id: 'daifugo', name: '四次元大富豪', url: 'https://claude.ai/artifact/FGiZx65SnRcCnUDLiWvg29', kind: 'code' },
  { id: 'typing', name: '星陽駅名タイピング', url: 'https://claude.ai/artifact/Mdq99y9LgRHfhxseBJZJNn', kind: 'code' },
];
export const GAME = Object.fromEntries(GAMES.map((g) => [g.id, g]));

// ---------- エリア ----------
// m0〜m1: 通常の敵の強さ（ステージ1→9）、boss: ステージ10のボス
export const AREAS = [
  {
    id: 'grass', name: 'はじまりの草原', short: '草原', m0: 0.8, m1: 1.8, boss: 2.6,
    sky: ['#0f2a3a', '#16463d', '#2c6b3f'], accent: '#7ee08a',
    desc: '最初のエリア。基本の称号だけが出る。',
    enemies: [['スライム', 'bal', 'strike'], ['いたずら妖精', 'spd', 'gamble'], ['野良ネコ', 'spd', 'multi'], ['草むらの影', 'bal', 'weaken'], ['キノコ兵', 'tank', 'heal'], ['迷い羊', 'tank', 'guard'], ['ハチの群れ', 'spd', 'multi'], ['小さな岩ゴーレム', 'tank', 'counter'], ['草原の番人', 'atk', 'strike']],
    bossE: ['草原の主・グリーンドラゴン', 'atk', 'burn'],
  },
  {
    id: 'station', name: '星陽ターミナル', short: '駅', m0: 2, m1: 3.6, boss: 5,
    sky: ['#140f2e', '#2a1f55', '#5a3a7a'], accent: '#ffb860',
    desc: '駅にまつわる称号が出る。',
    enemies: [['改札ロボ', 'tank', 'guard'], ['回送列車の亡霊', 'spd', 'pierce'], ['ダイヤの乱れ', 'bal', 'gamble'], ['ハトの群れ', 'spd', 'multi'], ['遅延の魔物', 'tank', 'stun'], ['終電の影', 'spd', 'execute'], ['信号機ゴーレム', 'tank', 'counter'], ['暴走トロッコ', 'atk', 'strike'], ['駅メロの精', 'bal', 'heal']],
    bossE: ['暴走特急ブラックライナー', 'atk', 'multi'],
  },
  {
    id: 'rift', name: '全界の狭間', short: '狭間', m0: 3.6, m1: 6.5, boss: 9,
    sky: ['#06121f', '#0e2f4a', '#2a5f8a'], accent: '#7fe3ff',
    desc: '世界線と世界線のすき間。次元の称号が出る。',
    enemies: [['世界線のノイズ', 'spd', 'gamble'], ['分岐したもう一人の自分', 'bal', 'drain'], ['時空クラゲ', 'tank', 'stun'], ['迷子の星', 'spd', 'pierce'], ['虚像の騎士', 'atk', 'strike'], ['因果の糸', 'bal', 'weaken'], ['次元ネズミ', 'spd', 'multi'], ['狭間の番犬', 'atk', 'execute'], ['鏡の魔女', 'bal', 'counter']],
    bossE: ['狭間の守護者アポリア', 'tank', 'drain'],
  },
  {
    id: 'shrine', name: '太鼓の神殿', short: '神殿', m0: 6.5, m1: 10, boss: 13,
    sky: ['#1f0a0a', '#4a1414', '#8a3a1a'], accent: '#ff7a4a',
    desc: '音とリズムの称号が出る。',
    enemies: [['付喪太鼓', 'tank', 'guard'], ['縁（ふち）の亡霊', 'spd', 'multi'], ['連打天狗', 'atk', 'multi'], ['バチの精', 'spd', 'strike'], ['鬼の太鼓持ち', 'atk', 'rage'], ['不協和音', 'bal', 'weaken'], ['拍子木の鬼', 'tank', 'stun'], ['雷神の使い', 'spd', 'pierce'], ['神楽面', 'bal', 'drain']],
    bossE: ['雷神・轟', 'atk', 'execute'],
  },
  {
    id: 'void', name: '虚空', short: '虚空', m0: 10, m1: 16, boss: 22,
    sky: ['#000000', '#0b0618', '#1f0f3a'], accent: '#d1a3ff',
    desc: '何もない場所。最もレアな称号が眠る。',
    enemies: [['虚無の欠片', 'bal', 'drain'], ['名もなき影', 'spd', 'execute'], ['消えた称号', 'bal', 'gamble'], ['反転する光', 'spd', 'pierce'], ['終末の鐘', 'tank', 'stun'], ['虚空の眼', 'bal', 'weaken'], ['忘却の王冠', 'tank', 'counter'], ['零の使徒', 'atk', 'burn'], ['虚空の騎士', 'atk', 'multi']],
    bossE: ['虚空の主・ノーネーム', 'atk', 'execute'],
  },
  {
    id: 'nebula', name: '星雲の回廊', short: '星雲', m0: 16, m1: 25, boss: 34,
    sky: ['#0a0620', '#2a0f45', '#6a2f7a'], accent: '#ff9ee8',
    desc: '虚空の先、星が生まれる場所。星雲の称号が出る。',
    enemies: [['星くずスライム', 'bal', 'multi'], ['彗星ウサギ', 'spd', 'pierce'], ['星座の亡霊', 'bal', 'weaken'], ['重力の渦', 'tank', 'stun'], ['流れ星の騎士', 'atk', 'execute'], ['星雲クジラ', 'tank', 'heal'], ['ブラックホールの子', 'bal', 'drain'], ['銀河ネコ', 'spd', 'gamble'], ['超新星の欠片', 'atk', 'burn']],
    bossE: ['星雲の母・ネビュラ', 'bal', 'burn'],
  },
  {
    id: 'abyss', name: '深淵の時計塔', short: '時計塔', m0: 25, m1: 38, boss: 52,
    sky: ['#05100f', '#0e2a2a', '#3a4a2a'], accent: '#e8c070',
    desc: '時間が底まで沈んだ塔。時と深淵の称号が出る。',
    enemies: [['歯車ネズミ', 'spd', 'multi'], ['錆びた番兵', 'tank', 'guard'], ['逆回りの時計', 'bal', 'counter'], ['砂時計の魔女', 'bal', 'weaken'], ['鐘楼のコウモリ', 'spd', 'pierce'], ['深淵の触手', 'atk', 'drain'], ['ゼンマイ巨人', 'tank', 'stun'], ['刻限の死神', 'atk', 'execute'], ['振り子の刃', 'atk', 'strike']],
    bossE: ['時計塔の主・クロノス', 'tank', 'stun'],
  },
  {
    id: 'apex', name: '全界の頂', short: '頂', m0: 38, m1: 58, boss: 80,
    sky: ['#1a1408', '#4a3a14', '#c8a040'], accent: '#fff1b8',
    desc: 'すべての世界線を見下ろす場所。最強の称号が眠る。',
    enemies: [['頂の守り手', 'tank', 'guard'], ['雲上の天使', 'spd', 'heal'], ['金色の獅子', 'atk', 'rage'], ['光の矢', 'spd', 'pierce'], ['審判の天秤', 'bal', 'counter'], ['全界の影', 'bal', 'drain'], ['黄金の竜', 'atk', 'burn'], ['天空の戦乙女', 'spd', 'execute'], ['頂の幻影', 'bal', 'gamble']],
    bossE: ['全界の王・オムニス', 'atk', 'gamble'],
  },
  {
    id: 'dream', name: '夢幻の彼方', short: '夢幻', m0: 58, m1: 85, boss: 120,
    sky: ['#120a24', '#2a1a4a', '#7a5ab0'], accent: '#b8f0ff',
    desc: '全界の頂の、さらに先。夢と現のあいだにある、最後の場所。',
    enemies: [['夢喰いバク', 'tank', 'drain'], ['眠れる羊飼い', 'bal', 'stun'], ['まどろみの蝶', 'spd', 'multi'], ['悪夢の騎士', 'atk', 'execute'], ['白昼夢', 'bal', 'gamble'], ['夢の番人', 'tank', 'guard'], ['走馬灯', 'spd', 'pierce'], ['逆夢の道化', 'bal', 'counter'], ['明晰夢の魔導士', 'atk', 'burn']],
    bossE: ['夢幻の主・ソムニア', 'bal', 'weaken'],
  },
];
export const AREA = Object.fromEntries(AREAS.map((a) => [a.id, a]));

// ---------- スキルツリー ----------
// x, y はツリー上の位置（マス目。1マスがノード1つ分）。fx は効果（main.js の treeSum で合計する）
export const TREE = [
  { id: 'root', name: '全部連携', desc: 'すべての始まり。', cost: 0, req: [], x: 4, y: 0, icon: '✦' },
  // ロール
  { id: 'q1', name: 'クイックロール I', desc: 'ロール時間 2.4秒 → 1.7秒', cost: 30, req: ['root'], x: 0, y: 1, icon: '⏩', fx: { rollTime: 1.7 } },
  { id: 'auto', name: 'オートロール', desc: '自動でロールし続ける', cost: 80, req: ['q1'], x: 0, y: 2, icon: '🔁' },
  { id: 'q2', name: 'クイックロール II', desc: 'ロール時間 → 1.1秒', cost: 400, req: ['auto'], x: 0, y: 3, icon: '⏩', fx: { rollTime: 1.1 } },
  { id: 'q3', name: 'クイックロール III', desc: 'ロール時間 → 0.6秒', cost: 4000, req: ['q2'], x: 0, y: 4, icon: '⏩', fx: { rollTime: 0.6 } },
  { id: 'q4', name: 'クイックロール IV', desc: 'ロール時間 → 0.35秒', cost: 25000, req: ['q3'], x: 0, y: 5, icon: '⏩', fx: { rollTime: 0.35 } },
  { id: 'autoLuck', name: 'オートの極意', desc: 'オートロール中は Luck +25%', cost: 40000, req: ['q4'], x: 0, y: 6, icon: '♾️', fx: { autoLuck: 0.25 } },
  { id: 'hide', name: 'ハイドロール', desc: 'ロールの表示を画面の一番上に小さく出せる（ロール画面のボタンでON/OFF）', cost: 150, req: ['q1'], x: -1, y: 2, icon: '🙈' },
  { id: 'lucky10', name: 'ラッキーナンバー', desc: '10回ごとのロールは Luck ×2', cost: 1500, req: ['q2'], x: -1, y: 4, icon: '🔟' },
  { id: 'lucky7', name: 'ラッキーセブン', desc: '7回ごとのロールは Luck ×1.5（10回ごとと重なると ×3）', cost: 8000, req: ['lucky10'], x: -1, y: 5, icon: '7️⃣' },
  { id: 'miracle', name: '百回目の奇跡', desc: '100回ごとのロールは Luck ×10', cost: 60000, req: ['lucky7'], x: -1, y: 6, icon: '💯' },
  // ラック
  { id: 'l1', name: 'ラック I', desc: 'Luck +20%', cost: 50, req: ['root'], x: 1, y: 1, icon: '🍀', fx: { luck: 0.2 } },
  { id: 'l2', name: 'ラック II', desc: 'Luck +30%', cost: 300, req: ['l1'], x: 1, y: 2, icon: '🍀', fx: { luck: 0.3 } },
  { id: 'l3', name: 'ラック III', desc: 'Luck +50%', cost: 1500, req: ['l2'], x: 1, y: 3, icon: '🍀', fx: { luck: 0.5 } },
  { id: 'l4', name: 'ラック IV', desc: 'Luck +50%', cost: 7500, req: ['l3'], x: 1, y: 4, icon: '🍀', fx: { luck: 0.5 } },
  { id: 'l5', name: 'ラック V', desc: 'Luck +50%（合計300%）', cost: 30000, req: ['l4'], x: 1, y: 5, icon: '🍀', fx: { luck: 0.5 } },
  { id: 'l6', name: 'ラック VI', desc: 'Luck +50%（合計350%）', cost: 150000, req: ['l5'], x: 1, y: 6, icon: '🍀', fx: { luck: 0.5 } },
  { id: 'l7', name: 'ラック VII', desc: 'Luck +50%（合計400%）', cost: 600000, req: ['l6'], x: 1, y: 7, icon: '🍀', fx: { luck: 0.5 } },
  { id: 'pity', name: '天井の気配 I', desc: 'ミシック未満が続くと、ロールごとに Luck +1%（最大 +100%）。ミシック以上を引くと 0 に戻る', cost: 20000, req: ['l3'], x: 2, y: 4, icon: '📈', fx: { pityRate: 0.01, pityCap: 1 } },
  { id: 'pity2', name: '天井の気配 II', desc: '天井の上がり方がロールごとに +2%（最大 +200%）になる', cost: 150000, req: ['pity'], x: 2, y: 5, icon: '📈', fx: { pityRate: 0.01, pityCap: 1 } },
  { id: 'pity3', name: '天井の気配 III', desc: '天井の上がり方がロールごとに +3%（最大 +300%）になる', cost: 800000, req: ['pity2'], x: 2, y: 6, icon: '📈', fx: { pityRate: 0.01, pityCap: 1 } },
  // コイン
  { id: 'c1', name: 'コイン I', desc: '被りコイン +25%', cost: 100, req: ['root'], x: 3, y: 1, icon: '🪙', fx: { coin: 0.25 } },
  { id: 'c2', name: 'コイン II', desc: '被りコイン +50%', cost: 900, req: ['c1'], x: 3, y: 2, icon: '🪙', fx: { coin: 0.5 } },
  { id: 'newbonus', name: '初獲得ボーナス', desc: '新しい称号を引いた時もコインがもらえる', cost: 2500, req: ['c2'], x: 2, y: 3, icon: '🎁' },
  { id: 'c3', name: 'コイン III', desc: '被りコイン +100%', cost: 6000, req: ['c2'], x: 3, y: 3, icon: '🪙', fx: { coin: 1 } },
  { id: 'c4', name: 'コイン IV', desc: '被りコイン +150%', cost: 30000, req: ['c3'], x: 3, y: 4, icon: '🪙', fx: { coin: 1.5 } },
  { id: 'rain', name: 'コインの雨', desc: 'ロールの 5% で、もらえるコインが 10倍', cost: 50000, req: ['c4'], x: 3, y: 5, icon: '🌧️' },
  { id: 'bank', name: '貯金箱', desc: '開いている間、1分ごとに所持コインの 0.2%（最大 2万）が増える', cost: 120000, req: ['rain'], x: 3, y: 6, icon: '🐷' },
  // エリア
  { id: 'a2', name: 'エリア：星陽ターミナル', desc: '新エリア解禁（駅の称号・敵）', cost: 600, req: ['root'], x: 4, y: 1, icon: '🚉', fx: { area: 'station' } },
  { id: 'a3', name: 'エリア：全界の狭間', desc: '新エリア解禁（次元の称号・敵）', cost: 5000, req: ['a2'], x: 4, y: 2, icon: '🌀', fx: { area: 'rift' } },
  { id: 'a4', name: 'エリア：太鼓の神殿', desc: '新エリア解禁（リズムの称号・敵）', cost: 20000, req: ['a3'], x: 4, y: 3, icon: '🥁', fx: { area: 'shrine' } },
  { id: 'a5', name: 'エリア：虚空', desc: '新エリア解禁（虚無の称号）', cost: 80000, req: ['a4'], x: 4, y: 4, icon: '🌑', fx: { area: 'void' } },
  { id: 'a6', name: 'エリア：星雲の回廊', desc: '新エリア解禁（星雲の称号・敵）', cost: 300000, req: ['a5'], x: 4, y: 5, icon: '🌌', fx: { area: 'nebula' } },
  { id: 'a7', name: 'エリア：深淵の時計塔', desc: '新エリア解禁（時と深淵の称号・敵）', cost: 1200000, req: ['a6'], x: 4, y: 6, icon: '🕰️', fx: { area: 'abyss' } },
  { id: 'a8', name: 'エリア：全界の頂', desc: '新エリア解禁（最強の称号）', cost: 5000000, req: ['a7'], x: 4, y: 7, icon: '👑', fx: { area: 'apex' } },
  // やり込みの枝
  { id: 'medal1', name: '勲章の誇り', desc: '勲章の Luck の上限 +100% → +150%', cost: 50000, req: ['swift'], x: 10, y: 1, icon: '🎖️', fx: { medalCap: 50 } },
  { id: 'beast2', name: '図鑑の知恵', desc: '討伐図鑑の★の効果が2倍（コイン +1%・HP/攻撃/防御 +0.2%／★）', cost: 80000, req: ['medal1'], x: 10, y: 2, icon: '📖', fx: { beastMul: 1 } },
  { id: 'tower1', name: '塔の加護', desc: '挑戦の塔で手に入るコイン ×2', cost: 120000, req: ['beast2'], x: 10, y: 3, icon: '🗼', fx: { towerCoin: 1 } },
  { id: 'login1', name: '常連の証', desc: 'ログインボーナスとウィークリーミッションのコイン ×3', cost: 200000, req: ['tower1'], x: 10, y: 4, icon: '🎁', fx: { loginMul: 2 } },
  { id: 'star6', name: '限界突破', desc: '称号の熟練度に ★6（1,000枚）・★7（3,000枚）が増える', cost: 500000, req: ['login1'], x: 10, y: 5, icon: '🌟' },
  { id: 'a9', name: 'エリア：夢幻の彼方', desc: '最終エリア解禁（夢と現の称号・敵）', cost: 20000000, req: ['a8'], x: 4, y: 8, icon: '🌙', fx: { area: 'dream' } },
  // ポーション
  { id: 'p1', name: 'ポーション I 解禁', desc: 'PvE・PvPで勝つと確率でポーションI', cost: 200, req: ['root'], x: 5, y: 1, icon: '🧪', fx: { potion: 1 } },
  { id: 'p2', name: 'ポーション II 解禁', desc: 'ポーションIIも出るようになる', cost: 2500, req: ['p1'], x: 5, y: 2, icon: '🧪', fx: { potion: 2 } },
  { id: 'p3', name: 'ポーション III 解禁', desc: 'ポーションIIIも出るようになる', cost: 15000, req: ['p2'], x: 5, y: 3, icon: '🧪', fx: { potion: 3 } },
  { id: 'potLong', name: '長持ち', desc: 'ポーションの効果時間 +50%', cost: 25000, req: ['p3'], x: 5, y: 4, icon: '⏳', fx: { potDur: 0.5 } },
  { id: 'brew', name: '調合', desc: '同じポーション3個を、1段上のポーション1個に調合できる（ポーション画面）', cost: 45000, req: ['potLong'], x: 5, y: 5, icon: '⚗️' },
  { id: 'pbat', name: '戦闘ポーション', desc: '攻撃・防御・体力・会心・俊足・再生・回復のポーションも出るようになる', cost: 1500, req: ['p1'], x: 6, y: 2, icon: '💪' },
  { id: 'potSeer', name: '目利き', desc: 'ポーションが出る確率 ×1.5、上の段が出やすくなる', cost: 12000, req: ['pbat'], x: 6, y: 3, icon: '🔍' },
  { id: 'pmagic', name: '秘薬', desc: '回数で効く秘薬も出るようになる（幸運の一投・黄金の一投）', cost: 35000, req: ['potSeer'], x: 6, y: 4, icon: '🔮' },
  // バトル
  { id: 'hp1', name: '体力強化', desc: '戦闘時の最大HP +15%', cost: 300, req: ['root'], x: 7, y: 1, icon: '❤️', fx: { hp: 0.15 } },
  { id: 'atk1', name: '攻撃強化', desc: '戦闘時の攻撃力 +15%', cost: 800, req: ['hp1'], x: 7, y: 2, icon: '⚔️', fx: { atk: 0.15 } },
  { id: 'sub', name: 'サブ称号スロット', desc: '称号を2つ装備。サブはステータス50%とスキルを追加', cost: 3000, req: ['atk1'], x: 7, y: 3, icon: '➕' },
  { id: 'hunter', name: '狩人の報酬', desc: '敵を倒したときのコイン +50%', cost: 5000, req: ['sub'], x: 7, y: 4, icon: '🏹', fx: { killCoin: 0.5 } },
  { id: 'bossHunt', name: 'ボスハンター', desc: 'ボスを倒したときのコイン ×2、ポーションも出やすい', cost: 40000, req: ['hunter'], x: 7, y: 5, icon: '👹' },
  { id: 'def1', name: '防御強化', desc: '戦闘時の防御力 +15%', cost: 2000, req: ['atk1'], x: 8, y: 3, icon: '🛡️', fx: { def: 0.15 } },
  { id: 'hp2', name: '体力強化 II', desc: '戦闘時の最大HP さらに +20%', cost: 6000, req: ['def1'], x: 8, y: 4, icon: '❤️', fx: { hp: 0.2 } },
  { id: 'atk2', name: '攻撃強化 II', desc: '戦闘時の攻撃力 さらに +20%', cost: 15000, req: ['hp2'], x: 8, y: 5, icon: '⚔️', fx: { atk: 0.2 } },
  { id: 'def2', name: '防御強化 II', desc: '戦闘時の防御力 さらに +20%', cost: 30000, req: ['atk2'], x: 8, y: 6, icon: '🛡️', fx: { def: 0.2 } },
  { id: 'swift', name: '身軽', desc: '素早さ +15%（移動と攻撃が速くなる）', cost: 2500, req: ['hp1'], x: 9, y: 1, icon: '💨', fx: { spd: 0.15 } },
  { id: 'crit1', name: '急所狙い', desc: '会心率 +5%', cost: 4000, req: ['swift'], x: 9, y: 2, icon: '🎯', fx: { crit: 0.05 } },
  { id: 'crit2', name: '会心の極み', desc: '会心ダメージ ×1.6 → ×2.0', cost: 12000, req: ['crit1'], x: 9, y: 3, icon: '💥', fx: { critMul: 0.4 } },
  { id: 'regen1', name: '自然治癒', desc: '毎秒 最大HPの 0.5% 回復', cost: 10000, req: ['crit2'], x: 9, y: 4, icon: '🌿', fx: { regen: 0.02 } },
  { id: 'revive', name: '不屈', desc: '倒れても HP30% で立ち上がる（90秒に1回。闘技場とゴースト戦をのぞく）', cost: 40000, req: ['regen1'], x: 9, y: 5, icon: '🔥' },
];
export const NODE = Object.fromEntries(TREE.map((n) => [n.id, n]));

// ---------- ポーション ----------
// need: 出るようになるツリーのノード / stat: 戦闘中に足す能力 / charge: 回数で効く（min の代わりに n 回） / instant: 使った瞬間に効く
const potPct = (v) => `+${Math.round(v * 100)}%`;
export const POTIONS = {
  luck: { name: 'ラックポーション', icon: '🍀', color: '#5fe08f', tiers: [{ v: 0.5, min: 3 }, { v: 1, min: 4 }, { v: 2, min: 5 }], fmt: (v) => `Luck ${potPct(v)}` },
  coin: { name: 'コインポーション', icon: '🪙', color: '#ffcb3d', tiers: [{ v: 1.5, min: 5 }, { v: 2, min: 5 }, { v: 3, min: 5 }], fmt: (v) => `コイン ×${v}` },
  speed: { name: 'スピードポーション', icon: '⚡', color: '#52b0ff', tiers: [{ v: 1.25, min: 5 }, { v: 1.5, min: 5 }, { v: 2, min: 5 }], fmt: (v) => `ロール速度 ×${v}` },
  power: { name: '攻撃ポーション', icon: '💪', color: '#ff6b5b', need: 'pbat', stat: 'atk', tiers: [{ v: 0.2, min: 3 }, { v: 0.35, min: 4 }, { v: 0.6, min: 5 }], fmt: (v) => `攻撃力 ${potPct(v)}` },
  guard: { name: '防御ポーション', icon: '🛡️', color: '#7fb2ff', need: 'pbat', stat: 'def', tiers: [{ v: 0.2, min: 3 }, { v: 0.35, min: 4 }, { v: 0.6, min: 5 }], fmt: (v) => `防御力 ${potPct(v)}` },
  vital: { name: '体力ポーション', icon: '❤️', color: '#ff7fa8', need: 'pbat', stat: 'hp', tiers: [{ v: 0.2, min: 3 }, { v: 0.35, min: 4 }, { v: 0.6, min: 5 }], fmt: (v) => `最大HP ${potPct(v)}` },
  fury: { name: '会心ポーション', icon: '🎯', color: '#ffa63d', need: 'pbat', stat: 'crit', tiers: [{ v: 0.08, min: 3 }, { v: 0.14, min: 4 }, { v: 0.25, min: 5 }], fmt: (v) => `会心率 ${potPct(v)}` },
  haste: { name: '俊足ポーション', icon: '💨', color: '#9ef0ff', need: 'pbat', stat: 'spd', tiers: [{ v: 0.2, min: 3 }, { v: 0.35, min: 4 }, { v: 0.6, min: 5 }], fmt: (v) => `素早さ ${potPct(v)}` },
  regen: { name: '再生ポーション', icon: '🌿', color: '#7be38f', need: 'pbat', stat: 'regen', tiers: [{ v: 0.04, min: 3 }, { v: 0.08, min: 4 }, { v: 0.12, min: 5 }], fmt: (v) => `毎秒 最大HPの ${Math.round(v * 25)}% 回復` },
  heal: { name: '回復ポーション', icon: '🩹', color: '#ff9ecb', need: 'pbat', instant: true, tiers: [{ v: 0.3 }, { v: 0.6 }, { v: 1 }], fmt: (v) => `その場で HP ${Math.round(v * 100)}% 回復` },
  once: { name: '幸運の一投', icon: '🎲', color: '#e3a6ff', need: 'pmagic', charge: true, tiers: [{ v: 100, n: 1 }, { v: 1000, n: 1 }, { v: 10000, n: 1 }, { v: 100000, n: 1 }, { v: 1000000, n: 1 }], fmt: (v) => `次の1回のロール Luck ×${v.toLocaleString('ja-JP')}` },
  gold: { name: '黄金の一投', icon: '💰', color: '#ffd76a', need: 'pmagic', charge: true, tiers: [{ v: 5, n: 5 }, { v: 10, n: 5 }, { v: 20, n: 5 }], fmt: (v) => `次の5回のロール コイン ×${v}` },
};
export const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
// ショップの値段（I・II・III）と、1日に買える数。幸運の一投の IV・V は売っていない
const P_BASIC = [3000, 20000, 120000], P_BAT = [2000, 12000, 80000];
export const SHOP_PRICE = {
  luck: P_BASIC, coin: P_BASIC, speed: P_BASIC,
  power: P_BAT, guard: P_BAT, vital: P_BAT, fury: P_BAT, haste: P_BAT, regen: P_BAT,
  heal: [1000, 6000, 40000], once: [150000, 2000000, 25000000], gold: [100000, 800000, 6000000],
};
export const SHOP_LIMIT = [5, 3, 1];

// 被ったときのコイン
export const dupCoins = (n) => Math.max(1, Math.ceil(Math.pow(n, 0.45) / 1.5));
export const BASE_ROLL_TIME = 2.4;
