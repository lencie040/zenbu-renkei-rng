// 連携画面。所属ゲームごとの進捗と、条件達成・入手の違いを表示。
import { GAMES, GAME, TITLES, RARITY, SKILL_TYPES } from './data.js?v=1.3.0';
import { icon } from './astral.js?v=1.3.0-2';
import { medal } from './festival.js';

const fmt = n => n.toLocaleString('ja-JP');
const escapeText = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const byGame = new Map(GAMES.map(g => [g.id,TITLES.filter(t => t.game===g.id).sort((a,b)=> a.n-b.n)]));
const games = [...GAMES].sort((a,b) => rank(a)-rank(b));
function rank(g) { return g.id==='kasane'?0:g.id==='petit'?1:byGame.get(g.id).some(t=>t.accent)?2:3; }

function highlight(t,linked,own) {
  return `<div class="spotlight" style="--hue:${t.accent}">
    ${medal(t)}
    <div class="prize-copy">
      <div class="prize-grade">${RARITY[t.tier].name}　1 / ${fmt(t.n)}</div>
      <h4>${t.name}</h4>
      <p>${t.cond}</p>
      <div class="prize-move">${icon(t.skill.type)} ${t.skill.name} <small>${SKILL_TYPES[t.skill.type].label}</small></div>
    </div>
    <div class="prize-buttons">
      <span class="unlocked ${linked?'is-on':''}">${own?'入手済み':linked?'抽選に追加済み':'未解禁'}</span>
      <button type="button" data-detail="${t.id}">能力詳細</button>
      <button type="button" data-preview="${t.id}">▷ 演出を見る</button>
    </div>
  </div>`;
}

function drumSteps(titles,selected,L,scan) {
  const drums=titles.filter(t=>t.stars);
  const count=drums.filter(t=>L.has(t.id)).length;
  const best=scan.highest;
  return `<div class="drum-track">
    <div class="track-head"><b>全良の軌跡</b><span>${best?'最高 ★'+fmt(best)+'　':''}${count} / 5 解禁</span></div>
    <div class="milestones">${drums.map(t=>`<button data-star="${t.id}" style="--hue:${t.accent}" aria-pressed="${selected===t}" aria-label="★${t.stars} ${t.name} ${L.has(t.id)?'解禁済み':'未解禁'}" class="${L.has(t.id)?'earned':''}">
      <i>${L.has(t.id)?'✓':'✦'}</i><b>★${t.stars}</b>
    </button>`).join('')}</div>
    <p>全特良も対象。達成した星数までの称号がすべて抽選に入ります。</p>
    ${scan.unknown?`<p class="chart-hint">星数を確認できない記録が${scan.unknown}件あります。重ランクは対象外です。</p>`:''}
  </div>`;
}

function codeEntry(g) {
  return `<div class="code-entry">
    <label for="link-code">作品の「★ 全部連携RNG」で発行したコード</label>
    <div class="row"><input id="link-code" type="text" placeholder="ZRNG1-…" autocomplete="off" spellcheck="false" data-code-in="${g.id}"><button class="btn small" data-code-go="${g.id}">読み込む</button></div>
    ${g.id==='petit'?`<details class="staff-entry"><summary>完全体の所持を武器表から確認</summary>
      <label for="staff-row">武器表の「夢追う群星のステッキ」の行から、G〜I列（武器名・所持・完全体所持）をコピーして貼り付けてください。表はこの端末内だけで判定します。</label>
      <textarea id="staff-row" autocomplete="off" spellcheck="false" rows="2" placeholder="武器名　所持　完全体所持"></textarea>
      <button type="button" data-staff class="btn small">所持を確認</button></details>`:''}
  </div>`;
}

export function journal({user,L,inventory,scans,gameId,starId}) {
  const game=GAME[gameId], scan=scans[gameId]||{};
  const allowed=g=>!g.only||g.only.includes(user);
  const valid=games.filter(allowed).flatMap(g=>byGame.get(g.id));
  const sum=valid.filter(t=>L.has(t.id)).length;
  const progress=g=>byGame.get(g.id).filter(t=>L.has(t.id)).length;
  const total=g=>byGame.get(g.id).length;
  const titles=byGame.get(gameId);
  const focus=titles.find(t=>t.stars&&t.id===starId) || titles.find(t=>t.accent&&!L.has(t.id)) || titles.filter(t=>t.accent).at(-1);
  const disabled=!allowed(game);
  const detail=disabled?`<div class="private-note">${icon('guard')}<h4>${game.only.join('・')} 専用</h4><p>専用アカウントでログインすると連携できます。</p></div>`:`
    ${gameId==='kasane'?drumSteps(titles,focus,L,scan):''}
    ${focus?highlight(focus,L.has(focus.id),inventory[focus.id]):''}
    ${game.kind==='code'?codeEntry(game):`<p class="scan-note">${escapeText(scan.info||'このブラウザにプレイ記録がありません。')}</p>`}
    <div class="achievement-list">${titles.filter(t=>!t.stars && t!==focus).map(t=>{
      const on=L.has(t.id);
      return `<button data-detail="${t.id}" class="achievement ${on?'active':''}">
        <i>${on?'✓':'◇'}</i>
        <span><b class="${on?'t'+t.tier:''}">${t.name}</b><small>${t.cond}</small></span>
        <span class="ach-rate">${inventory[t.id]?'入手済み':on?'抽選対象':'未解禁'}<small>1 / ${fmt(t.n)}</small></span>
        <span aria-hidden="true">›</span>
      </button>`;
    }).join('')}</div>`;
  return `<div class="journal-top">
    <div class="collection" style="--fill:${100*sum/valid.length}%"><b>${sum}</b></div>
    <div><h3>連携称号　${sum} / ${valid.length}</h3><p>条件を満たすと抽選に追加。ROLLで入手すると装備できます。</p></div>
  </div>
  <div class="journal">
    <nav aria-label="作品一覧" class="journal-rail">
      ${games.map(g=>`<button data-game="${g.id}" aria-pressed="${gameId===g.id}">
        <span>${g.name}</span><small>${allowed(g)?progress(g)+'/'+total(g):'専用'}</small>
        <i style="width:${allowed(g)?progress(g)*100/total(g):0}%"></i></button>`).join('')}
    </nav>
    <select class="game-select" aria-label="連携作品を選択">${games.map(g=>`<option value="${g.id}" ${gameId===g.id?'selected':''}>${g.name}　${allowed(g)?progress(g)+'/'+total(g):'専用'}</option>`).join('')}</select>
    <section class="journal-page">
      <div class="journal-head"><h3>${game.name}</h3><a href="${game.url}" target="_blank" rel="noopener">遊ぶ ↗</a></div>
      ${detail}
    </section>
  </div>`;
}
