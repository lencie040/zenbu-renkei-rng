import { icon } from './astral.js?v=1.3.0-2';

let serial = 0;
const star = 'M0 -20 5 -6 20 0 5 6 0 20 -5 6 -20 0 -5 -6Z';

// 称号を象徴する紋章。各SVGに固有のグラデーションIDを与える。
function drawing(t) {
  const id='prize'+ ++serial;
  const gem='url(#'+id+'g)',gold='url(#'+id+'a)',lacquer='url(#'+id+'r)';
  const defs = `<defs>
    <linearGradient id="${id}a" x2=".3" y2="1"><stop stop-color="#ffffd8"/><stop offset=".36" stop-color="#ffde80"/><stop offset=".69" stop-color="#bc632e"/><stop offset="1" stop-color="#ffdc7c"/></linearGradient>
    <linearGradient id="${id}r" x2=".75" y2="1"><stop stop-color="#ffac58"/><stop offset=".38" stop-color="#ff4f33"/><stop offset=".76" stop-color="#9a1838"/><stop offset="1" stop-color="#340e32"/></linearGradient>
    <linearGradient id="${id}g" x2=".25" y2="1"><stop stop-color="#fff"/><stop offset=".38" stop-color="currentColor"/><stop offset="1" stop-color="#5751ee"/></linearGradient>
  </defs>`;
  const drum=`
    <g transform="translate(0 8)">
      ${[-1,1].map(side=>`<g transform="scale(${side} 1)"><g class="bachi">
        <path d="M-39 54 49 -69Q57 -76 62 -60L-32 61Z" fill="${gold}" stroke="#7e352b" stroke-width="2"/>
        <path d="M-39 54 -20 27 -11 36 -32 61Z" fill="${gem}" stroke="#fff"/><path d="M-2 13 53 -65" stroke="#fff5bd" stroke-width="2"/>
      </g></g>`).join('')}
      <g class="drum-face" transform="rotate(-13)">
        <rect x="-51" y="-17" width="102" height="74" rx="35" fill="${lacquer}" stroke="#41162f" stroke-width="3"/>
        <path d="M-51 0 Q-59 31 -24 42L-22 56M-42 0Q-43 38 0 42V57M52 0Q52 33 26 40L25 55" fill="none" stroke="#ffc17b" stroke-width="3"/>
        <circle r="52" cy="-5" fill="#251538" stroke="${gold}" stroke-width="5"/>
        ${Array.from({length:24},(_,i)=>`<circle cy="-52" r="2" transform="rotate(${i*15} 0 -5)" fill="#fff1ae"/>`).join('')}
        <circle r="41" cy="-5" fill="#fff5db" stroke="#ed7c3e" stroke-width="2"/>
        <circle r="34" cy="-5" stroke="#c96925" fill="none" stroke-width="1"/>
        <circle r="29" cy="-5" fill="${lacquer}"/>
        <path d="${star}" transform="translate(0 -5) scale(1.18)" fill="#fff5c1"/>
        <path d="M-37 -16Q-27 -44 4 -43" stroke="white" fill="none" stroke-width="4"/>
      </g>
    </g>`;
  const wand=`<g class="wand-orb"><g transform="rotate(31)">
      <path d="M0 86 -6 66 -4 -11 5 -11 6 66Z" fill="${gold}" stroke="#fde4a7" stroke-width="2"/>
      <path d="M0 71 -3 63 -2 6 3 6 3 63Z" fill="${gem}"/>
      <path d="M0 14Q-25 14 -31 -5L-10 0 0 -20 10 0 31 -5Q25 14 0 14Z" fill="${gold}"/>
      <circle cy="-32" r="37" stroke="${gold}" stroke-width="6" fill="#271841"/>
      <path d="M-14 -65A36 36 0 1 0 32 -17A34 34 0 0 1 -14 -65" fill="#fff3ad"/>
      <ellipse cy="-32" rx="54" ry="12" stroke="currentColor" stroke-width="3" transform="rotate(-57 0 -32)" fill="none"/>
      <path d="M0 -82 10 -43 42 -31 10 -21 0 7 -10 -21 -42 -31 -10 -43Z" fill="${gem}" stroke="#ffebbe" stroke-width="3"/>
      <path d="${star}" fill="#fff" transform="translate(0 -32)"/>
      <path d="${star}" fill="currentColor" transform="translate(-38 -58) scale(.5)"/>
      <path d="${star}" fill="#fff4ce" transform="translate(35 -9) scale(.39)"/>
  </g></g>`;
  const shield=`<path d="M-60 -32 -43 -51 0 -68 43 -51 60 -32 45 28 0 68 -45 28Z" fill="#12254b" stroke="${gold}" stroke-width="4"/>
    <path d="M0 -61 48 -35 35 24 0 55 -35 24 -48 -35Z" fill="${gem}" opacity=".43"/>
    <g transform="translate(-34 -38) scale(2.84)">${icon(t.skill.type).replace('<svg ','<svg width="24" height="24" ')}</g>`;
  return `<svg viewBox="-100 -100 200 200" class="insignia-art" aria-hidden="true">${defs}${t.stars?drum:t.id==='pp4'?wand:shield}</svg>`;
}

export function medal(t) {
  const count=t.stars||8;
  return `<div class="medal" aria-hidden="true" style="--hue:${t.accent}">
    <div class="chime"></div><div class="chime second"></div>
    <svg viewBox="-100 -100 200 200" class="medal-orbit">
      <circle r="89" stroke="currentColor" stroke-width=".8" stroke-dasharray="1.5 3.2" fill="none"/>
      <circle r="82" stroke="currentColor" stroke-width=".6" opacity=".6" fill="none"/>
      ${Array.from({length:count},(_,i)=>`<path transform="rotate(${i*360/count}) translate(0 -89) scale(.43)" d="${star}" fill="${i%2?'currentColor':'#ffeb99'}"/>`).join('')}
    </svg>${drawing(t)}
  </div>`;
}
