// 立体モデルとステージ。テクスチャは開戦時に一度だけ作り、同じ形の背景物は一括で描画する。
import * as T from '../../vendor/three.module.min.js';
import { ARENA_R } from './sim.js?v=1.17.0';

import { landscape, gateSurface } from './garden.js?v=1.17.0';

const TAU = Math.PI*2;
const palettes = {
  grass:   ['#215359','#183b47','#77ffe3','#ecd797','#498998'],
  station: ['#43416b','#29264b','#ffb45a','#ffde9b','#77699c'],
  rift:    ['#235180','#162953','#5beaff','#d2faff','#5286b7'],
  shrine:  ['#733f48','#372435','#ff8258','#ffcf88','#b85952'],
  void:    ['#322453','#100e28','#c695ff','#eee1ff','#4a247f'],
  nebula:  ['#4a2a6a','#1c0d33','#ff9ee8','#ffe3f6','#6a3a9a'],
  abyss:   ['#2f4440','#0f1f1d','#e8c070','#f5e2b0','#365a50'],
  apex:    ['#8a7448','#3a2c12','#fff1b8','#ffffff','#c8a860'],
  dream:   ['#6a5a9a','#241a40','#b8f0ff','#ffe6ff','#8a7ac0']
};
// フィールドの地面の色（草・石畳など）
const GROUND = {
  grass: ['#3f8a4e', '#4f9e58', '#2f6e40'], station: ['#5a5470', '#6a6480', '#48425e'], rift: ['#2f6a8a', '#3a7c9e', '#214f6a'],
  shrine: ['#8a5040', '#9c6048', '#6a3a30'], void: ['#2a2040', '#352a52', '#1a1430'], nebula: ['#5a3a7a', '#6c4a8e', '#41285c'],
  abyss: ['#3e5248', '#4a6054', '#2c3c34'], apex: ['#c8b078', '#d8c290', '#a8905a'],
  dream: ['#7a6aa8', '#8a7ab8', '#5a4a88'],
};

function texture(keep,n,draw) {
  const c=document.createElement('canvas');
  c.width=c.height=n;
  const g=c.getContext('2d');
  g.translate(n/2,n/2);
  draw(g);
  const tex=keep(new T.CanvasTexture(c));
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
function path(g,...p) {
  g.beginPath();g.moveTo(p[0],p[1]);
  for(let i=2;i<p.length;i+=2) g.lineTo(p[i],p[i+1]);
  g.closePath();g.fill();
}
function circle(g,r,w,c) {
  g.strokeStyle=c; g.lineWidth=w; g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
}
function points(g,n,fn) {
  g.save();
  for(let i=0;i<n;i++) {fn(i);g.rotate(TAU/n);}
  g.restore();
}
function disc(keep,colors,area,rand) {
  const [stone,deep,light,gold]=colors;
  return texture(keep,1536,g=>{
    const bg=g.createRadialGradient(0,0,40,0,0,768);
    bg.addColorStop(0,deep);bg.addColorStop(.45,stone);bg.addColorStop(1,deep);
    g.fillStyle=bg;g.fillRect(-768,-768,1536,1536);
    // 円形の石畳。段ごとに継ぎ目をずらす。
    for(let j=0;j<9;j++) {
      const r=92+j*81,n=(j+2)*5;
      g.rotate(.19);
      points(g,n,()=>{
        g.globalAlpha=.015+rand()*.06;
        g.fillStyle=rand()>.5?'#9bbfff':'#05091a';
        g.beginPath();g.arc(0,0,r,0,TAU/n);g.arc(0,0,r-81,TAU/n,0,true);g.closePath();g.fill();
        g.strokeStyle='#000';g.globalAlpha=.25;g.lineWidth=1.6;g.stroke();
        g.strokeStyle='#fff';g.globalAlpha=.08;g.translate(0,2);g.stroke();g.translate(0,-2);
      });
      g.rotate(-.19);
    }
    g.globalAlpha=1;
    for(let j=0;j<24000;j++){
      g.fillStyle=j%2?'#00000011':'#ffffff11';
      g.fillRect(rand()*1536-768,rand()*1536-768,rand()*4,rand()*2);
    }
    // 方位盤と八芒星
    for(const r of [78,182,217,235,432,444,666,719,745]) circle(g,r,r===235?4:2,gold+(r<300?'88':'53'));
    points(g,8,i=>{
      const r=i%2?157:209;
      g.fillStyle=gold+'66';path(g,0,0,-32,67,0,r);
      g.fillStyle=light+'42';path(g,0,0,32,67,0,r);
      g.fillStyle=gold+'8c';path(g,0,241,7,259,0,290,-7,259);
      g.fillStyle=light+'61';path(g,0,304,2,377,0,417,-2,377);
      g.beginPath();g.arc(0,321,118,0,TAU);g.strokeStyle=light+'2c';g.stroke();
      g.fillStyle=gold+'85';path(g,0,414,14,438,0,462,-14,438);
      g.fillStyle=deep;path(g,0,425,8,438,0,451,-8,438);
    });
    points(g,120,i=>{
      g.fillStyle=gold+(i%5?'75':'c7');
      g.fillRect(-1,220,2,i%5?6:13);g.fillRect(-1,722,2,i%5?9:20);
      if(i%5===0){g.fillStyle=light+'b5';path(g,0,672,10,692,0,713,-10,692);}
    });
    points(g,24,()=>{
      g.lineWidth=1.7;g.strokeStyle=light+'49';g.beginPath();g.moveTo(-90,659);g.lineTo(0,622);g.lineTo(90,659);g.stroke();
      g.fillStyle=gold+'5c';path(g,0,574,6,602,0,615,-6,602);
    });
    circle(g,33,3,gold);circle(g,44,2,light);
    if(area==='grass'||area==='shrine'){
      for(let j=0;j<400;j++){
        g.rotate(rand()*TAU);
        g.fillStyle=(area==='grass'?'#a6ffb5':'#ffc5cc')+(j%3?'51':'92');
        const r=470+rand()*270;
        path(g,0,r,4,r-5,11,r-6,7,r);
      }
    }
    g.shadowBlur=18;g.shadowColor=light;
    circle(g,753,6,light);circle(g,763,2,gold);
  });
}

export function createArt(scene,area,keep,reduced,field) {
  if(field) return createField(scene,field,keep,reduced);
  let seed=1905;
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  const id=area.id, colors=palettes[id] || palettes.grass;
  const [,deep,light,gold,haze]=colors;
  const geo={
    rock:keep(new T.DodecahedronGeometry(1,0)),
    gem:keep(new T.OctahedronGeometry(1)),
    cone:keep(new T.ConeGeometry(1,1,7)),
    drum:keep(new T.CylinderGeometry(1,1,1,10)),
    box:keep(new T.BoxGeometry(1,1,1)),
    ball:keep(new T.SphereGeometry(1,14,9))
  };
  const glow=texture(keep,128,g=>{
    const fill=g.createRadialGradient(0,0,0,0,0,64);
    for(const [t,c] of [[0,'white'],[.14,'#ffffffc0'],[.42,'#ffffff38'],[1,'#ffffff00']]) fill.addColorStop(t,c);
    g.fillStyle=fill;g.fillRect(-64,-64,128,128);
  });
  const rune=texture(keep,256,g=>{
    circle(g,120,3,'white');circle(g,103,1,'white');
    points(g,12,()=>{g.fillStyle='white';path(g,0,82,6,108,0,126,-6,108)});
  });
  const warning=texture(keep,256,g=>{
    g.fillStyle='#ffffff52';g.fillRect(-128,-128,256,256);
    circle(g,124,8,'white');circle(g,111,2,'white');
    points(g,16,()=>{g.fillStyle='#ffffffe0';path(g,0,82,-6,104,6,104);});
  });
  const floor=new T.Mesh(keep(new T.CircleGeometry(ARENA_R+.36,128)),keep(new T.MeshBasicMaterial({map:disc(keep,colors,id,rand)})));
  floor.rotation.x=-Math.PI/2;scene.add(floor);
  const base=new T.Mesh(keep(new T.CylinderGeometry(18.4,17.8,1.4,96)),keep(new T.MeshLambertMaterial({color:deep})));
  base.position.y=-.72;scene.add(base);
  scene.fog=new T.Fog(haze,23,52);
  scene.background=new T.Color(haze);
  scene.add(new T.HemisphereLight(0xe1f8ff,0x9383bf,1.65));
  const sun=new T.DirectionalLight(0xffefc9,2.05);
  sun.position.set(-6,14,8);scene.add(sun);
  const rim=new T.DirectionalLight(light,2.25);
  rim.position.set(4,5,-8);scene.add(rim);

  // 風景のオブジェクトを形状・照明方式別にまとめる
  const batches=new Map(), matrix=new T.Object3D();
  function add(shape,color,x,y,z,w,h,d,yaw=0,lit=false,lean=0) {
    const key=shape+lit;
    if(!batches.has(key)) batches.set(key,{shape,lit,list:[]});
    matrix.position.set(x,y,z);matrix.scale.set(w,h,d);matrix.rotation.set(0,yaw,lean);matrix.updateMatrix();
    batches.get(key).list.push([matrix.matrix.clone(),new T.Color(color)]);
  }
  function around(count,r,fn){
    for(let i=0;i<count;i++){
      const a=i*TAU/count,x=Math.sin(a)*r,z=Math.cos(a)*r;
      if(z<14||r>29)fn(x,z,a,i);
    }
  }
  around(44,40,(x,z,a)=>{
    const h=6+rand()*16;
    if(id==='station'){
      add('box',deep,x,h/2-4,z,5,h,6,a);
      for(let k=1;k<h-1;k+=1.6) if(rand()>.3) add('box',gold,x,k-4,z,5.1,.32,6.1,a,true);
    }else if(id==='void'||id==='rift'){
      add('gem',rand()>.5?deep:light,x,rand()*13,z,1.9,h*.8,1.9,a,false,.3);
    }else add('cone',deep,x,-4,z,9,h,9,a);
  });
  if(id==='grass'||id==='shrine'){
    around(67,25,(x,z,a)=>{
      const s=rand()*1.3+.6;
      add('drum','#282239',x,0,z,.21,s*4,.21);
      for(let j=0;j<3;j++) {
        const w=(1.8-j*.38)*s;
        add('cone',id==='grass'?['#124059','#146065','#298071'][j]:['#561e3b','#902641','#c6414d'][j],x,(1.5+j)*s,z,w,3*s,w,a);
      }
    });
    around(142,20,(x,z,a,i)=>{
      const s=.35+rand()*.86;
      add('rock',i%2?deep:'#344a65',x,-.18,z,s,s,s,a);
      for(let j=0;j<4;j++) add('cone',id==='grass'?'#41967c':'#d86558',x+rand()-.5,.4,z+rand()-.5,.18,1+rand(),.18,a,false,rand()-.5);
    });
  }
  if(id==='shrine'){
    for(const x of [-4,4]){
      add('drum','#d74128',x,3,-21,.46,9,.46);
      add('drum','#31203e',x,.65,-21,.58,1.4,.58);
      add('drum',gold,x,6.2,-21,.5,.18,.5,0,true);
    }
    add('box','#f25233',0,5.7,-21,11,.52,.6);
    add('box','#c33320',0,7.3,-21,12,.8,.9);
    add('box','#221935',0,7.9,-21,13,.56,1.4);
    add('box',gold,0,6.4,-20.6,1.2,1.65,.2);
  }
  if(id==='station'){
    for(const z of [-20,-22]) add('box',gold,0,.08,z,64,.13,.18,0,true);
    for(let x=-30;x<=30;x++) add('box','#948697',x,-.22,-21,.4,.35,3.5);
    for(let i=-2;i<=2;i++){
      const x=8.5*i;
      add('box','#383864',x,1.5,-24,8.3,3.7,3.6);
      add('box',light,x,.62,-24,8.37,.25,3.76,0,true);
      for(let j=-3;j<=3;j++) add('box',gold,x+j,2,-22.13,.76,1.25,.2,0,true);
    }
  }
  if(id==='void'||id==='rift'){
    for(let j=0;j<3;j++){
      const hoop=new T.Mesh(keep(new T.TorusGeometry(6+j*.65,.076,6,80)),keep(new T.MeshBasicMaterial({color:j===1?gold:light})));
      hoop.rotation.y=(j-1)*.52;hoop.position.set(0,4,-25);scene.add(hoop);
    }
  }
  const lanterns=[];
  const bloom=keep(new T.SpriteMaterial({map:glow,color:light,transparent:true,opacity:.84,depthWrite:false,blending:T.AdditiveBlending}));
  around(16,19.35,(x,z,a)=>{
    const h=id==='void'?3:2;
    add('drum',deep,x,h/2-.35,z,.45,h+.7,.45);
    for(const y of [.05,h-.28,h])add('drum',gold,x,y,z,.53,.1,.53,a,true);
    add('gem',light,x,h+.8,z,.35,.63,.35,a,true);
    const s=new T.Sprite(bloom);s.position.set(x,h+.8,z);s.scale.setScalar(3);scene.add(s);lanterns.push(s);
  });
  around(110,18.8,(x,z,a,i)=>{
    add('box',deep,x,-.43,z,1.1,.88,.89,a);
    if(i%2===0)add('box',light,x,.04,z,.55,.04,.18,a,true);
  });
  for(const {shape,lit,list} of batches.values()){
    const mat=keep(lit?new T.MeshBasicMaterial():new T.MeshLambertMaterial({flatShading:true}));
    const batch=keep(new T.InstancedMesh(geo[shape],mat,list.length));
    list.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c);});
    scene.add(batch);
  }
  const dustGeo=keep(new T.BufferGeometry()),pos=[];
  for(let i=0;i<430;i++)pos.push(rand()*54-27,rand()*12-1,rand()*54-27);
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const motes=new T.Points(dustGeo,keep(new T.PointsMaterial({map:glow,color:id==='shrine'?gold:light,transparent:true,opacity:.8,size:.3,blending:T.AdditiveBlending,depthWrite:false})));
  scene.add(motes);
  function tick(now){
    if(reduced)return;
    motes.rotation.y=now*.000026;motes.position.y=Math.sin(now*.00071)*.95;
    lanterns.forEach((s,i)=>s.scale.setScalar(3+.45*Math.sin(i+now*.003)));
  }
  return {tick,geo,glow,rune,warning,light,id};
}


// ---------- 箱庭マップ（浮島） ----------
function roundRect(w,d,r){
  const s=new T.Shape();
  s.moveTo(-w+r,-d);s.lineTo(w-r,-d);s.quadraticCurveTo(w,-d,w,-d+r);s.lineTo(w,d-r);s.quadraticCurveTo(w,d,w-r,d);
  s.lineTo(-w+r,d);s.quadraticCurveTo(-w,d,-w,d-r);s.lineTo(-w,-d+r);s.quadraticCurveTo(-w,-d,-w+r,-d);
  return s;
}
export function textSprite(keep,text,{color='#fff',size=44,sub='',subColor='#cfe',bg='rgba(6,10,26,.55)'}={}){
  const c=document.createElement('canvas'),g=c.getContext('2d');
  const font=`900 ${size}px "Zen Kaku Gothic New",system-ui,sans-serif`,sfont=`700 ${Math.round(size*.62)}px "Zen Kaku Gothic New",system-ui,sans-serif`;
  g.font=font;const w1=g.measureText(text).width;g.font=sfont;const w2=sub?g.measureText(sub).width:0;
  const W=Math.ceil(Math.max(w1,w2)+size*.9),H=Math.ceil(size*(sub?2.05:1.35));
  c.width=W;c.height=H;
  g.fillStyle=bg;g.beginPath();g.roundRect(0,0,W,H,H*.3);g.fill();
  g.textAlign='center';g.textBaseline='middle';
  if(sub){g.font=sfont;g.fillStyle=subColor;g.fillText(sub,W/2,size*.58);}
  g.font=font;g.fillStyle=color;g.shadowColor='#000';g.shadowBlur=6;g.fillText(text,W/2,sub?size*1.42:H/2);
  const tex=keep(new T.CanvasTexture(c));tex.colorSpace=T.SRGBColorSpace;
  const sp=new T.Sprite(keep(new T.SpriteMaterial({map:tex,transparent:true,depthTest:false,fog:false})));
  sp.renderOrder=20;sp.userData.aspect=W/H;sp.scale.set(.0105*W,.0105*H,1);
  return sp;
}
function groundTex(keep,id,rand){
  const [a,b,c]=GROUND[id]||GROUND.grass;
  return texture(keep,512,g=>{
    g.fillStyle=a;g.fillRect(-256,-256,512,512);
    const tiled=id==='station'||id==='shrine'||id==='abyss'||id==='apex';
    if(tiled){
      for(let y=-256;y<256;y+=64)for(let x=-256;x<256;x+=64){
        g.fillStyle=rand()>.5?b:c;g.globalAlpha=.55;g.fillRect(x+2,y+2,60,60);
        g.globalAlpha=.35;g.strokeStyle='#00000055';g.lineWidth=3;g.strokeRect(x+1,y+1,62,62);
      }
    }
    g.globalAlpha=1;
    for(let i=0;i<5000;i++){g.fillStyle=i%3?b+'66':c+'88';const s=rand()*5+1;g.fillRect(rand()*512-256,rand()*512-256,s,s*(tiled?1:2.4));}
    if(!tiled)for(let i=0;i<260;i++){g.fillStyle=rand()>.5?'#ffffff22':b;g.beginPath();g.arc(rand()*512-256,rand()*512-256,rand()*10+3,0,TAU);g.fill();}
  });
}
function createField(scene,F,keep,reduced){
  const map=F.map;let seed=1905+map.seed*977;
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  const id=map.area,colors=palettes[id]||palettes.grass,[stone,deep,light,gold,haze]=colors;
  const {w,d}=map;
  const geo={rock:keep(new T.DodecahedronGeometry(1,0)),gem:keep(new T.OctahedronGeometry(1)),cone:keep(new T.ConeGeometry(1,1,7)),drum:keep(new T.CylinderGeometry(1,1,1,10)),box:keep(new T.BoxGeometry(1,1,1)),ball:keep(new T.SphereGeometry(1,14,9))};
  const glow=texture(keep,128,g=>{const f=g.createRadialGradient(0,0,0,0,0,64);for(const [t,c] of [[0,'white'],[.14,'#ffffffc0'],[.42,'#ffffff38'],[1,'#ffffff00']])f.addColorStop(t,c);g.fillStyle=f;g.fillRect(-64,-64,128,128);});
  const rune=texture(keep,256,g=>{circle(g,120,3,'white');circle(g,103,1,'white');points(g,12,()=>{g.fillStyle='white';path(g,0,82,6,108,0,126,-6,108)});});
  const warning=texture(keep,256,g=>{g.fillStyle='#ffffff52';g.fillRect(-128,-128,256,256);circle(g,124,8,'white');circle(g,111,2,'white');points(g,16,()=>{g.fillStyle='#ffffffe0';path(g,0,82,-6,104,6,104);});});
  // 地面と崖
  const shape=roundRect(w+1.6,d+1.6,5);
  const tex=groundTex(keep,id,rand);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1/9,1/9);
  const top=new T.Mesh(keep(new T.ShapeGeometry(shape,24)),keep(new T.MeshLambertMaterial({map:tex})));
  top.rotation.x=-Math.PI/2;scene.add(top);
  const cliff=new T.Mesh(keep(new T.ExtrudeGeometry(shape,{depth:5,bevelEnabled:true,bevelSize:.8,bevelThickness:.8,bevelSegments:2,curveSegments:24})),keep(new T.MeshLambertMaterial({color:deep,flatShading:true})));
  cliff.rotation.x=Math.PI/2;cliff.position.y=-.86;scene.add(cliff); // 面取りの厚み(.8)ぶん下げて、上面を地面のすぐ下にする
  const under=new T.Mesh(keep(new T.ConeGeometry(Math.min(w,d)*1.05,Math.min(w,d)*1.1,9)),keep(new T.MeshLambertMaterial({color:deep,flatShading:true})));
  under.rotation.x=Math.PI;under.position.y=-5.5-Math.min(w,d)*.55;under.scale.set(w/Math.min(w,d),1,d/Math.min(w,d));scene.add(under);
  scene.fog=new T.Fog(haze,38,95);scene.background=new T.Color(haze);
  scene.add(new T.HemisphereLight(0xe1f8ff,0x9383bf,1.6));
  const sun=new T.DirectionalLight(0xffefc9,2);sun.position.set(-8,16,10);scene.add(sun);
  const back=new T.DirectionalLight(light,1.8);back.position.set(6,6,-10);scene.add(back);

  const batches=new Map(),mx=new T.Object3D();
  function add(shape,color,x,y,z,sw,sh,sd,yaw=0,lit=false,lean=0){
    const key=shape+lit;if(!batches.has(key))batches.set(key,{shape,lit,list:[]});
    mx.position.set(x,y,z);mx.scale.set(sw,sh,sd);mx.rotation.set(0,yaw,lean);mx.updateMatrix();
    batches.get(key).list.push([mx.matrix.clone(),new T.Color(color)]);
  }
  const garden=landscape(scene,F,keep,glow,add,light,haze,reduced,top.geometry);
  const P=F.portals||[];
  const nearPortal=(x,z,r=5.5)=>P.some(p=>Math.hypot(p.pos.x-x,p.pos.z-z)<r);
  const nearCenter=(x,z)=>map.kind!=='field'&&Math.hypot(x,z)<Math.min(w,d)*.55;
  // 縁に沿って景色を並べる
  function rim(step,inset,fn){
    const per=[[-w,-d,w,-d],[w,-d,w,d],[w,d,-w,d],[-w,d,-w,-d]];
    for(const [x0,z0,x1,z1] of per){
      const L=Math.hypot(x1-x0,z1-z0),n=Math.floor(L/step);
      for(let i=0;i<n;i++){
        const t=(i+.5+(rand()-.5)*.6)/n;let x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
        const nx=x0===x1?(x0>0?-1:1):0,nz=z0===z1?(z0>0?-1:1):0;
        x+=nx*(inset+rand()*1.4);z+=nz*(inset+rand()*1.4);
        if(nearPortal(x,z))continue;fn(x,z,rand()*TAU);
      }
    }
  }
  const tree=(x,z,a)=>{
    const s=.7+rand()*.7;
    garden.shadow(x,z,3*s);
    if(id==='grass'||id==='shrine'||id==='nebula'){
      add('drum','#3a2a20',x,s*1.1,z,.22*s,2.2*s,.22*s);
      const cols=id==='grass'?['#103d50','#16615d','#2e9880']:id==='shrine'?['#8a2a3a','#c04050','#ff8aa0']:['#6a3aa0','#a060d0','#ff9ee8'];
      for(let j=0;j<3;j++)add('cone',cols[j],x,(2+j*.9)*s,z,(1.7-j*.42)*s,2.2*s,(1.7-j*.42)*s,a);
    }else if(id==='station'){
      add('box',deep,x,1.6*s,z,1.6,3.2*s,1.6,a);add('box',gold,x,3.3*s,z,1.7,.2,1.7,a,true);
    }else if(id==='abyss'){
      add('drum','#5a4a30',x,2*s,z,.5*s,4*s,.5*s);add('drum',gold,x,4*s,z,1.1*s,.25,1.1*s,a,true);
    }else if(id==='apex'){
      add('drum','#f4ecd8',x,2.2*s,z,.42*s,4.4*s,.42*s);add('box',gold,x,4.5*s,z,1.1*s,.3,1.1*s,a,true);
    }else if(id==='dream'){
      add('drum','#e8dcff',x,1.3*s,z,.2*s,2.6*s,.2*s);
      for(let j=0;j<3;j++)add('ball',['#c8b8ff','#ffd6f4','#b8f0ff'][j],x+(j-1)*.7*s,(2.8+(j%2)*.5)*s,z+(j%2-.5)*.6*s,(1.1-j*.15)*s,.8*s,(1.1-j*.15)*s,a);
    }else add('gem',rand()>.5?light:deep,x,1.4*s,z,.7*s,2.6*s,.7*s,a,false,.25);
  };
  rim(3.2,.8,tree);
  rim(2.2,2.6,(x,z,a)=>{const s=.35+rand()*.6;add('rock',rand()>.5?stone:deep,x,s*.3,z,s,s*.8,s,a);});
  // 中の小物（歩くのを邪魔しない低いもの）
  const nIn=map.kind==='hub'?0:map.kind==='field'?Math.round(w*d/9):Math.round(w*d/22);
  for(let i=0;i<nIn;i++){
    const x=(rand()*2-1)*(w-4),z=(rand()*2-1)*(d-4);
    if(nearPortal(x,z,4)||nearCenter(x,z))continue;
    if(id==='grass'||id==='shrine'||id==='nebula')for(let j=0;j<3;j++)add('cone',id==='grass'?'#5ab86a':id==='shrine'?'#e07060':'#c890ff',x+rand()-.5,.3,z+rand()-.5,.12,.6+rand()*.5,.12,0,false,rand()-.5);
    else if(rand()>.5)add('rock',stone,x,.12,z,.4+rand()*.4,.25,.4+rand()*.4,rand()*TAU);
    else add('gem',light,x,.25,z,.14,.32,.14,rand()*TAU,true);
  }
  // エリアの目印
  if(id==='station'&&map.kind!=='hub'){for(const z of [-d+5.2,-d+6.6])add('box',gold,0,.05,z,w*2-6,.1,.16,0,true);for(let x=-w+3;x<w-3;x+=1.1)add('box','#8a7c8c',x,.02,-d+5.9,.32,.1,2.2);}
  if(id==='shrine'&&map.kind==='boss'){for(const x of [-3.5,3.5]){add('drum','#d74128',x,3,-d+3,.4,6,.4);}add('box','#f25233',0,6.1,-d+3,9,.45,.5);add('box','#2a1a30',0,6.6,-d+3,10,.4,.9);}
  if(id==='dream'){for(let j=0;j<4;j++)add('ball',j%2?gold:light,-w+5+j*(w*2-10)/3,7+(j%3)*2,-d-4-(j%2)*2,1+j%2,1+j%2,1+j%2,0,true);}
  if(id==='abyss'){for(let j=0;j<3;j++){const gear=new T.Mesh(keep(new T.TorusGeometry(2.4+j,.35,6,10)),keep(new T.MeshLambertMaterial({color:j%2?gold:'#6a5a3a',flatShading:true})));gear.position.set(-w+6+j*5,5+j,-d-3);scene.add(gear);}}
  // 闘技場：円形の石畳と柱
  if(map.kind==='arena'){
    const disc=new T.Mesh(keep(new T.CircleGeometry(Math.min(w,d)-1.5,96)),keep(new T.MeshLambertMaterial({color:stone})));disc.rotation.x=-Math.PI/2;disc.position.y=.03;scene.add(disc);
    for(let i=0;i<12;i++){const a=i*TAU/12,r=Math.min(w,d)-1;add('box',deep,Math.sin(a)*r,1.8,Math.cos(a)*r,.9,3.6,.9,a);add('gem',light,Math.sin(a)*r,4.1,Math.cos(a)*r,.35,.6,.35,a,true);}
    const ring=new T.Mesh(keep(new T.RingGeometry(Math.min(w,d)-1.9,Math.min(w,d)-1.6,96)),keep(new T.MeshBasicMaterial({color:gold,side:T.DoubleSide})));ring.rotation.x=-Math.PI/2;ring.position.y=.05;scene.add(ring);
  }
  if(map.kind==='boss'||map.kind==='tower'){
    const ring=new T.Mesh(keep(new T.RingGeometry(7.6,8,80)),keep(new T.MeshBasicMaterial({color:light,transparent:true,opacity:.6,side:T.DoubleSide})));ring.rotation.x=-Math.PI/2;ring.position.y=.05;scene.add(ring);
  }
  for(const {shape,lit,list} of batches.values()){
    const mat=keep(lit?new T.MeshBasicMaterial():new T.MeshLambertMaterial({flatShading:true}));
    const batch=keep(new T.InstancedMesh(geo[shape],mat,list.length));
    list.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c);});scene.add(batch);
  }
  // ポータル
  const portalFx=[];
  for(const p of P){
    const g=new T.Group();g.position.set(p.pos.x,0,p.pos.z);g.rotation.y=p.pos.face;
    const col=new T.Color(p.locked?'#8a8fa6':p.color||light);
    const rim=new T.Mesh(keep(new T.TorusGeometry(1.89,.21,8,48)),keep(new T.MeshLambertMaterial({color:0x263656,flatShading:true})));
    rim.position.y=2.14;g.add(rim);
    const ring=new T.Mesh(keep(new T.TorusGeometry(1.69,.065,8,64)),keep(new T.MeshBasicMaterial({color:col})));
    ring.position.y=2.14;g.add(ring);
    const disc=new T.Mesh(keep(new T.CircleGeometry(1.69,64)),gateSurface(keep,col,p.locked));
    disc.position.y=2.14;g.add(disc);
    const jewels=keep(new T.InstancedMesh(geo.gem,ring.material,8));
    ring.add(jewels);
    for(let i=0;i<8;i++){
      const a=i*TAU/8, r=2.02;
      mx.position.set(Math.sin(a)*r,Math.cos(a)*r,.18);
      mx.rotation.set(0,0,-a);mx.scale.set(.115,.31,.17);
      mx.updateMatrix();jewels.setMatrixAt(i,mx.matrix);
    }
    const pad=new T.Mesh(keep(new T.CircleGeometry(2.1,40)),keep(new T.MeshBasicMaterial({map:rune,color:col,transparent:true,opacity:.7,depthWrite:false})));pad.rotation.x=-Math.PI/2;pad.position.y=.05;g.add(pad);
    const label=textSprite(keep,(p.locked?'🔒 ':'')+p.label,{color:p.locked?'#c8cbe0':'#fff',size:40,sub:p.sub||''});label.position.y=5.07;label.scale.multiplyScalar(1.18);g.add(label);
    scene.add(g);portalFx.push({ring,disc,pad,locked:p.locked});
  }
  // 遠くの星と浮遊する光
  const dustGeo=keep(new T.BufferGeometry()),pos=[];
  for(let i=0;i<500;i++)pos.push((rand()*2-1)*(w+30),rand()*30-12,(rand()*2-1)*(d+30));
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const motes=new T.Points(dustGeo,keep(new T.PointsMaterial({map:glow,color:light,transparent:true,opacity:.75,size:.45,blending:T.AdditiveBlending,depthWrite:false})));
  scene.add(motes);
  function tick(now){
    if(reduced)return;
    motes.rotation.y=now*.00005;
    motes.position.y=1.2*Math.sin(now*.00064);
    motes.material.opacity=.72+.16*Math.cos(now*.0018);
    garden.animate(now);
    portalFx.forEach((f,i)=>{
      if(f.locked)return;
      f.ring.rotation.z=now*.00036+i;
      f.pad.rotation.z=-now*.0006;
      f.disc.material.uniforms.time.value=now*.001;
    });
  }
  return {tick,geo,glow,rune,warning,light,id};
}

// 正面は +Z。肩・マント・剣・翼をそれぞれの付け根で動かす。
export function dressUnit(v,art,tint,keep,reduced) {
  const {body,u}=v,hero=u.kind==='hero';
  const material=(color,gloss=false)=>keep(new T.MeshStandardMaterial({
    color,flatShading:true,roughness:gloss?.36:.74,metalness:gloss?.24:0,emissive:color,emissiveIntensity:.12
  }));
  const main=material(tint,true),gold=material('#ffcd68',true),navy=material('#1a2347'),ink=material('#080f23');
  const ice=keep(new T.MeshBasicMaterial({color:hero?(u.team?'#ff8899':'#b7ffff'):'#ffe28d'}));
  const core=keep(new T.MeshBasicMaterial({color:'#fffde9'}));
  const accent=material(hero?(u.team?'#c53058':'#305bef'):art.light);
  v.mats=[main,accent];
  function group(parent,x,y,z){
    const p=new T.Group();p.position.set(x,y,z);parent.add(p);return p;
  }
  function part(parent,kind,mat,x,y,z,w,h,d,tilt=0){
    const m=new T.Mesh(art.geo[kind],mat);
    m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;parent.add(m);return m;
  }
  function eyes(y,z,ang){
    for(const s of [-1,1]){
      part(body,'gem',ice,s*.17,y,z,.102,.128,.064,s*ang);
      part(body,'gem',core,s*.17,y+.015,z+.05,.048,.07,.024);
    }
  }
  if(hero) {
    const leg=[];
    for(const s of [-1,1]){
      const foot=group(body,s*.205,.61,0);
      part(foot,'rock',navy,0,-.3,.05,.215,.36,.26);
      part(foot,'drum',gold,0,-.26,.04,.213,.085,.213);
      leg.push(foot);
      part(body,'rock',main,s*.46,1.23,0,.29,.28,.32);
      part(body,'rock',navy,s*.56,.92,.15,.19,.24,.2);
      part(body,'gem',gold,s*.48,1.23,.23,.11,.18,.11);
    }
    part(body,'rock',navy,0,.96,0,.52,.57,.4);
    part(body,'gem',main,0,1.08,.31,.32,.4,.15);
    part(body,'drum',gold,0,.77,0,.44,.1,.36);
    // 兜、バイザー、翼の飾り
    part(body,'rock',main,0,1.77,0,.61,.61,.57);
    part(body,'rock',ink,0,1.74,.297,.53,.41,.35);
    part(body,'drum',gold,0,1.397,0,.47,.085,.48);
    eyes(1.75,.621,.12);
    for(const s of [-1,1]){
      part(body,'gem',gold,.49*s,2.01,.05,.118,.43,.19,-.7*s);
      part(body,'gem',main,.54*s,1.9,0,.105,.32,.18,-.94*s);
      part(body,'gem',gold,s*.252,1.96,.5,.28,.068,.08,.36*s);
    }
    part(body,'gem',ice,0,2.045,.47,.11,.19,.103);
    part(body,'gem',accent,0,2.27,-.29,.15,.29,.45).rotation.x=.38;
    const cape=group(body,0,1.43,-.32);
    for(const s of [-1,1]){
      part(cape,'gem',accent,s*.25,-.55,0,.34,.81,.105,s*.23);
      part(cape,'gem',gold,s*.42,-.94,-.05,.068,.25,.064,s*.23);
    }
    part(cape,'gem',gold,0,-.32,-.076,.15,.24,.084);
    part(cape,'gem',ice,0,-.32,-.13,.086,.155,.052);
    // 襟から続くスカーフを節ごとに遅れてなびかせる。
    const scarf=[];
    let joint=group(body,.28,1.46,-.34);
    for(let i=0;i<6;i++){
      part(joint,'box',gold,0,0,-.134,.19-i*.012,.046,.29);
      scarf.push(joint);
      joint=group(joint,0,0,-.263);
    }
    const sword=v.sword=group(body,.57,.94,.22);
    part(sword,'box',gold,0,0,.24,.69,.13,.12);
    part(sword,'gem',ice,0,0,1,.185,.096,.98);
    part(sword,'gem',core,0,.067,1,.065,.057,.94);
    part(sword,'gem',gold,0,0,.31,.224,.156,.25);
    const aura=v.aura=new T.Mesh(keep(new T.PlaneGeometry(2.2,2.2)),keep(new T.MeshBasicMaterial({
      map:art.rune,color:u.team?'#ff5877':tint,transparent:true,depthWrite:false,side:T.DoubleSide
    })));
    aura.rotation.x=-Math.PI/2;aura.position.y=.056;v.root.add(aura);
    if(u.f.tier>=4){
      const halo=group(body,0,2.43,0);
      for(let j=0;j<6;j++)part(halo,'gem',j%2?ice:gold,Math.sin(j*TAU/6)*.72,0,Math.cos(j*TAU/6)*.72,.07,.148,.07);
      v.halo=halo;
    }
    v.pose=(now)=>{
      const t=reduced?0:now;
      const stride=u.moving?Math.sin(t*.016)*.63:0;
      leg[0].rotation.x=stride;leg[1].rotation.x=-stride;
      cape.rotation.x=(u.dash.t>0?1.26:u.moving?.81:.39)+.066*Math.sin(t*.007);
      cape.rotation.z=.09*Math.sin(t*.005);
      const speed=u.dash.t>0?1:u.moving?.68:0;
      scarf.forEach((bone,i)=>{
        const phase=t*(.004+speed*.006)-i*.85;
        bone.rotation.x=(i===0?-.55+speed*.6:0)+.17*Math.sin(phase);
        bone.rotation.y=(i===0?-.82+speed*.71:0)+.12*Math.cos(phase);
      });
      if(v.halo)v.halo.rotation.y=t*.0016;
    };
    return 2.55;
  }

  const boss=u.boss,tank=u.shape==='tank',flying=u.shape==='spd';
  const y=flying?1.24:tank?.94:.73;
  const sc=boss?1.9:u.minion?.75:1;
  body.scale.setScalar(sc);
  const wings=[];
  // エリア固有のボス。機関車・雷太鼓・虚空の眼・竜の顎。
  const bossArea=boss?art.id:null;
  if(bossArea==='station'){
    part(body,'box',navy,0,.96,0,1.53,1.28,1.49);
    part(body,'box',ink,0,1.1,.74,1.39,.55,.14);
    eyes(1.15,.82,.45);
    part(body,'box',gold,0,.76,.81,1.54,.086,.13);
    part(body,'box',accent,0,.4,.8,1.67,.2,.24);
    for(const s of [-1,1]){
      part(body,'box',ice,s*.51,.6,.82,.28,.13,.12);
      part(body,'box',main,s*.72,.95,0,.19,1.15,1.48);
      for(const z of [-.45,.45])part(body,'drum',ink,s*.64,.31,z,.31,.34,.31,Math.PI/2);
    }
  }else if(tank) {
    part(body,'box',navy,0,y,0,1.26,1.13,1.08);
    part(body,'box',main,0,y+.4,0,1.42,.41,1.27);
    part(body,'gem',ice,0,y-.22,.55,.16,.19,.1);
    for(const s of [-1,1]){
      part(body,'rock',main,.82*s,y,0,.39,.5,.52);
      part(body,'rock',navy,.82*s,y-.34,.27,.32,.35,.36);
      part(body,'box',main,.35*s,.26,0,.48,.5,.82);
    }
    eyes(y+.033,.57,.46);
  }else{
    part(body,'ball',main,0,y,0,.77,.68,.73);
    part(body,'ball',ink,0,y+.04,.42,.6,.43,.37);
    if(bossArea==='void'){
      part(body,'ball',ice,0,y+.04,.72,.34,.26,.12);
      part(body,'gem',ink,0,y+.04,.85,.094,.24,.08);
      for(const s of [-1,1])part(body,'gem',navy,s*.81,y+.13,0,.19,.96,.12,-s*.46);
    }else eyes(y+.11,.77,u.shape==='bal'?0:.43);
    if(bossArea==='grass'){
      part(body,'rock',main,0,y-.17,.73,.44,.21,.3);
      for(const s of [-1,1]){
        part(body,'cone',core,s*.23,y-.38,.82,.09,.24,.09,Math.PI);
        part(body,'gem',ink,s*.13,y-.09,1,.044,.055,.041);
      }
    }
    if(bossArea==='shrine'){
      for(let j=-2;j<=2;j++){
        const x=Math.sin(j*.73)*1.22,dy=y+Math.cos(j*.73)*1.21;
        const drum=group(body,x,dy,-.34);
        part(drum,'drum',navy,0,0,0,.39,.28,.39).rotation.x=Math.PI/2;
        part(drum,'drum',gold,0,0,.16,.32,.074,.32).rotation.x=Math.PI/2;
        part(drum,'gem',main,0,0,.21,.17,.17,.04);
      }
    }
    part(body,'gem',accent,0,y+.45,.55,.148,.18,.1);
    for(const s of [-1,1]){
      if(!flying)part(body,'rock',main,s*.41,.2,.21,.29,.22,.4);
      if(flying||u.shape==='atk'||boss){
        part(body,'cone',boss?gold:main,s*.435,y+.64,-.04,.22,.77,.23,-s*.46);
      }else{
        part(body,'gem',accent,.16*s,y+.68,0,.12,.345,.18,-s*.92);
      }
    }
  }
  if(flying||bossArea==='grass'||bossArea==='rift'||(!boss&&u.shape==='atk')){
    for(const s of [-1,1]){
      const wing=group(body,s*.54,y+.06,-.15);
      for(let j=0;j<3;j++){
        part(wing,'gem',j===0?accent:navy,s*(.55-j*.1),.27-j*.21,0,.75-j*.11,.22,.14,s*(.57-j*.27));
      }
      wings.push(wing);
    }
  }
  if(boss&&bossArea!=='shrine'){
    part(body,'drum',gold,0,y+.76,0,.43,.18,.43);
    for(let j=0;j<5;j++){
      part(body,'cone',gold,Math.sin(TAU*j/5)*.32,y+1,Math.cos(TAU*j/5)*.32,.17,.55,.17);
    }
    part(body,'gem',ice,0,y+.88,.44,.1,.2,.08);
  }
  v.pose=now=>{
    const t=reduced?0:now;
    if(flying)v.body.position.y+=.11*Math.sin(t*.006);
    wings.forEach((w,i)=>w.rotation.z=(i?1:-1)*(.15+.4*Math.sin(t*(boss?.008:.016))));
    v.body.rotation.x=u.wind?-.18:u.swingT>0?.18:0;
  };
  return (y+(bossArea==='shrine'?1.62:boss?1.3:1.01))*sc;
}
