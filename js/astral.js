import { paintSky } from './sky.js?v=1.14.0';

const paths = {
  roll:'M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z M4 2v4 M2 4h4 M20 18v4 M18 20h4',
  titles:'M3 5Q8 3 12 6Q16 3 21 5V20Q16 18 12 21Q8 18 3 20Z M12 6V21 M6 9l3 1 M6 13l3 1 M15 10l3-1 M15 14l3-1',
  tree:'M12 22v-9l-7-3 M12 13l7-3 M12 13V7 M12 2l3 3-3 3-3-3Z M5 6l3 3-3 3-3-3Z M19 6l3 3-3 3-3-3Z M8 22h8',
  battle:'M7 16 21 2l-1 6L9 18 M5 14l5 5 M7 17l-5 5 M3 2l6 2 3 4-3 3-5-4Z M15 13l4 4 M14 19l5-5 M17 17l5 5',
  potion:'M8 3h8 M10 3v6l-6 9Q3 21 6 21h12Q21 21 20 18l-6-9V3 M7 14q3-2 5 0t5 0 M11 17h1',
  yari:'M7 3h10v6a5 5 0 1 1-10 0Z M7 5H3q0 5 4 6 M17 5h4q0 5-4 6 M12 14v4 M8 21h8l-1-3H9Z',
  link:'M9 9 14 4a4.5 4.5 0 1 1 6 6l-4 4 M15 15l-5 5a4.5 4.5 0 1 1-6-6l4-4 M8 16l8-8',
  settings:'M9 2h6l.5 3 2 1 3-.5 2 5-2.5 2v2l2 2-3 4-3-1-2 1-.5 2h-4L9 20l-2-1-3 1-2-4 2-2v-3L1 10l2-5 3 .5L9 5Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  coin:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6l4 6-4 6-4-6Z',
  luck:'M12 12C0 7 14 -3 12 10 17-4 27 9 14 12 29 14 17 27 12 14 8 28-4 14 10 12-2 10 5 0 10 9 M12 12Q9 19 3 22',
  rolls:'M12 1 22 7V17L12 23 2 17V7Z M2 7l10 6 10-6 M12 13v10 M11.5 7h1 M7 14v1 M17 14v1',
  dash:'M4 5l7 7-7 7 5-7Z M12 5l7 7-7 7 5-7Z M1 12h4',
  atk:'M7 15 17 3 22 2 21 7 9 17 M4 12l8 8 M7 17l-5 5 M14 10l4-4',
  execute:'M2 4l8 5 2 4-4-1-6-8Z M22 3l-1 5-13 11-3-3Z M3 13l8 9 M7 17l-5 5 M16 14l6 6',
  multi:'M3 18 15 3l-6 12Z M9 21 21 6l-5 11Z M16 21l6-7-2 6Z',
  counter:'M9 4 2 11l7 7v-5h4q5 0 8 6-1-11-12-11Z',
  hate:'M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6M12 8.5l1.2 2.3 2.3 1.2-2.3 1.2-1.2 2.3-1.2-2.3-2.3-1.2 2.3-1.2Z',
  strike:'M14 1l-2 7 8-4-3 7 6 2-7 3 2 6-7-5-5 5 1-7-6-3 6-2-2-7 6 5Z',
  drain:'M12 2Q9 8 5 13C0 24 24 25 19 13Q14 6 12 2Z M9 16q1 2 4 2',
  guard:'M12 2 21 6 20 14Q18 19 12 22Q6 19 4 14L3 6Z M12 3V21 M4 10H20',
  heal:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  pierce:'M14 2 4 14h7l-1 8 10-13h-7Z',
  burn:'M13 2Q22 11 19 17Q12 27 5 17Q3 13 7 7L9 12Q14 9 13 2Z M12 21Q9 18 13 14L15 20'
};
export function icon(key) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.65"><path d="'+(paths[key]||paths.roll)+'"/></svg>';
}

// 多面体の光と天球儀。ログイン・抽選・称号獲得で同じ紋章を使う。
export function crest() {
  return `<div class="crest" aria-hidden="true">
    <div class="orbit"><i></i><i></i><i></i><i></i></div>
    <svg viewBox="0 0 240 240">
      <g stroke="currentColor" fill="none">
        <circle cx="120" cy="120" r="103" stroke-dasharray="1 5" stroke-width="5" opacity=".6"/>
        <circle cx="120" cy="120" r="90" opacity=".45"/>
        <path d="M120 14 226 120 120 226 14 120Z" opacity=".56"/>
        <ellipse cx="120" cy="120" rx="115" ry="51" transform="rotate(-29 120 120)"/>
        <ellipse cx="120" cy="120" rx="114" ry="52" transform="rotate(29 120 120)" opacity=".55"/>
      </g>
      <g class="prism" stroke="#ebffff" stroke-width=".8" stroke-linejoin="round">
        <path fill="#438bff" d="M120 38 168 95 153 154 120 202 87 154 72 95Z"/>
        <path fill="#93fff9" d="M120 38 102 94 72 95Z"/>
        <path fill="#c5efff" d="M120 38 143 94 102 94Z"/>
        <path fill="#32c7ff" d="M120 38 168 95 143 94Z"/>
        <path fill="#4883fa" d="M72 95 102 94 120 154Z"/>
        <path fill="#6adbff" d="M102 94 143 94 120 154Z"/>
        <path fill="#4249cc" d="M143 94 168 95 120 154Z"/>
        <path fill="#955fff" d="M87 154 72 95 120 154Z"/>
        <path fill="#72f0ff" d="M153 154 168 95 120 154Z"/>
        <path fill="#4346cb" d="M87 154 120 154 120 202Z"/>
        <path fill="#a88dff" d="M153 154 120 154 120 202Z"/>
        <path fill="white" stroke="none" d="M102 63l4 26 24 5-24 3-4 27-4-26-23-4 23-4Z"/>
      </g>
    </svg>
  </div>`;
}

export function initArt() {
  const paint=document.getElementById('paint');
  paint.addEventListener('error',()=>paintSky(paint),{once:true});
  paint.src='assets/sky-garden.webp';
  for (const b of document.querySelectorAll('.tabs button')) b.querySelector('i').innerHTML=icon(b.dataset.go);
  for (const k of ['coin','luck','rolls']) document.querySelector('.chip.'+k+' i').innerHTML=icon(k);
  for (const q of ['.login-card','.roller']) document.querySelector(q).insertAdjacentHTML('afterbegin',crest());
  const sky=document.getElementById('sky');
  for(let i=0;i<30;i++){
    const mote=document.createElement('i');
    mote.style.cssText='left:'+((i*67)%100)+'%;top:'+((i*43)%95)+'%;animation-delay:-'+i*.76+'s';
    sky.append(mote);
  }
}

// 粒子はCSSで短時間だけ描画し、オートロール中も残さない。
export function scatter(parent, tier, large=false) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || !parent.getClientRects().length) return;
  const count=large?24+5*tier:8+2*tier;
  for(let i=0;i<count;i++) {
    const a=i/count*Math.PI*2, r=(.24+.24*Math.random())*(large?Math.min(1500,innerWidth+innerHeight):parent.clientWidth);
    const p=document.createElement('i');
    p.className='shard'; p.setAttribute('aria-hidden','true');
    p.style.cssText='--x:'+Math.cos(a)*r+'px;--y:'+Math.sin(a)*r*.74+'px;--s:'+(1+Math.random()*1.8)+';--a:'+(i*32)+'deg';
    parent.append(p);
    for(const evt of ['animationend','animationcancel']) p.addEventListener(evt,()=>p.remove(),{once:true});
  }
}
