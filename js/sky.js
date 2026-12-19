// 山と湖はリサイズ時だけ描く。奥から手前へ、同じ種で地形を再生成。
export function paintSky(backdrop) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', {alpha:false,willReadFrequently:true});
  let nextFrame=0, url;
  if (!g) return;
  const tau = Math.PI * 2;
  function draw() {
    const w = innerWidth, h = innerHeight, scale = Math.min(devicePixelRatio, 1.6, 2300 / w);
    if (!w || !h) return;
    canvas.width = w * scale; canvas.height = h * scale; g.scale(scale, scale);
    let seed = 97;
    const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
    function grad(x,y,X,Y,...colors) {
      const f = g.createLinearGradient(x,y,X,Y);
      colors.forEach((col,i) => f.addColorStop(i/(colors.length-1), col)); return f;
    }
    function glow(x,y,r,c) {
      const l = g.createRadialGradient(x,y,0,x,y,r);
      l.addColorStop(0,c); l.addColorStop(1,c.slice(0,7)+'00');
      g.fillStyle=l; g.fillRect(x-r,y-r,r*2,r*2);
    }
    function poly(color,...pts) {
      g.beginPath(); g.moveTo(pts[0],pts[1]);
      for(let j=2;j<pts.length;j+=2) g.lineTo(pts[j],pts[j+1]);
      g.fillStyle=color; g.fill();
    }
    function star(x,y,r,c) {
      poly(c,x,y-r,x+.15*r,y-.16*r,x+r*.72,y,x+.15*r,y+.16*r,x,y+r,x-.15*r,y+.16*r,x-.72*r,y,x-.15*r,y-.16*r);
    }
    const lake = h*.74;
    g.fillStyle=grad(0,0,0,lake,'#060b24','#121b4c','#1d467d','#337faf','#a3f7eb');
    g.fillRect(0,0,w,h);
    glow(w*.22,lake*.6,h*.62,'#8e51ff63'); glow(w*.91,lake*.46,h*.55,'#00c3e447');
    // オーロラの幕
    g.globalCompositeOperation='lighter';
    for(let band=0;band<2;band++) {
      const col=band?'#37fbdd':'#688fff';
      for(let x=-1;x<w+220;x+=2) {
        const p=x/w, y=h*(.24+.06*band+.11*Math.sin(p*5+band*.3)+.024*Math.cos(p*14));
        const length=h*(.19+.09*Math.sin(p*20+band)+.05*random());
        g.globalAlpha=(.13+.13*Math.cos(11*p))*(.75+.25*random());
        poly(grad(x,y-length,x,y+32,col+'00',col+'55',col+'a0',col+'00'),x-65,y-length,x-62,y-length,x+3,y+32,x,y+32);
      }
    }
    g.globalAlpha=1;
    for(let i=0;i<w*h/970;i++) {
      const x=random()*w, y=random()*lake*.89, r=random();
      g.fillStyle=i%5?'#dafaff9c':'#ffdc94';
      g.fillRect(x,y,1.6*r,1.6*r);
      if(r>.957) {glow(x,y,10,'#82e8ff90'); star(x,y,r>.99?6:3,'#e7ffff');}
    }
    g.globalCompositeOperation='source-over';
    const mx=w*.81,my=h*.2,R=Math.min(w*.056,h*.077);
    glow(mx,my,R*3.7,'#95fcff77');
    g.save(); g.translate(mx,my); g.rotate(.54);
    g.beginPath(); g.arc(0,0,R,0,tau); g.clip();
    g.beginPath(); g.rect(-R,-R,R*2,R*2); g.arc(.37*R,-.33*R,R*.98,0,tau);
    g.fillStyle=grad(0,-R,0,R,'#fffada','#f9fdff','#92edff'); g.fill('evenodd'); g.restore();
    star(mx+.44*R,my-.13*R,R*.38,'#fff7c4');
    function pine(x,y,size,c) {
      g.fillStyle=c; g.fillRect(x-size*.018,y-size*.68,size*.036,size*.68);
      for(let t=0;t<7;t++) {
        const H=y-size+t*size*.115, B=H+size*.3, b=(t+2)*size*.022;
        poly(c,x,H,x-b,B,x,B-size*.07,x+b,B);
      }
    }
    function ridge(layer,col) {
      const Y = (p) => lake - h * (.11+.07*Math.sin(p*10+layer)+.037*Math.sin(p*22+layer*3)+.012*Math.sin(p*67)+.004*Math.cos(p*160)+.007*random()+.105*(1-layer));
      const pts=[0,lake]; let prev=Y(0);
      for(let x=0;x<=w+3;x+=3) {
        const y=Y(x/w); pts.push(x,y);
        if(layer===0 && x%18===0) poly('#b2ffff2b',x,y+2,x+24,y+36,x+7,prev+15,x-10,y+28);
        if(layer>=1) pine(x,y+6,random()*h*.033+7,col);
        prev=y;
      }
      poly(col,...pts,w,lake);
    }
    ridge(0,'#366299');
    // 星見の塔と水道橋
    g.save(); g.translate(w*.142,lake); g.scale(Math.min(w/1050,h/780),Math.min(w/1050,h/780));
    for(let i=-5;i<5;i++) {
      const x=i*43; g.fillStyle='#243d70'; g.fillRect(x,-152,8,156);
      poly('#243d70',x,-160,x+44,-160,x+44,-90,x+34,-131,x+25,-139,x+16,-131,x,-88);
    }
    for(let i=0;i<12;i++) {
      const x=i===11?0:random()*164-82,y=i===11?-302:-162-random()*91, b=i===11?14:6+random()*6;
      const wall=i%2?'#192f60':'#25447d';
      g.fillStyle=wall; g.fillRect(x-b,y,b*2,-y);
      g.fillStyle='#376197'; g.fillRect(x+2,y,b*.8,-y);
      poly('#182754',x-b-4,y+3,x,y-b*3.6,x+b+4,y+3);
      poly('#65c8e6',x,y-b*3.6,x+b+4,y+3,x+b,y+1);
      for(let j=0;j<5;j++) {g.fillStyle=random()>.38?'#ffe99e':'#78e6ff'; g.fillRect(x-3,y+7+j*15,2,7);}
      if(i===11) { glow(x,y-b*3.6,24,'#ffed88'); star(x,y-b*3.6,11,'white'); }
    }
    g.restore();
    ridge(1,'#204478'); ridge(2,'#142951');
    g.fillStyle=grad(0,lake,0,h,'#62c6e4','#215e90','#101934','#060a18');
    g.fillRect(0,lake,w,h-lake);
    // 鏡像は水面直上の帯だけをコピーし、同一キャンバスへの自己描画を避ける。
    const band=document.createElement('canvas');
    band.width=canvas.width;band.height=Math.ceil((h-lake)*scale);
    const src=band.getContext('2d');
    if(src){
      src.drawImage(canvas,0,band.height-Math.round(lake*scale));
      g.save();g.translate(0,h);g.scale(1,-1);g.globalAlpha=.36;
      g.drawImage(band,0,0,w,h-lake);g.restore();
    }
    for(let i=0;i<w*1.4;i++) {
      const x=random()*w,y=lake+random()**2*(h-lake);
      g.fillStyle=Math.abs(x-mx)<random()*w*.08?'#b0ffffaa':'#8cefff45';
      g.fillRect(x,y,random()*28,.7);
    }
    for(const side of [0,1]) {
      g.save(); if(side){g.translate(w,0);g.scale(-1,1);}
      for(let j=0;j<2;j++) {
        const color=j?'#050e23':'#0b1f3f', pts=[0,h];
        for(let x=0;x<w*.47;x+=4) {
          const y=h*(.68+.09*j+.36*(x/(w*.45))+.018*Math.sin(x*.024+side*2)) + random()*6;
          pts.push(x,y);
          if(random()>.4) pine(x,y+14,(1-x/(w*.5))**3*h*(random()*.28+.06),color);
        }
        poly(color,...pts,w*.5,h);
      }
      for(let i=0;i<w*.06;i++) {
        const x=random()*w*.33,y=h*(.7+.34*random()+x/w*.76);
        glow(x,y,9,'#51f8e472'); star(x,y,random()*4+1,'#bdfff3');
      }
      g.restore();
    }
    // 静止した背景は画像として保持し、WebGLと同じ描画面を取り合わないようにする。
    const frame=++nextFrame;
    canvas.toBlob(blob=>{
      if(!blob || frame!==nextFrame) return;
      const previous=url;
      url=URL.createObjectURL(blob);
      backdrop.src=url;
      if(previous) URL.revokeObjectURL(previous);
      canvas.width=canvas.height=1;
    });
  }
  let timer; requestAnimationFrame(draw);
  window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(draw,130);});
}
