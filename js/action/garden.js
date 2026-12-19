// フィールドの環境演出。地面の陰影と道はマップ生成時に一枚に焼き込む。
import * as T from '../../vendor/three.module.min.js';
const TAU = 2 * Math.PI;

export function landscape(scene, F, keep, glow, add, light, haze, reduced, ground) {
  const { w, d, kind, area } = F.map;
  const hub = kind === 'hub';
  let seed = F.map.seed + 238;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = hub ? 1536 : 1024;
  const g = canvas.getContext('2d');
  const half = canvas.width / 2;
  g.translate(half, half);
  g.scale(half/(w+2), half/(d+2));
  function pool(x,z,r,color) {
    const f = g.createRadialGradient(x,z,0,x,z,r);
    f.addColorStop(0,color); f.addColorStop(1,color.slice(0,7)+'00');
    g.fillStyle=f; g.fillRect(x-r,z-r,r*2,r*2);
  }
  const shadow = (x,z,r) => pool(x,z,r,'#041126b0');
  if (hub) {
    g.fillStyle='#205360'; g.fillRect(-w-2,-d-2,2*w+4,2*d+4);
    for(let i=0;i<230;i++) pool((rand()*2-1)*w,(rand()*2-1)*d,2+rand()*7,i%2?'#2ab19d58':'#121c4866');
    for(let i=0;i<36000;i++){
      g.fillStyle=i%2?'#6effc520':'#01143833';
      g.fillRect((rand()*2-1)*(w+2),(rand()*2-1)*(d+2),.04+rand()*.09,.08+rand()*.15);
    }
    // 四方へ伸びる敷石と、円形のモザイク
    const tiles=['#526283','#596f90','#657c98','#576888','#495b7e'];
    function stone() {
      g.fillStyle=tiles[Math.floor(rand()*tiles.length)];g.fill();
      g.strokeStyle='#16294a';g.lineWidth=.065;g.stroke();
      g.strokeStyle='#d4faff50';g.lineWidth=.022;g.stroke();
    }
    for (const {pos} of [...F.portals,{pos:{x:0,z:d+2}}]) {
      const dist=Math.hypot(pos.x,pos.z);
      g.save();g.rotate(Math.atan2(-pos.x,pos.z));
      for(let j=8;j<dist;j++)for(let i=-1;i<=1;i++){
        g.beginPath();g.roundRect(i*1.12-.56,j,1.12,1,.09);stone();
      }
      for(const s of [-1,1]){
        g.fillStyle='#d8b97b';g.fillRect(s*1.58,8,.04,dist-8);
      }
      g.restore();
      pool(pos.x,pos.z,4,'#64fff48a');
    }
    for (let j=0;j<4;j++){
      const r=5.6+j*.86,n=34+j*4;
      for(let i=0;i<n;i++){
        const a=(i+j*.5)*TAU/n,b=a+TAU/n;
        g.beginPath();g.arc(0,0,r,a,b);g.arc(0,0,r+.86,b,a,true);g.closePath();stone();
      }
    }
    for(const r of [5.87,6.42,8.69,8.88]){
      g.strokeStyle='#ffe0a2';g.lineWidth=.055;g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
    }
    for(let i=0;i<24;i++){
      g.rotate(TAU/24);
      g.fillStyle='#ffe0a2';g.beginPath();g.moveTo(0,8.14);g.lineTo(.15,8.47);
      g.lineTo(0,8.8);g.lineTo(-.15,8.47);g.fill();
    }
    shadow(0,0,8);pool(0,0,8,'#2fffffb0');
  }
  // 低い草花は既存のインスタンスにまとめる。
  const flowers = ['grass','shrine','nebula','dream'].includes(area);
  const roads=[...F.portals.map(p=>Math.atan2(p.pos.x,p.pos.z)),0];
  if (flowers) for(let i=0;i<(hub?340:145);i++){
    const x=(rand()*2-1)*(w-2), z=(rand()*2-1)*(d-2);
    if(hub && (Math.hypot(x,z)<9.4 || roads.some(a=>Math.abs(x*Math.cos(a)-z*Math.sin(a))<2.1 && x*Math.sin(a)+z*Math.cos(a)>0)))continue;
    if(!hub && kind!=='field' && Math.hypot(x,z)<13)continue;
    shadow(x,z,1);
    const c=rand()<.4?'#ffcf70':rand()<.5?'#fff3cb':light;
    for(let j=-2;j<=2;j++){
      const X=x+rand()-.5,Z=z+rand()-.5,h=.22+rand()*.39;
      add('cone',area==='grass'?(j%2?'#52bd8c':'#228278'):'#a66aab',X,h*.42,Z,.085,h,.1,rand()*TAU,false,j*.32);
      if(j%2===0)add('rock',c,X-j*.12,h*.85,Z,.091,.072,.091,0,true);
    }
  }
  if(!hub){
    for(let i=0;i<65;i++)pool((rand()*2-1)*w,(rand()*2-1)*d,3+rand()*8,i%2?'#06173945':'#ffecae20');
    for(const p of F.portals)pool(p.pos.x,p.pos.z,5,p.locked?'#0f142675':'#72fff88c');
  }
  const map=keep(new T.CanvasTexture(canvas));
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.offset.set(.5,.5);map.repeat.set(.5/(w+2),.5/(d+2));
  const sheet=new T.Mesh(ground,keep(new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})));
  sheet.rotation.x=-Math.PI/2;sheet.position.y=.007;sheet.renderOrder=-2;scene.add(sheet);

  // 地平線と遠景の浮島
  const sky=document.createElement('canvas');sky.width=2;sky.height=256;
  const ctx=sky.getContext('2d'), grad=ctx.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,hub?'#404987':haze);grad.addColorStop(.35,hub?'#93d8f9':light);grad.addColorStop(1,'#171d50');
  ctx.fillStyle=grad;ctx.fillRect(0,0,2,256);
  scene.background=keep(new T.CanvasTexture(sky));scene.background.colorSpace=T.SRGBColorSpace;
  scene.fog=new T.Fog(hub?'#82acdc':haze,30,83);
  for(let i=0;i<54;i++){
    const a=i*TAU/54,r=46+rand()*24,x=Math.sin(a)*r,z=Math.cos(a)*r,h=rand()*8-9,s=2+rand()*6;
    add('rock',hub?'#26345d':'#273050',x,h-1.7*s,z,s,2*s,s,a);
    add('gem',light,x,h+s*.37,z,.38,1.8,.38,a,true);
  }
  function halo(x,y,z,size,color) {
    const sp=new T.Sprite(keep(new T.SpriteMaterial({map:glow,color,blending:T.AdditiveBlending,depthWrite:false,transparent:true})));
    sp.position.set(x,y,z);sp.scale.setScalar(size);scene.add(sp);return sp;
  }
  let animate = ()=>{};
  if(hub){
    for(const [x,z] of [[-8,6],[8,6],[-8,-6],[8,-6],[-14,0],[14,0]]){
      shadow(x,z,1.6);pool(x,z,4,'#ffad4980');
      add('drum','#1a2748',x,1.26,z,.105,2.5,.105);
      for(const [y,r,h] of [[.2,.37,.4],[.44,.25,.12],[2.41,.41,.13],[3.18,.39,.09]])
        add('drum','#dea758',x,y,z,r,h,r);
      add('drum','#fff1a2',x,2.8,z,.27,.68,.27,0,true);
      add('cone','#243459',x,3.41,z,.52,.47,.52);
      add('gem','#ffcd69',x,3.71,z,.09,.26,.09,0,true);
      for(const s of [-1,1])add('box','#47334a',x+s*.26,2.8,z,.05,.71,.05);
      halo(x,2.82,z,3.6,'#ffb136');
    }
    animate=fountain(scene,keep,glow,halo,reduced);
  }
  // 風で流れる葉・花弁・火の粉は一回の描画にまとめる。
  if (reduced) return {shadow,animate};
  const count=120, petal=area==='shrine'||area==='nebula'||area==='dream';
  const flecks=keep(new T.InstancedMesh(keep(new T.OctahedronGeometry(1)),
    keep(new T.MeshBasicMaterial({color:petal?'#ffe1ef':hub?'#ffdf93':light})),count));
  const seeds=Array.from({length:count},()=>[rand()*w*2,rand()*14,rand()*d*2,rand()]);
  const obj=new T.Object3D();
  flecks.frustumCulled=false;
  scene.add(flecks);
  return {shadow, animate(now){
    animate(now);
    const t=now*.001;
    for(let i=0;i<count;i++){
      const [x,y,z,k]=seeds[i],phase=i+t*(.55+k);
      const height=(y+t*(.6+k))%14;
      const size=(.04+k*.067)*Math.min(1,height,14-height);
      obj.position.set((x+t*.7)%(2*w)-w+Math.sin(phase),petal?14-height:height,z-d+Math.cos(phase));
      obj.rotation.set(phase,phase*1.5,phase*.7);
      obj.scale.set(size*.52,size,petal?size*.16:size*.45);
      obj.updateMatrix();flecks.setMatrixAt(i,obj.matrix);
    }
    flecks.instanceMatrix.needsUpdate=true;
  }};
}

// 噴水の水面と八方向の水流。水滴は同じ放物線を時間差でたどる。
function fountain(scene,keep,glow,halo,reduced) {
  const group=new T.Group();scene.add(group);
  function mesh(geo,mat,y,parent=group){
    const m=new T.Mesh(keep(geo),keep(mat));m.position.y=y;parent.add(m);return m;
  }
  const marble=new T.MeshLambertMaterial({color:0xc6d3ee,flatShading:true});
  const night=new T.MeshLambertMaterial({color:0x283969,flatShading:true});
  const gold=new T.MeshBasicMaterial({color:0xffd47d});
  function base(rt,rb,h,y,mat){
    mesh(new T.CylinderGeometry(rt,rb,h,48),mat,y);
  }
  base(5.8,6,.24,.13,night);base(5.76,5.8,.07,.28,gold);base(5.68,5.76,.28,.45,marble);
  base(5.7,5.68,.065,.61,gold);base(5.8,5.7,.13,.70,marble);
  base(1.03,1.65,.45,.95,night);base(1.04,1.24,.12,1.18,gold);
  base(.72,1.01,.81,1.64,marble);base(1.68,.73,.49,2.25,night);base(1.72,1.72,.11,2.54,gold);
  base(1.64,1.64,.05,2.62,new T.MeshBasicMaterial({color:0x84ffff}));
  const time={value:0};
  const water=mesh(new T.CircleGeometry(5.31,96),new T.ShaderMaterial({
    uniforms:{time},
    vertexShader:`varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float time;
      void main(){
        float r=length(v), t=time;
        float a=sin(4.*v.y+t+sin(v.x*3.-t)) + cos(v.x*2.+t+sin(5.*v.y));
        float b=sin(r*9.-t*3.+a)+sin(13.*v.y+a*2.+t);
        vec3 c=mix(vec3(.028,.15,.65),vec3(.03,.9,.95),.51+.16*a+.18*cos(r*2.));
        c+=vec3(.54,.79,.98)*(smoothstep(1.45,2.,b)+.4*smoothstep(5.,5.3,r));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }),.78);
  water.rotation.x=-Math.PI/2;
  const orb=new T.Group();group.add(orb);
  // 独立した面ごとに寒色のグラデーションを付ける
  const gem=new T.OctahedronGeometry(1), colors=[];
  const p=gem.attributes.position;
  for(let i=0;i<p.count;i++){
    const tint=p.getY(i)>.5?'#f9ffff':p.getY(i)<-.5?'#3545fd':['#0396ff','#32ffef','#6362ff','#8ceeff'][Math.floor(i/3)%4];
    colors.push(...new T.Color(tint).toArray());
  }
  gem.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const jewel=mesh(gem,new T.MeshBasicMaterial({vertexColors:true}),0,orb);
  jewel.scale.set(1.16,1.83,1.16);
  const edges=new T.LineSegments(keep(new T.EdgesGeometry(gem)),keep(new T.LineBasicMaterial({color:0xe9ffff})));
  jewel.add(edges);
  const shine=halo(0,4.4,0,7,'#0af6ff');
  const rings=[];
  for(let i=0;i<2;i++){
    const ring=mesh(new T.TorusGeometry(2.2+i*.47,.028,6,80),gold,0,orb);
    ring.rotation.x=.9;ring.rotation.y=i?.52:-.52;
    for(let j=0;j<4;j++){
      const a=j*TAU/4,r=2.2+i*.47;
      const star=mesh(new T.OctahedronGeometry(.135),gold,Math.sin(a)*r,ring);
      star.position.x=Math.cos(a)*r;star.scale.z=2.1;
    }
    rings.push(ring);
  }
  const jet=(a,t)=>{
    const r=1.58+2.72*t;
    return new T.Vector3(Math.sin(a)*r,2.62+2.6*t-4.43*t*t,Math.cos(a)*r);
  };
  const coords=[],drops=[];
  for(let i=0;i<8;i++){
    const a=(i+.5)*TAU/8;
    const arc=new T.CatmullRomCurve3(Array.from({length:12},(_,j)=>jet(a,j/11)));
    mesh(new T.TubeGeometry(arc,22,.062,5,false),new T.MeshBasicMaterial({color:0x8eefff,transparent:true,opacity:.72,depthWrite:false}),0);
    for(let j=0;j<22;j++){coords.push(0,0,0);drops.push([a,j/22]);}
    const end=jet(a,1);
    const ripple=mesh(new T.RingGeometry(.38,.43,28),new T.MeshBasicMaterial({color:0xcaffff}),.81);
    ripple.rotation.x=-Math.PI/2;ripple.position.x=end.x;ripple.position.z=end.z;
  }
  const geo=keep(new T.BufferGeometry()),att=new T.Float32BufferAttribute(coords,3);
  geo.setAttribute('position',att);
  const spray=new T.Points(geo,keep(new T.PointsMaterial({map:glow,color:0xd8ffff,transparent:true,size:.39,depthWrite:false,blending:T.AdditiveBlending})));
  group.add(spray);
  function step(t){
    time.value=t;orb.position.y=4.67+.18*Math.sin(1.8*t);jewel.rotation.y=.6*t+.4;
    shine.position.y=orb.position.y;shine.material.opacity=.63+.17*Math.sin(2*t);
    rings.forEach((ring,i)=>{ring.rotation.z=t*(i?.56:-.43);ring.rotation.y=(i?1:-1)*(.52+.23*Math.sin(t*.6));});
    for(let i=0;i<drops.length;i++){
      const [a,phase]=drops[i],k=(phase+t*1.16)%1,r=1.58+2.72*k;
      att.setXYZ(i,Math.sin(a)*r+.105*Math.sin(i*23),2.67+2.6*k-4.43*k*k+.08*Math.cos(i),Math.cos(a)*r+.1*Math.sin(i));
    }
    att.needsUpdate=true;
  }
  step(0);
  return now=>{if(!reduced)step(now*.001);};
}

// ゲートの奥に渦と光の輪を重ねる。施錠中は静止。
export function gateSurface(keep,col,locked) {
  return keep(new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time:{value:0},tint:{value:col},power:{value:locked?.38:1}},
    vertexShader:`varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float time,power;uniform vec3 tint;
      void main(){
        float r=min(1.,length(v)),a=atan(v.y,v.x+.0001),t=time;
        float bands=sin(20.*r-3.*a+t*2.+1.7*sin(a*2.+t+4.*r));
        float rim=smoothstep(.76,1.,r);
        vec3 c=vec3(.009,.017,.095)+tint*(.13+.12*bands+.46*rim+.25*pow(1.-r,3.));
        c+=vec3(.52)*pow(rim,4.);
        if(power<.5){
          // 鍵のシルエットは遠くからでも読めるようにする。
          vec2 q=abs(v+vec2(0.,.09));
          float box=1.-smoothstep(.0,.025,max(q.x-.22,q.y-.16));
          float arch=1.-smoothstep(.028,.05,abs(length(v-vec2(0.,.09))-.14));
          c=mix(c,vec3(1.55,1.8,2.4),max(box,arch));
        }else{
          c+=tint*.48*smoothstep(.76,1.,bands);
        }
        gl_FragColor=vec4(c*power,.94);
        #include <colorspace_fragment>
      }`
  }));
}
