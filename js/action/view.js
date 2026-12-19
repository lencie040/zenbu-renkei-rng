// 3Dアクションバトルの見た目と操作（Three.js）
import * as THREE from '../../vendor/three.module.min.js';
import { createArt, dressUnit, textSprite } from './art.js?v=1.14.0';
import { icon, scatter } from '../astral.js?v=1.14.0';
import { SKILL_TYPES, TITLES, TITLE } from '../data.js?v=1.14.0';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n || 0).toLocaleString('ja-JP');
const SKILL_ICON = { strike: '💥', multi: '✨', pierce: '⚡', drain: '🩸', heal: '💚', guard: '🛡', burn: '🔥', stun: '💫', rage: '😤', weaken: '☠', execute: '🗡', gamble: '🎲', counter: '↩' };
const signatureSkills = new Map(TITLES.filter(t => t.accent).map(t => [t.skill.name,t]));
const SKILL_COLOR = { strike: 0xffd36b, multi: 0x8ad8ff, pierce: 0xfff1a8, drain: 0x7dff9a, heal: 0x7dff9a, guard: 0x6bb8ff, burn: 0xff7a3d, stun: 0xffe14d, rage: 0xff5a5a, weaken: 0xb97bff, execute: 0xff4d6d, gamble: 0xffcb3d, counter: 0xff9a3d, hate: 0xff8fd0 };

// cfg: { world, mode, area, field:{map,portals}, me: {name,title,tier,sub}, colorOf, auto, onAuto, onPortal, onExit, sfx }
export function openArena(root, cfg) {
  const FIELD = !!cfg.field;
  const W = cfg.world;
  const skBtn = (s, i) => `<button class="ar-b ar-sk${SKILL_TYPES[s.type]?.unique ? ' unique' : ''}" data-b="s${i}" title="${esc(s.name)}"><span class="ic">${icon(s.type)}</span><span class="nm">${esc(s.name)}</span><span class="cdv"></span><kbd>${i ? 'L' : 'K'}</kbd></button>`;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  root.hidden = false; root.classList.toggle('field', FIELD);
  document.body.classList.add('in-arena');
  const meU = W.me;
  const skills = meU.f.skills;
  root.innerHTML = `
    <canvas class="ar-cv"></canvas>
    <div class="ar-vignette"></div>
    <div class="ar-nums"></div>
    <div class="ar-hud">
      <div class="ar-top">
        <div class="ar-bar me"><div class="ar-nm"><b>${esc(cfg.me.name)}</b> <span class="t${cfg.me.tier}">${esc(cfg.me.title)}</span></div><div class="ar-hp"><i></i></div><small class="ar-hpn"></small></div>
        <div class="ar-info"><span class="ar-time"></span><small class="ar-sub"></small></div>
        <div class="ar-bar foe" ${FIELD ? 'hidden' : ''}><div class="ar-nm"></div><div class="ar-hp"><i></i></div><small class="ar-hpn"></small></div>
      </div>
      <div class="ar-tr">
        ${cfg.mode !== 'pvp' ? `<button class="ar-auto" aria-pressed="${!!cfg.auto}">AUTO</button>` : ''}
        ${FIELD ? '' : `<button class="ar-exit">${cfg.mode === 'pvp' ? '退出' : '逃げる'}</button>`}
      </div>
      <div class="ar-stickzone"><div class="ar-stick" hidden><i></i></div></div>
      <div class="ar-btns">
        ${skills.map(skBtn).join('')}
        <button class="ar-b ar-dash" data-b="dash"><span class="ic">${icon('dash')}</span><span class="nm">ダッシュ</span><span class="cdv"></span><kbd>Space</kbd></button>
        <button class="ar-b ar-atk" data-b="atk"><span class="ic">${icon('atk')}</span><span class="nm">攻撃</span><kbd>J</kbd></button>
      </div>
      ${isTouch ? '' : '<div class="ar-keys">移動 WASD / 矢印　攻撃 J・左クリック　スキル K・L　ダッシュ Space・Shift</div>'}
      <div class="ar-center"></div>
      <div class="ar-result" hidden></div>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const canvas = $('.ar-cv');

  // ---------- three.js ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const art = createArt(scene, cfg.area, keep, reduced, cfg.field);
  const shadowGeo = keep(new THREE.PlaneGeometry(1,1));
  const shadowMat = keep(new THREE.MeshBasicMaterial({map:art.glow, color:0x020516, transparent:true, opacity:.96, depthWrite:false}));

  const barGeo = keep(new THREE.PlaneGeometry(1, 1));
  const tierColor = (t) => new THREE.Color(t >= 7 ? '#fff1b8' : cfg.colorOf(t));
  function hpBar(color) {
    const g = new THREE.Group();
    const bg = new THREE.Mesh(barGeo, keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthTest: false, fog: false })));
    const fg = new THREE.Mesh(barGeo, keep(new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, fog: false })));
    bg.scale.set(1.6, 0.16, 1); fg.scale.set(1.56, 0.11, 1); fg.position.z = 0.001; bg.renderOrder = 11; fg.renderOrder = 12;
    g.add(bg, fg); g.userData.fg = fg;
    return g;
  }
  const VIS = new Map();
  function buildUnit(u) {
    const root3 = new THREE.Group();
    const body = new THREE.Group(); root3.add(body);
    let height = 2;
    const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; sh.scale.setScalar(u.r * 5.8); root3.add(sh);
    const vis = { u, root: root3, body, height };
    const tint = u.kind === 'hero' ? new THREE.Color(TITLE[u.f.titleId]?.accent || tierColor(u.isMe ? cfg.me.tier : u.f.tier || 0))
      : new THREE.Color(art.light).offsetHSL(u.minion ? .08 : -.07, -.1, -.1);
    if (u.kind === 'hero' && u.avatar) height = dressAvatar(vis, u.avatar);
    else height = dressUnit(vis, art, tint, keep, reduced);
    if (u.kind === 'hero' && FIELD) {
      const lab = textSprite(keep, u.name, { size: 38, sub: u.title || u.f.title || '', subColor: '#' + tierColor(u.tier ?? u.f.tier ?? 0).getHexString(), color: u.isMe ? '#ffe28a' : '#ffffff' });
      lab.scale.multiplyScalar(0.8); lab.position.y = height + (u.isMe ? 0.55 : 0.85); root3.add(lab); vis.label = lab;
    }
    if (!u.isMe) {
      vis.bar = hpBar(u.boss ? 0xffcb3d : 0xff5a6e);
      vis.bar.position.y = height + .22;
      vis.bar.scale.setScalar(u.boss ? 1.6 : u.minion ? .7 : 1);
      root3.add(vis.bar);
    }
    // 状態の飾り
    const bubble = new THREE.Mesh(keep(new THREE.SphereGeometry(1.05, 20, 14)), keep(new THREE.MeshBasicMaterial({ color: 0x6bb8ff, transparent: true, opacity: 0.22, depthWrite: false })));
    bubble.position.y = 1; bubble.scale.setScalar(u.boss ? 2 : 1); bubble.visible = false; root3.add(bubble); vis.bubble = bubble;
    const spikes = new THREE.Mesh(keep(new THREE.TorusGeometry(1.0, 0.07, 6, 18)), keep(new THREE.MeshBasicMaterial({ color: 0xff9a3d })));
    spikes.rotation.x = Math.PI / 2; spikes.position.y = 0.3; spikes.visible = false; root3.add(spikes); vis.spikes = spikes;
    const stars = new THREE.Mesh(keep(new THREE.TorusGeometry(0.35, 0.06, 6, 5)), keep(new THREE.MeshBasicMaterial({ color: 0xffe14d })));
    stars.rotation.x = Math.PI / 2; stars.visible = false; root3.add(stars); vis.stars = stars;
    const rage = new THREE.Mesh(keep(new THREE.RingGeometry(0.98, 1.15, 40)), keep(new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })));
    rage.rotation.x = -Math.PI / 2; rage.position.y = 0.05; rage.visible = false; root3.add(rage); vis.rage = rage;
    vis.height = height;
    root3.position.set(u.x, 0, u.z);
    scene.add(root3);
    VIS.set(u.id, vis);
    return vis;
  }

  // 2D画像のアバター：カメラの方を向く板。歩く向きで左右を反転する
  function dressAvatar(vis, url) {
    const tex = new THREE.TextureLoader().load(url, (t) => {
      const a = (t.image.width / t.image.height) || 1;
      vis.avW = 2.6 * Math.min(1.6, a); sp.scale.set(vis.avW, 2.6, 1);
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(tex), transparent: true, alphaTest: 0.05 })));
    sp.center.set(0.5, 0); sp.scale.set(2.6, 2.6, 1); sp.position.y = 0.05;
    vis.body.add(sp); vis.avatarSp = sp; vis.avW = 2.6; vis.mats = []; vis.pose = () => {};
    const aura = vis.aura = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.2, 2.2)), keep(new THREE.MeshBasicMaterial({ map: art.rune, color: tierColor(vis.u.tier ?? 0), transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.056; vis.root.add(aura);
    return 2.7;
  }

  // ---------- 効果 ----------
  const FX = [];
  const addFx = (obj, life, update) => { scene.add(obj); FX.push({ obj, life, t: 0, update }); };
  function flatSector(x, z, face, r0, r1, arc, color, opacity) {
    const geo = new THREE.RingGeometry(r0, r1, 36, 1, Math.PI / 2 - arc / 2, arc);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    // 寝かせた輪の +y 方向は世界の -z。z回転 = face + π で向きを face に合わせる
    m.rotation.x = -Math.PI / 2; m.rotation.z = face + Math.PI; m.position.set(x, 0.06, z);
    return m;
  }
  function ringFx(x, z, r, color, life = 0.45, y = 0.08) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
    addFx(m, life, (f, k) => { const s = 0.2 + r * k; m.scale.set(s, s, s); m.material.opacity = 0.9 * (1 - k); });
  }
  function burst(x, y, z, color, n = 10, speed = 5) {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); vel.push([(Math.random() - 0.5) * speed, Math.random() * speed, (Math.random() - 0.5) * speed]); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, map:art.glow, size: 0.55, blending:THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    addFx(pts, 0.6, (f, k, dt) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < n; i++) { vel[i][1] -= 12 * dt; a[i * 3] += vel[i][0] * dt; a[i * 3 + 1] = Math.max(0.05, a[i * 3 + 1] + vel[i][1] * dt); a[i * 3 + 2] += vel[i][2] * dt; }
      geo.attributes.position.needsUpdate = true; pts.material.opacity = 1 - k;
    });
  }
  // 振り抜く方向に合わせて弧を描き、刃先から柄に向けて光を減衰。
  function slash(e, color) {
    const arc=e.arc*Math.PI/180, fin=e.fin, hostile=e.foe || VIS.get(e.id)?.u.team===1;
    const c=new THREE.Color(color), positions=[], colors=[], index=[];
    for(let i=0;i<=30;i++){
      const t=i/30, a=(t-.5)*arc, s=Math.sin(a), z=Math.cos(a);
      const width=Math.sin(t*Math.PI)**.6;
      for(const [r,b] of [[1-.44*width,.05],[1-.065*width,.78],[1,1]]){
        positions.push(s*r*e.range,.72+(fin?.65:.34)*(t-.5),z*r*e.range);
        colors.push(c.r*b,c.g*b,c.b*b);
      }
      if(i<30)for(let j=i*3;j<i*3+2;j++)index.push(j,j+1,j+3,j+3,j+4,j+1);
    }
    const mesh=new THREE.BufferGeometry();
    mesh.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    mesh.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));mesh.setIndex(index);
    const sweep=new THREE.Mesh(mesh,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false}));
    sweep.position.set(e.x,0,e.z);
    addFx(sweep,fin?.34:.24,(_,k)=>{
      sweep.rotation.y=e.face+(reduced?0:(k-.5)*.55);
      sweep.scale.setScalar(.88+.16*k);sweep.material.opacity=1-k*k;
    });
    if(!hostile) cfg.sfx?.slash?.(fin);
  }
  // 一つのメッシュに細い三角形を束ね、衝突点から外へ散らす。
  function hitSparks(x,z,color,critical) {
    const n=critical?14:8, vertices=[];
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n+.18*Math.sin(i*9), dx=Math.cos(a), dy=Math.sin(a);
      const r=(i%2?.63:1)*(critical?1.7:1);
      vertices.push(.25*dx,.25*dy,0, .48*dx-.044*dy,.48*dy+.044*dx,0, r*dx,r*dy,0);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    const rays=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
    rays.position.set(x,1,z);rays.quaternion.copy(camera.quaternion);
    addFx(rays,.23,(_,k)=>{rays.scale.setScalar(.32+1.15*Math.sqrt(k));rays.material.opacity=1-k*k;});
  }
  // 実際の移動量に合わせるとマップの端でも軌跡が飛び出さない。
  function dashTrail(u,x,z,color) {
    const geo=new THREE.BufferGeometry(), pos=new THREE.BufferAttribute(new Float32Array(36),3);
    geo.setAttribute('position',pos);
    geo.setIndex([0,1,2,2,1,3,4,5,6,6,5,7,8,9,10,10,9,11]);
    const strip=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
    strip.frustumCulled=false;
    let dx=0,dz=0;
    addFx(strip,.38,(_,k)=>{
      if(k<.65){dx=u.x-x;dz=u.z-z;}
      const len=Math.hypot(dx,dz)||1;
      for(let i=0;i<3;i++){
        const ox=(i-1)*.46*dz/len, oz=-(i-1)*.46*dx/len, y=i===1?1.42:.74;
        for(let j=0;j<4;j++){
          const t=j<2?k*k:1, width=(j%2?1:-1)*(j<2?.012:.095)*(1-k);
          pos.setXYZ(i*4+j,x+ox+t*dx,y+width+.18*t,z+oz+t*dz);
        }
      }
      pos.needsUpdate=true;strip.material.opacity=1-k*k;
    });
  }
  function glint(x,y,z,color,size,life) {
    if(reduced)return;
    const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({
      map:art.glow,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
    }));
    m.position.set(x,y,z);m.quaternion.copy(camera.quaternion);
    addFx(m,life,(_,k)=>{m.material.opacity=1-k;m.scale.setScalar(.7+k);});
  }
  // 譜面の星数と同じ数の光を波紋に乗せる。ステッキは星を螺旋状に舞い上げる。
  function signatureFx(e, title) {
    if (reduced) return;
    const n = title.stars || 16, staff = title.id === 'pp4';
    const vertices = new THREE.BufferAttribute(new Float32Array(n*3),3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',vertices);
    const stars = new THREE.Points(geo,new THREE.PointsMaterial({
      color:title.accent,map:art.glow,transparent:true,size:.88,depthWrite:false,blending:THREE.AdditiveBlending
    }));
    stars.position.set(e.x,.25,e.z);stars.frustumCulled=false;
    addFx(stars,.78,(_,k)=>{
      const radius = staff ? 1.7-.85*k : .4 + 2.8*(1-(1-k)**3);
      for(let i=0;i<n;i++){
        const a = Math.PI*2*i/n + k*(staff?4:1.2);
        const y = staff ? 3*k + i%3*.4 : .3+Math.sin(k*Math.PI)*.55;
        vertices.setXYZ(i,radius*Math.sin(a),y,radius*Math.cos(a));
      }
      vertices.needsUpdate=true; stars.material.opacity=1-k*k;
    });
    if(title.stars) {
      ringFx(e.x,e.z,2.7,title.accent,.36);
      ringFx(e.x,e.z,2.7,title.accent,.63);
      if(e.id===meU.id) cfg.sfx?.drum?.(title.stars);
    }
  }
  const TELE = new Map();
  function onEvent(e) {
    const v = e.id != null ? VIS.get(e.id) : null;
    switch (e.type) {
      case 'spawn': if (!VIS.has(e.id)) { const u = W.units.find((x) => x.id === e.id); if (u) { const vv = buildUnit(u); vv.body.scale.multiplyScalar(0.01); vv.grow = 0; } } break;
      case 'swing': {
        const color=e.foe || v?.u.team ? 0xff495b : e.fin ? 0xffcd63 : 0x74e8ff;
        slash(e,color);
        const m=flatSector(e.x,e.z,e.face,.5,e.range,e.arc*Math.PI/180,color,.28);
        addFx(m,.2,(_,k)=>{m.material.opacity=.28*(1-k);});
        if (v) v.swing = 0.2;
        const t = TELE.get(e.id); if (t) { scene.remove(t); t.geometry.dispose(); t.material.dispose(); TELE.delete(e.id); }
        break;
      }
      case 'tele': {
        const old = TELE.get(e.id); if (old) { scene.remove(old); old.geometry.dispose(); old.material.dispose(); }
        const m = e.r ? new THREE.Mesh(new THREE.CircleGeometry(e.r, 40), new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.15, depthWrite: false }))
          : flatSector(e.x, e.z, e.face, 0.3, e.range, (e.arc * Math.PI) / 180, 0xff2a3a, 0.15);
        if (e.r) { m.rotation.x = -Math.PI / 2; m.position.set(e.x, 0.05, e.z); }
        m.material.map=art.warning;
        m.material.color.set(0xff243a);
        scene.add(m); TELE.set(e.id, m); m.userData = { t: 0, life: e.t };
        break;
      }
      case 'boom': {
        const col = e.kind === 'fire' ? 0xff7a3d : e.kind === 'meteor' ? 0xffcb3d : 0xff5a6e;
        glint(e.x, .7, e.z, col, e.r*2, .29);
        ringFx(e.x, e.z, e.r, col, 0.5); burst(e.x, 0.4, e.z, col, 18, 8);
        if (e.kind === 'slam') { for (const [id, m] of TELE) if (m.geometry.type === 'CircleGeometry') { scene.remove(m); m.geometry.dispose(); m.material.dispose(); TELE.delete(id); } }
        if (Math.hypot(meU.x - e.x, meU.z - e.z) < e.r + 3) shake = Math.max(shake, 0.25);
        break;
      }
      case 'cast': {
        const title = signatureSkills.get(e.name);
        const col = title?.accent || SKILL_COLOR[e.skill] || 0xffffff;
        if (title?.stars || title?.id === 'pp4') signatureFx(e,title);
        if(v?.u.isMe) cfg.sfx?.cast?.();
        glint(e.x,1.35,e.z,col,3.6,.34);
        if (v) { v.cast = 0.3; popText(e.name, v, '#' + new THREE.Color(col).getHexString()); }
        switch (e.skill) {
          case 'strike': { slash({...e,arc:150,fin:true},col); const m = flatSector(e.x, e.z, e.face, 0.5, e.range, (150 * Math.PI) / 180, col, 0.7); addFx(m, 0.3, (f, k) => { m.material.opacity = 0.7 * (1 - k); }); break; }
          case 'pierce': {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
            m.position.set(e.x + Math.sin(e.face) * 7, 1, e.z + Math.cos(e.face) * 7); m.rotation.y = e.face;
            addFx(m, 0.35, (f, k) => { m.material.opacity = 0.9 * (1 - k); m.scale.x = m.scale.y = 1 + k * 2; });
            break;
          }
          case 'drain': ringFx(e.x, e.z, 4.4, col, 0.5); break;
          case 'stun': ringFx(e.x, e.z, 5, col, 0.45); shake = Math.max(shake, 0.15); break;
          case 'heal': if (v) burst(v.u.x, 1, v.u.z, col, 16, 3); break;
          case 'burn': case 'gamble': {
            const tm = new THREE.Mesh(new THREE.CircleGeometry(e.skill === 'burn' ? 2.6 : 2.8, 48), new THREE.MeshBasicMaterial({ map:art.warning, color: col, transparent: true, opacity: 0.2, depthWrite: false }));
            tm.rotation.x = -Math.PI / 2; tm.position.set(e.tx, 0.05, e.tz);
            const life = e.skill === 'burn' ? 0.45 : 0.6;
            addFx(tm, life, (f, k) => { tm.material.opacity = 0.65 + 0.35 * k; });
            const ball = new THREE.Mesh(new THREE.SphereGeometry(e.skill === 'burn' ? 0.45 : 0.8, 12, 10), new THREE.MeshBasicMaterial({ color: col }));
            const sx = e.skill === 'burn' ? e.x : e.tx + 3, sz = e.skill === 'burn' ? e.z : e.tz - 2;
            addFx(ball, life, (f, k) => { ball.position.set(sx + (e.tx - sx) * k, e.skill === 'burn' ? 1 + Math.sin(k * Math.PI) * 4 : 12 * (1 - k), sz + (e.tz - sz) * k); });
            break;
          }
          case 'execute': {
            const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 6.5), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false }));
            m.position.set(e.x + Math.sin(e.face) * 3.25, 0.1, e.z + Math.cos(e.face) * 3.25); m.rotation.y = e.face;
            addFx(m, 0.3, (f, k) => { m.material.opacity = 0.6 * (1 - k); });
            break;
          }
          case 'guard': case 'counter': case 'rage': if (v) ringFx(v.u.x, v.u.z, 1.8, col, 0.4); break;
        }
        break;
      }
      case 'dmg': {
        if (v) { v.flashT = 0.12; numText(e.d, v, e.crit ? 'crit' : e.me ? 'hurt' : ''); }
        if (e.me) {
          shake = Math.max(shake, e.crit ? .3 : .16);
          if (!reduced) $('.ar-vignette').animate([{opacity: .55},{opacity: 0}],{duration:320});
        }
        if (v && !reduced) {
          const {x,z}=v.u, color=e.me?0xff677d:e.crit?0xffcd48:0xc0faff;
          glint(x,1,z,color,e.crit?4:2.1,.18);
          hitSparks(x,z,color,e.crit);
          burst(x,1,z,color,e.crit?15:6,e.crit?7:4);
        }
        if (!e.me && performance.now() - lastHitSfx > 70) { lastHitSfx = performance.now(); cfg.sfx?.hit?.(); }
        break;
      }
      case 'heal': if (v && e.h > 0) numText('+' + fmt(e.h), v, 'heal'); break;
      case 'miss': if (v) numText('回避', v, 'miss'); break;
      case 'stun': if (v) numText('気絶！', v, 'miss'); break;
      case 'counter': if (v) ringFx(v.u.x, v.u.z, 1.6, 0xff9a3d, 0.3); break;
      case 'pop': burst(e.x, 1, e.z, e.kind === 'curse' ? 0xb97bff : 0x8ad8ff, 6, 3); break;
      case 'spark': burst(e.x, 1, e.z, 0xffffff, 5, 3); break;
      case 'dash': {
        if (!v) break;
        if (v.u.isMe) cfg.sfx?.dash?.();
        const {x,z}=v.u, col=v.u.team?0xff738e:0x65eaff;
        ringFx(x,z,1.2,col,.25);
        if(!reduced){
          dashTrail(v.u,x,z,col);
          const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:art.glow,color:col,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
          m.rotation.x=-Math.PI/2;
          addFx(m,.43,(_,k)=>{
            const dx=v.u.x-x,dz=v.u.z-z;
            m.position.set(x+dx/2,.32,z+dz/2);
            m.scale.set(2,1+Math.hypot(dx,dz)*1.5,1);
            m.rotation.z=Math.atan2(dx,dz);
            m.material.opacity=1-k;
          });
        }
        break;
      }
      case 'die': if (v) { v.dieT = 0; burst(e.x, 1, e.z, e.boss ? 0xffcb3d : 0xffffff, e.boss ? 40 : 16, e.boss ? 10 : 6); } break;
      case 'wave': banner('援軍が来た！'); break;
      case 'gone': if (v) { scene.remove(v.root); VIS.delete(e.id); } break;
      case 'revive': if (v) { v.dieT = null; v.root.position.y = 0; v.body.scale.setScalar(v.u.boss ? 1.9 : v.u.minion ? 0.75 : 1); if (v.u.kind === 'hero') v.body.scale.setScalar(1); ringFx(v.u.x, v.u.z, 2, 0x7dff9a, 0.6); } else { const u = W.units.find((x) => x.id === e.id); if (u) buildUnit(u); } break;
      case 'end': endAt = performance.now(); break;
    }
  }
  let lastHitSfx = 0, shake = 0, endAt = 0, endSent = false;

  // ---------- 文字（ダメージなど） ----------
  const numsEl = $('.ar-nums');
  const NUMS = [];
  const tmpV = new THREE.Vector3();
  function numText(text, v, cls) {
    if (NUMS.length > 40) NUMS.shift().el.remove();
    const el = document.createElement('span'); el.className = 'ar-num ' + cls; el.textContent = typeof text === 'number' ? fmt(text) : text;
    numsEl.appendChild(el);
    NUMS.push({ el, x: v.u.x + (Math.random() - 0.5) * 0.8, y: v.height + 0.4, z: v.u.z, t: 0, life: cls === 'crit' ? 1 : 0.8 });
  }
  function popText(text, v, color) {
    const el = document.createElement('span'); el.className = 'ar-num cast'; el.textContent = '「' + text + '」'; el.style.color = color;
    numsEl.appendChild(el);
    NUMS.push({ el, x: v.u.x, y: v.height + 1.3, z: v.u.z, t: 0, life: 1.1, rise: 0.4 });
  }
  const centerEl = $('.ar-center');
  let bannerT = 0;
  function banner(text, cls = '') { centerEl.innerHTML = `<div class="ar-banner ${cls}">${esc(text)}</div>`; bannerT = 1.4; }

  // ---------- 入力 ----------
  const input = { mx: 0, mz: 0, atk: false, s0: false, s1: false, dash: false };
  const keys = new Set();
  let atkHeld = { key: false, mouse: false, btn: false };
  const syncAtk = () => { input.atk = atkHeld.key || atkHeld.mouse || atkHeld.btn; };
  const onKey = (e, down) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.code;
    const handled = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyJ', 'KeyK', 'KeyL', 'Space', 'ShiftLeft', 'ShiftRight', 'Digit1', 'Digit2', 'KeyZ', 'KeyX', 'KeyC'].includes(k);
    if (!handled) return;
    e.preventDefault();
    if (down) keys.add(k); else keys.delete(k);
    if (down && !e.repeat) {
      if (k === 'KeyK' || k === 'Digit1' || k === 'KeyX') input.s0 = true;
      if (k === 'KeyL' || k === 'Digit2' || k === 'KeyC') input.s1 = true;
      if (k === 'Space' || k === 'ShiftLeft' || k === 'ShiftRight') input.dash = true;
    }
    atkHeld.key = keys.has('KeyJ') || keys.has('KeyZ'); syncAtk();
  };
  const kd = (e) => onKey(e, true), ku = (e) => onKey(e, false);
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const blur = () => { keys.clear(); atkHeld = { key: false, mouse: false, btn: false }; syncAtk(); stick.active = false; $('.ar-stick').hidden = true; };
  addEventListener('blur', blur);
  // スティック（タッチ）とマウス攻撃
  const zone = $('.ar-stickzone'), stickEl = $('.ar-stick'), knob = stickEl.querySelector('i');
  const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
  zone.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { if (e.button === 0) { atkHeld.mouse = true; syncAtk(); } return; }
    if (stick.active) return;
    zone.setPointerCapture(e.pointerId);
    Object.assign(stick, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    stickEl.hidden = false; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px'; knob.style.transform = '';
  });
  zone.addEventListener('pointermove', (e) => {
    if (!stick.active || e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy), R = 52;
    if (l > R) { dx *= R / l; dy *= R / l; }
    stick.x = dx / R; stick.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const stickUp = (e) => {
    if (e.pointerType === 'mouse') { atkHeld.mouse = false; syncAtk(); return; }
    if (e.pointerId !== stick.id) return;
    stick.active = false; stick.x = stick.y = 0; stickEl.hidden = true;
  };
  zone.addEventListener('pointerup', stickUp); zone.addEventListener('pointercancel', stickUp);
  zone.addEventListener('contextmenu', (e) => e.preventDefault());
  function bindBtn(b) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const k = b.dataset.b;
      if (k === 'atk') { atkHeld.btn = true; syncAtk(); } else input[k] = true;
      b.classList.add('press');
    });
    const up = () => { if (b.dataset.b === 'atk') { atkHeld.btn = false; syncAtk(); } b.classList.remove('press'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
  }
  root.querySelectorAll('.ar-b').forEach(bindBtn);
  function readMove() {
    let mx = 0, mz = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
    if (stick.active) { mx = stick.x; mz = stick.y; }
    input.mx = mx; input.mz = mz;
  }
  // AUTO・退出
  const autoBtn = $('.ar-auto');
  let autoOn = !!cfg.auto;
  const applyAuto = () => { if (W.me && W.mode !== 'pvp') W.me.ctl = autoOn ? 'ai' : 'input'; if (autoBtn) autoBtn.setAttribute('aria-pressed', autoOn); root.classList.toggle('auto', autoOn); };
  applyAuto();
  autoBtn?.addEventListener('click', () => { autoOn = !autoOn; applyAuto(); cfg.onAuto?.(autoOn); });
  let exitArm = 0;
  $('.ar-exit')?.addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (W.over) { cfg.onExit?.(); return; }
    if (!exitArm) { b.textContent = 'もう一度押すと' + (cfg.mode === 'pvp' ? '退出' : '逃げる'); exitArm = setTimeout(() => { exitArm = 0; b.textContent = cfg.mode === 'pvp' ? '退出' : '逃げる'; }, 2000); return; }
    clearTimeout(exitArm); cfg.onExit?.();
  });

  // ---------- HUD ----------
  const hud = {
    meHp: $('.ar-bar.me .ar-hp i'), meN: $('.ar-bar.me .ar-hpn'),
    foe: $('.ar-bar.foe'), foeNm: $('.ar-bar.foe .ar-nm'), foeHp: $('.ar-bar.foe .ar-hp i'), foeN: $('.ar-bar.foe .ar-hpn'),
    time: $('.ar-time'), sub: $('.ar-sub'),
    sk: [...root.querySelectorAll('.ar-sk')], dash: $('.ar-dash'),
  };
  let foeKey = '';
  function updateHud() {
    const me = W.me;
    hud.meHp.style.width = Math.max(0, (me.hp / me.maxHp) * 100) + '%';
    hud.meHp.parentElement.classList.toggle('low', me.hp / me.maxHp < 0.3);
    hud.meN.textContent = `${fmt(me.hp)} / ${fmt(me.maxHp)}`;
    const foes = W.units.filter((u) => u.team !== 0);
    const main = FIELD ? null : foes.find((u) => u.boss) || foes.find((u) => u.kind === 'hero') || foes.find((u) => u.leader && u.alive) || foes.find((u) => u.alive) || foes[0];
    if (main) {
      const k = main.id + '';
      if (k !== foeKey) { foeKey = k; hud.foeNm.innerHTML = `<b>${esc(main.name)}</b>${main.kind === 'hero' && main.f.title ? ` <span class="t${main.f.tier}">${esc(main.f.title)}</span>` : main.boss ? ' <span class="t4">BOSS</span>' : ''}`; }
      hud.foeHp.style.width = Math.max(0, (main.hp / main.maxHp) * 100) + '%';
      hud.foeN.textContent = `${fmt(main.hp)} / ${fmt(main.maxHp)}`;
    }
    const left = foes.filter((u) => u.alive).length;
    if (FIELD) {
      const tg = W.units.filter((u) => u.alive && W.canFight(me, u)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      const show = tg && (tg.boss || Math.hypot(tg.x - me.x, tg.z - me.z) < 12);
      hud.foe.hidden = !show;
      if (show) {
        const k = tg.id + '';
        if (k !== foeKey) { foeKey = k; hud.foeNm.innerHTML = `<b>${esc(tg.name)}</b>${tg.kind === 'hero' && tg.f.title ? ` <span class="t${tg.f.tier}">${esc(tg.f.title)}</span>` : tg.boss ? ' <span class="t4">BOSS</span>' : ''}`; }
        hud.foeHp.style.width = Math.max(0, (tg.hp / tg.maxHp) * 100) + '%';
        hud.foeN.textContent = `${fmt(tg.hp)} / ${fmt(tg.maxHp)}`;
      }
      hud.time.textContent = cfg.field.map.name;
      hud.sub.textContent = cfg.info?.() || '';
    } else if (W.mode === 'pve') hud.sub.textContent = `残り ${left}体`;
    else hud.sub.textContent = W.t > W.heatStart ? `🔥 ヒートアップ ×${W.heat().toFixed(1)}` : '';
    if (!FIELD) { const tl = W.timeLimit ? Math.max(0, W.timeLimit - W.t) : W.t; hud.time.textContent = `${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')}`; }
    hud.sk.forEach((b, i) => {
      const sk = me.f.skills[i], cd = me.cd['s' + i];
      b.classList.toggle('cool', cd > 0);
      b.style.setProperty('--cdp', sk ? Math.min(1, cd / sk.cd) : 0);
      b.querySelector('.cdv').textContent = cd > 0 ? Math.ceil(cd) : '';
    });
    hud.dash.classList.toggle('cool', me.cd.dash > 0);
    hud.dash.style.setProperty('--cdp', Math.min(1, me.cd.dash / 1.1));
  }

  // ---------- 描画ループ ----------
  for (const u of W.units) buildUnit(u);
  const camPos = new THREE.Vector3(meU.x, 14, meU.z + 11);
  const camLook = new THREE.Vector3(meU.x, 0, meU.z);
  let raf = 0, last = performance.now(), countdown = cfg.countdown ?? (FIELD ? 0 : 3), alive = true, portalCd = 1.2;
  function resize() {
    const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);
  if (countdown > 0) centerEl.innerHTML = `<div class="ar-count">${Math.ceil(countdown)}</div>`;
  else if (FIELD && !reduced) banner(cfg.field.map.name, 'map');
  const enteredAt=performance.now();
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    // 決着の瞬間は少しスロー
    const slow = endAt && now - endAt < 900 ? 0.3 : 1;
    if (countdown > 0) {
      const before = Math.ceil(countdown);
      countdown -= dt;
      if (countdown <= 0) { W.started = true; centerEl.innerHTML = '<div class="ar-count go">START!</div>'; bannerT = 0.8; }
      else if (Math.ceil(countdown) !== before) centerEl.innerHTML = `<div class="ar-count">${Math.ceil(countdown)}</div>`;
    }
    readMove();
    W.step(dt * slow, input);
    for (const e of W.ev.splice(0)) { onEvent(e); cfg.onEvent?.(e); }
    if (W.over && !endSent && now - endAt > 1100) { endSent = true; cfg.onEnd?.(W.result); }
    if (FIELD && W.me && W.me.alive) {
      portalCd = Math.max(0, portalCd - dt);
      // AUTOで敵を追っているときはポータルに入らない（自分で歩いたときだけ入る）
      if (portalCd <= 0 && !(autoOn && !W.me.manual)) for (const p of cfg.field.portals) {
        if (Math.hypot(p.pos.x - W.me.x, p.pos.z - W.me.z) < 2.2) { portalCd = 1.5; cfg.onPortal?.(p); break; }
      }
    }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0 && countdown <= 0) centerEl.innerHTML = ''; }
    // キャラ
    for (const [id, v] of VIS) {
      const u = v.u;
      v.root.position.x += (u.x - v.root.position.x) * Math.min(1, dt * 30);
      v.root.position.z += (u.z - v.root.position.z) * Math.min(1, dt * 30);
      v.body.rotation.y = !W.started && u.ctl === 'enemy' ? Math.atan2(meU.x-u.x,meU.z-u.z) : u.face;
      if (v.grow != null) { v.grow = Math.min(1, v.grow + dt * 3); const s0 = u.boss ? 1.9 : u.minion ? 0.75 : 1; v.body.scale.setScalar(s0 * (0.01 + 0.99 * v.grow)); if (v.grow >= 1) v.grow = null; }
      const bob = u.moving ? Math.abs(Math.sin(now / 90)) * 0.12 : Math.sin(now / 400) * 0.03;
      v.body.position.y = reduced ? 0 : bob;
      v.pose(now);
      if (v.sword) { v.swing = Math.max(0, (v.swing || 0) - dt); v.sword.rotation.y = v.swing > 0 ? -1.6 + (1 - v.swing / 0.2) * 3.2 : .66; v.sword.rotation.x = v.cast > 0 ? -1.1 : v.swing > 0 ? 0 : -.29; }
      v.cast = Math.max(0, (v.cast || 0) - dt);
      v.flashT = Math.max(0, (v.flashT || 0) - dt);
      if (v.avatarSp) {
        const sx = Math.sin(u.face); if (Math.abs(sx) > 0.15) v.flip = sx < 0;
        v.avatarSp.scale.x = (v.flip ? -1 : 1) * v.avW;
        v.avatarSp.material.color.setRGB(1, v.flashT > 0 ? 0.45 : 1, v.flashT > 0 ? 0.45 : 1);
        v.avatarSp.material.opacity = u.fx.iframe > 0 && !u.dash.t ? 0.55 + 0.45 * Math.abs(Math.sin(now / 60)) : 1;
      }
      if (v.label) v.label.visible = u.alive;
      for (const m of v.mats) m.emissiveIntensity = v.flashT > 0 ? 0.9 : u.wind ? 0.5 + Math.sin(now / 40) * 0.3 : 0.15;
      if (v.aura && !reduced) { v.aura.rotation.z += dt * 1.5; v.aura.material.opacity = 0.6 + Math.sin(now / 300) * 0.25; }
      v.bubble.visible = u.fx.guard.t > 0; v.spikes.visible = u.fx.counter.t > 0; v.rage.visible = u.fx.atkUp.t > 0;
      if (v.spikes.visible) v.spikes.rotation.z += dt * 4;
      v.stars.visible = u.fx.stun > 0; v.stars.position.y = v.height + 0.2; v.stars.rotation.z += dt * 6;
      if (v.bar) {
        v.bar.quaternion.copy(camera.quaternion);
        const r = Math.max(0, u.hp / u.maxHp), fg = v.bar.userData.fg;
        fg.scale.x = 1.56 * r; fg.position.x = -0.78 * (1 - r);
        v.bar.visible = u.alive && (u.hp < u.maxHp || u.boss || u.kind === 'hero');
      }
      if (!u.alive) {
        v.dieT = (v.dieT ?? 0) + dt;
        v.body.scale.multiplyScalar(Math.max(0, 1 - dt * 4)); v.root.position.y = -v.dieT * 0.5;
        if (v.dieT > 0.8) { if (FIELD && u.kind === 'hero') { v.root.position.y = -50; } else { scene.remove(v.root); VIS.delete(id); } }
      }
    }
    // 予兆
    for (const [id, m] of TELE) {
      m.userData.t += dt;
      const charge = Math.min(1, m.userData.t / m.userData.life);
      m.material.opacity = .68 + .32 * charge;
      m.material.color.g = .02 + .19 * charge**4;
      const u = W.units.find((x) => x.id === id);
      if (!u || !u.alive || (!u.wind && m.userData.t > 0.1)) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); TELE.delete(id); }
    }
    syncProjs(dt); syncZones(now); syncBeams(now);
    for (let i = FX.length - 1; i >= 0; i--) {
      const f = FX[i]; f.t += dt; const k = Math.min(1, f.t / f.life);
      f.update && f.update(f, k, dt);
      if (k >= 1) { scene.remove(f.obj); f.obj.geometry?.dispose(); f.obj.material?.dispose(); FX.splice(i, 1); }
    }
    art.tick(now);
    // カメラ
    const portrait = camera.aspect < 1;
    // 開始前は少し低い視点からエリア全体を見せ、操作開始時には追従視点に戻す。
    const intro = reduced ? 0 : Math.min(1,Math.max(0,countdown/2.5));
    const dolly = intro*intro*(3-2*intro);
    const arrival = FIELD && !reduced ? Math.max(0,1-(now-enteredAt)/1350)**3 : 0;
    const hub = cfg.field?.map.kind === 'hub';
    const off = hub ? (portrait ? [0,16.5,19] : [0,12.8,16.5]) : FIELD ? (portrait ? [0, 17, 17.5] : [0, 13.5, 14.5]) : portrait ? [0, 12.5-4*dolly, 14.5] : [0, 9.5-2.75*dolly, 11.5];
    const tgt = W.me.alive ? W.me : { x: camLook.x, z: camLook.z };
    camLook.x += (tgt.x - camLook.x) * Math.min(1, dt * 6); camLook.z += (tgt.z - camLook.z) * Math.min(1, dt * 6);
    camPos.set(camLook.x + off[0], off[1] + 3*arrival, camLook.z + off[2] + 1.8*arrival);
    shake = Math.max(0, shake - dt);
    camera.position.copy(camPos);
    if (!reduced && shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
    camera.lookAt(camLook.x, 1.16 + .35*dolly, camLook.z - (hub ? 4 : 2.5) - 4*dolly);
    renderer.render(scene, camera);
    // 数字
    const w = root.clientWidth, h = root.clientHeight;
    for (let i = NUMS.length - 1; i >= 0; i--) {
      const n = NUMS[i]; n.t += dt;
      if (n.t >= n.life) { n.el.remove(); NUMS.splice(i, 1); continue; }
      tmpV.set(n.x, n.y + n.t * (n.rise ?? 1.4), n.z).project(camera);
      n.el.style.transform = `translate(${((tmpV.x + 1) / 2) * w}px, ${((1 - tmpV.y) / 2) * h}px) translate(-50%,-50%)`;
      n.el.style.opacity = String(Math.min(1, (n.life - n.t) / 0.3));
    }
    updateHud();
  }
  // 弾
  const PROJ = new Map();
  const orbGeo = keep(new THREE.SphereGeometry(1, 12, 10));
  function syncProjs() {
    const seen = new Set();
    for (const p of W.projs) {
      seen.add(p);
      let m = PROJ.get(p);
      if (!m) {
        const col = p.kind === 'curse' ? 0xb97bff : p.team === 0 ? tierColor(cfg.me.tier) : 0xff7a8a;
        m = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: col }));
        const shine=new THREE.Sprite(new THREE.SpriteMaterial({map:art.glow,color:col,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));
        shine.scale.setScalar(7);m.add(shine);
        m.scale.setScalar(p.r); scene.add(m); PROJ.set(p, m);
      }
      m.position.set(p.x, 1, p.z);
    }
    for (const [p, m] of PROJ) if (!seen.has(p)) { scene.remove(m); m.material.dispose(); m.children[0].material.dispose(); PROJ.delete(p); }
  }
  // 魂のハテ（封印級の固有スキル）：自分を軸に回る四方の光のレーザー
  const BEAM = new Map();
  const beamCore = keep(new THREE.BoxGeometry(1, 1, 1)), beamCap = keep(new THREE.SphereGeometry(1, 16, 10));
  function syncBeams(now) {
    const seen = new Set();
    for (const b of W.beams) {
      seen.add(b);
      let g = BEAM.get(b);
      if (!g) {
        g = new THREE.Group();
        const mats = [];
        for (let i = 0; i < b.n; i++) {
          const arm = new THREE.Group(); arm.rotation.y = (i * Math.PI * 2) / b.n;
          const glowM = new THREE.MeshBasicMaterial({ color: 0xff8fd0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
          const coreM = new THREE.MeshBasicMaterial({ color: 0xfff6fd, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
          const glowB = new THREE.Mesh(beamCore, glowM); glowB.scale.set(b.w * 1.25, b.w * 0.9, b.len); glowB.position.z = b.len / 2;
          const core = new THREE.Mesh(beamCore, coreM); core.scale.set(b.w * 0.38, b.w * 0.3, b.len); core.position.z = b.len / 2;
          const tip = new THREE.Mesh(beamCap, glowM); tip.scale.setScalar(b.w * 0.7); tip.position.z = b.len;
          arm.add(glowB, core, tip); g.add(arm); mats.push(glowM, coreM);
        }
        const halo = new THREE.Mesh(beamCap, new THREE.MeshBasicMaterial({ color: 0xffd6f0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.setScalar(1.3); g.add(halo); mats.push(halo.material);
        g.userData.mats = mats; scene.add(g); BEAM.set(b, g);
        shake = Math.max(shake, 0.25);
      }
      const v = VIS.get(b.owner.id), ox = v ? v.root.position.x : b.owner.x, oz = v ? v.root.position.z : b.owner.z;
      g.position.set(ox, 1.1, oz); g.rotation.y = b.ang;
      const life = b.dur - b.t, fade = Math.min(1, life / 0.25, b.t / 0.4), flick = 0.85 + Math.sin(now / 35) * 0.15;
      g.userData.mats.forEach((m, i) => { m.opacity = (i % 2 ? 0.95 : 0.35) * fade * flick; });
      g.scale.set(1, 0.6 + 0.4 * fade, 1);
    }
    for (const [b, g] of BEAM) if (!seen.has(b)) { scene.remove(g); g.userData.mats.forEach((m) => m.dispose()); BEAM.delete(b); }
  }
  const ZONE = new Map();
  const zoneGeo = keep(new THREE.CircleGeometry(1, 36));
  function syncZones(now) {
    const seen = new Set();
    for (const z of W.zones) {
      seen.add(z);
      let m = ZONE.get(z);
      if (!m) { m = new THREE.Mesh(zoneGeo, new THREE.MeshBasicMaterial({ map:art.warning, color: 0xff6a2a, transparent: true, opacity: 0.4, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.scale.setScalar(z.r); m.position.set(z.x, 0.07, z.z); scene.add(m); ZONE.set(z, m); }
      m.material.opacity = 0.3 + Math.sin(now / 60) * 0.1;
    }
    for (const [z, m] of ZONE) if (!seen.has(z)) { scene.remove(m); m.material.dispose(); ZONE.delete(z); }
  }
  raf = requestAnimationFrame((t) => { last = t; frame(t); });

  // ---------- 外から使う ----------
  return {
    world: W,
    showResult(html) {
      const r = $('.ar-result');
      r.innerHTML = html; r.hidden = false;
      root.querySelector('.ar-btns').hidden = true;
      if (r.querySelector('.win')) scatter(r, cfg.me.tier);
    },
    banner,
    setAuto(v) { autoOn = !!v; applyAuto(); },
    // 装備が変わったとき：名前・スキルボタン・見た目を作り直す
    refreshMe(info) {
      cfg.me = info;
      $('.ar-bar.me .ar-nm').innerHTML = `<b>${esc(info.name)}</b> <span class="t${info.tier}">${esc(info.title)}</span>`;
      const box = $('.ar-btns');
      box.querySelectorAll('.ar-sk').forEach((b) => b.remove());
      box.insertAdjacentHTML('afterbegin', W.me.f.skills.map(skBtn).join(''));
      box.querySelectorAll('.ar-sk').forEach(bindBtn);
      hud.sk = [...root.querySelectorAll('.ar-sk')];
      const v = VIS.get(W.me.id); if (v) { scene.remove(v.root); VIS.delete(W.me.id); }
      const nv = buildUnit(W.me); if (!W.me.alive) nv.root.position.y = -50;
    },
    float(u, text, cls) { numText(text, VIS.get(u.id) || { u, height: 2 }, cls); },
    get auto() { return autoOn; },
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); removeEventListener('resize', resize);
      clearTimeout(exitArm);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
      for (const d of disposables) d.dispose?.();
      renderer.dispose();
      renderer.forceContextLoss?.();
      root.innerHTML = ''; root.hidden = true;
      document.body.classList.remove('in-arena');
    },
  };
}

export const skillIcon = (t) => SKILL_ICON[t] || '✦';
export { SKILL_TYPES };
