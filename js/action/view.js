// 3Dアクションバトルの見た目と操作（Three.js）
import * as THREE from '../../vendor/three.module.min.js';
import { ARENA_R } from './sim.js';
import { SKILL_TYPES } from '../data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n || 0).toLocaleString('ja-JP');
const SKILL_ICON = { strike: '💥', multi: '✨', pierce: '⚡', drain: '🩸', heal: '💚', guard: '🛡', burn: '🔥', stun: '💫', rage: '😤', weaken: '☠', execute: '🗡', gamble: '🎲', counter: '↩' };
const SKILL_COLOR = { strike: 0xffd36b, multi: 0x8ad8ff, pierce: 0xfff1a8, drain: 0x7dff9a, heal: 0x7dff9a, guard: 0x6bb8ff, burn: 0xff7a3d, stun: 0xffe14d, rage: 0xff5a5a, weaken: 0xb97bff, execute: 0xff4d6d, gamble: 0xffcb3d, counter: 0xff9a3d };

// cfg: { world, mode, area, me: {name,title,tier,sub}, foeLabel, colorOf, auto, onAuto, onExit, onEnd, sfx, room }
export function openArena(root, cfg) {
  const W = cfg.world;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  root.hidden = false;
  document.body.classList.add('in-arena');
  const meU = W.me;
  const skills = meU.f.skills;
  root.innerHTML = `
    <canvas class="ar-cv"></canvas>
    <div class="ar-nums"></div>
    <div class="ar-hud">
      <div class="ar-top">
        <div class="ar-bar me"><div class="ar-nm"><b>${esc(cfg.me.name)}</b> <span class="t${cfg.me.tier}">${esc(cfg.me.title)}</span></div><div class="ar-hp"><i></i></div><small class="ar-hpn"></small></div>
        <div class="ar-info"><span class="ar-time"></span><small class="ar-sub"></small></div>
        <div class="ar-bar foe"><div class="ar-nm"></div><div class="ar-hp"><i></i></div><small class="ar-hpn"></small></div>
      </div>
      <div class="ar-tr">
        ${cfg.mode !== 'pvp' ? `<button class="ar-auto" aria-pressed="${!!cfg.auto}">AUTO</button>` : ''}
        <button class="ar-exit">${cfg.mode === 'pvp' ? '退出' : '逃げる'}</button>
      </div>
      <div class="ar-stickzone"><div class="ar-stick" hidden><i></i></div></div>
      <div class="ar-btns">
        ${skills.map((s, i) => `<button class="ar-b ar-sk" data-b="s${i}" title="${esc(s.name)}"><span class="ic">${SKILL_ICON[s.type] || '✦'}</span><span class="nm">${esc(s.name)}</span><span class="cdv"></span><kbd>${i ? 'L' : 'K'}</kbd></button>`).join('')}
        <button class="ar-b ar-dash" data-b="dash"><span class="ic">💨</span><span class="nm">ダッシュ</span><span class="cdv"></span><kbd>Space</kbd></button>
        <button class="ar-b ar-atk" data-b="atk"><span class="ic">⚔</span><span class="nm">攻撃</span><kbd>J</kbd></button>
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
  const sky = new THREE.Color(cfg.area.sky?.[0] || '#1a1f4a');
  const accent = new THREE.Color(cfg.area.accent || '#7ad1ff');
  scene.background = sky.clone().multiplyScalar(0.55);
  scene.fog = new THREE.Fog(scene.background, 28, 62);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, sky.clone().multiplyScalar(0.4), 1.25));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(6, 14, 8); scene.add(sun);

  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  // 地面
  const groundCol = sky.clone().lerp(new THREE.Color('#6d7f6a'), 0.6);
  const ground = new THREE.Mesh(keep(new THREE.CircleGeometry(ARENA_R + 0.4, 72)), keep(new THREE.MeshLambertMaterial({ color: groundCol })));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  for (let r = 4; r < ARENA_R; r += 4.5) {
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(r - 0.04, r + 0.04, 96)), keep(new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.16 })));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);
  }
  const edge = new THREE.Mesh(keep(new THREE.TorusGeometry(ARENA_R + 0.3, 0.16, 8, 120)), keep(new THREE.MeshBasicMaterial({ color: accent })));
  edge.rotation.x = Math.PI / 2; edge.position.y = 0.1; scene.add(edge);
  const outer = new THREE.Mesh(keep(new THREE.RingGeometry(ARENA_R + 0.4, 70, 72)), keep(new THREE.MeshLambertMaterial({ color: groundCol.clone().multiplyScalar(0.5) })));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; scene.add(outer);
  const pillarGeo = keep(new THREE.CylinderGeometry(0.5, 0.7, 5, 8)), pillarMat = keep(new THREE.MeshLambertMaterial({ color: groundCol.clone().multiplyScalar(1.3) }));
  const gemGeo = keep(new THREE.OctahedronGeometry(0.55)), gemMat = keep(new THREE.MeshBasicMaterial({ color: accent }));
  const gems = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, R = ARENA_R + 3;
    const p = new THREE.Mesh(pillarGeo, pillarMat); p.position.set(Math.sin(a) * R, 2.5, Math.cos(a) * R); scene.add(p);
    const g = new THREE.Mesh(gemGeo, gemMat); g.position.set(Math.sin(a) * R, 5.8, Math.cos(a) * R); scene.add(g); gems.push(g);
  }
  // 星
  const starGeo = keep(new THREE.BufferGeometry());
  const sp = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1, R = 90; sp.set([Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R], i * 3); }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starGeo, keep(new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, fog: false }))));

  // ---------- キャラ ----------
  const shadowGeo = keep(new THREE.CircleGeometry(1, 20)), shadowMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  const barGeo = keep(new THREE.PlaneGeometry(1, 1));
  const tierColor = (t) => new THREE.Color(t >= 7 ? '#fff1b8' : cfg.colorOf(t));
  function labelSprite(text, sub, color) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.textAlign = 'center'; g.font = '700 40px "Zen Kaku Gothic New", sans-serif';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.75)';
    if (sub) { g.strokeText(sub, 256, 48); g.fillStyle = color; g.fillText(sub, 256, 48); }
    g.font = '700 34px "Zen Kaku Gothic New", sans-serif';
    g.strokeText(text, 256, sub ? 100 : 76); g.fillStyle = '#fff'; g.fillText(text, 256, sub ? 100 : 76);
    const tex = keep(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false })));
    s.scale.set(4, 1, 1); s.renderOrder = 10;
    return s;
  }
  function hpBar(color) {
    const g = new THREE.Group();
    const bg = new THREE.Mesh(barGeo, keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthTest: false, fog: false })));
    const fg = new THREE.Mesh(barGeo, keep(new THREE.MeshBasicMaterial({ color, depthTest: false, fog: false })));
    bg.scale.set(1.6, 0.16, 1); fg.scale.set(1.56, 0.11, 1); fg.position.z = 0.001; bg.renderOrder = 11; fg.renderOrder = 12;
    g.add(bg, fg); g.userData.fg = fg;
    return g;
  }
  const VIS = new Map();
  function buildUnit(u) {
    const root3 = new THREE.Group();
    const body = new THREE.Group(); root3.add(body);
    let height = 2;
    const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; sh.scale.setScalar(u.r * 1.3); root3.add(sh);
    const vis = { u, root: root3, body, height, flash: [] };
    if (u.kind === 'hero') {
      const isMine = u.team === 0;
      const tc = isMine ? tierColor(cfg.me.tier) : tierColor(u.f.tier || 0);
      const mat = keep(new THREE.MeshStandardMaterial({ color: tc, roughness: 0.45, metalness: 0.15, emissive: tc, emissiveIntensity: 0.12 }));
      const torso = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.42, 0.65, 4, 12)), mat); torso.position.y = 0.95; body.add(torso);
      const head = new THREE.Mesh(keep(new THREE.SphereGeometry(0.34, 16, 12)), keep(new THREE.MeshStandardMaterial({ color: 0xffe3cc, roughness: 0.6 }))); head.position.y = 1.75; body.add(head);
      const eyeM = keep(new THREE.MeshBasicMaterial({ color: 0x1a1030 }));
      for (const sx of [-0.12, 0.12]) { const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.05, 8, 6)), eyeM); e.position.set(sx, 1.78, 0.3); body.add(e); }
      const sword = new THREE.Group();
      const blade = new THREE.Mesh(keep(new THREE.BoxGeometry(0.1, 0.08, 1.3)), keep(new THREE.MeshStandardMaterial({ color: 0xe9f2ff, metalness: 0.8, roughness: 0.2, emissive: tc, emissiveIntensity: 0.35 })));
      blade.position.z = 0.75; sword.add(blade); sword.position.set(0.5, 1.05, 0.1); body.add(sword); vis.sword = sword;
      const aura = new THREE.Mesh(keep(new THREE.RingGeometry(0.75, 0.98, 40)), keep(new THREE.MeshBasicMaterial({ color: isMine ? tc : new THREE.Color('#ff5a6e'), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })));
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.04; root3.add(aura); vis.aura = aura;
      if ((isMine ? cfg.me.tier : u.f.tier) >= 4) {
        const pillar = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.9, 0.9, 3.2, 24, 1, true)), keep(new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
        pillar.position.y = 1.6; root3.add(pillar); vis.pillar = pillar;
      }
      const lbl = labelSprite(u.name, u.f.title || '', '#' + tc.getHexString()); lbl.position.y = 2.75; root3.add(lbl);
      if (!u.isMe) { vis.bar = hpBar(0xff5a6e); vis.bar.position.y = 2.25; root3.add(vis.bar); }
      vis.mats = [mat];
    } else {
      const base = accent.clone().offsetHSL((u.id * 0.137) % 0.3 - 0.15, 0, u.boss ? -0.1 : 0);
      const mat = keep(new THREE.MeshStandardMaterial({ color: base, roughness: 0.5, emissive: base, emissiveIntensity: 0.15, flatShading: true }));
      let geo, y = 0.7;
      switch (u.shape) {
        case 'atk': geo = new THREE.ConeGeometry(0.7, 1.6, 6); y = 0.8; break;
        case 'tank': geo = new THREE.BoxGeometry(1.3, 1.2, 1.3); y = 0.6; break;
        case 'spd': geo = new THREE.OctahedronGeometry(0.75); y = 0.95; break;
        default: geo = new THREE.SphereGeometry(0.75, 14, 10); y = 0.65;
      }
      const m = new THREE.Mesh(keep(geo), mat); m.position.y = y; if (u.shape === 'bal') m.scale.y = 0.8; body.add(m);
      const eyeM = keep(new THREE.MeshBasicMaterial({ color: u.boss ? 0xff2a2a : 0xffffff }));
      for (const sx of [-0.22, 0.22]) { const e = new THREE.Mesh(keep(new THREE.SphereGeometry(0.1, 8, 6)), eyeM); e.position.set(sx, y + 0.15, 0.62); body.add(e); }
      const sc = u.boss ? 1.9 : u.minion ? 0.75 : 1;
      body.scale.setScalar(sc);
      if (u.boss) {
        const crown = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.45, 0.5, 0.35, 6, 1, true)), keep(new THREE.MeshStandardMaterial({ color: 0xffcb3d, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide })));
        crown.position.y = y + 1.0; body.add(crown);
      }
      height = (y * 2 + 0.3) * sc;
      vis.bar = hpBar(u.boss ? 0xffcb3d : 0xff5a6e); vis.bar.position.y = height + 0.35; vis.bar.scale.setScalar(u.boss ? 1.6 : u.minion ? 0.7 : 1); root3.add(vis.bar);
      if (!u.minion) { const lbl = labelSprite(u.name, u.boss ? 'BOSS' : '', '#ffcb3d'); lbl.position.y = height + (u.boss ? 1.7 : 0.9); lbl.scale.multiplyScalar(u.boss ? 1.2 : 0.85); root3.add(lbl); }
      vis.mats = [mat];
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
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.28, transparent: true, depthWrite: false }));
    addFx(pts, 0.6, (f, k, dt) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < n; i++) { vel[i][1] -= 12 * dt; a[i * 3] += vel[i][0] * dt; a[i * 3 + 1] = Math.max(0.05, a[i * 3 + 1] + vel[i][1] * dt); a[i * 3 + 2] += vel[i][2] * dt; }
      geo.attributes.position.needsUpdate = true; pts.material.opacity = 1 - k;
    });
  }
  const TELE = new Map();
  function onEvent(e) {
    const v = e.id != null ? VIS.get(e.id) : null;
    switch (e.type) {
      case 'spawn': if (!VIS.has(e.id)) { const u = W.units.find((x) => x.id === e.id); if (u) { const vv = buildUnit(u); vv.body.scale.multiplyScalar(0.01); vv.grow = 0; } } break;
      case 'swing': {
        const m = flatSector(e.x, e.z, e.face, 0.5, e.range, (e.arc * Math.PI) / 180, e.foe ? 0xff5a6e : e.fin ? 0xffe9a8 : 0xffffff, 0.55);
        addFx(m, e.fin ? 0.26 : 0.18, (f, k) => { m.material.opacity = 0.55 * (1 - k); });
        if (v) v.swing = 0.2;
        const t = TELE.get(e.id); if (t) { scene.remove(t); t.geometry.dispose(); t.material.dispose(); TELE.delete(e.id); }
        break;
      }
      case 'tele': {
        const old = TELE.get(e.id); if (old) { scene.remove(old); old.geometry.dispose(); old.material.dispose(); }
        const m = e.r ? new THREE.Mesh(new THREE.CircleGeometry(e.r, 40), new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.15, depthWrite: false }))
          : flatSector(e.x, e.z, e.face, 0.3, e.range, (e.arc * Math.PI) / 180, 0xff2a3a, 0.15);
        if (e.r) { m.rotation.x = -Math.PI / 2; m.position.set(e.x, 0.05, e.z); }
        scene.add(m); TELE.set(e.id, m); m.userData = { t: 0, life: e.t };
        break;
      }
      case 'boom': {
        const col = e.kind === 'fire' ? 0xff7a3d : e.kind === 'meteor' ? 0xffcb3d : 0xff5a6e;
        ringFx(e.x, e.z, e.r, col, 0.5); burst(e.x, 0.4, e.z, col, 18, 8);
        if (e.kind === 'slam') { for (const [id, m] of TELE) if (m.geometry.type === 'CircleGeometry') { scene.remove(m); m.geometry.dispose(); m.material.dispose(); TELE.delete(id); } }
        if (Math.hypot(meU.x - e.x, meU.z - e.z) < e.r + 3) shake = Math.max(shake, 0.25);
        break;
      }
      case 'cast': {
        const col = SKILL_COLOR[e.type] || 0xffffff;
        if (v) { v.cast = 0.3; popText(e.name, v, '#' + new THREE.Color(col).getHexString()); }
        switch (e.type) {
          case 'strike': { const m = flatSector(e.x, e.z, e.face, 0.5, 4.2, (150 * Math.PI) / 180, col, 0.7); addFx(m, 0.3, (f, k) => { m.material.opacity = 0.7 * (1 - k); }); break; }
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
            const tm = new THREE.Mesh(new THREE.CircleGeometry(e.type === 'burn' ? 2.6 : 2.8, 36), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, depthWrite: false }));
            tm.rotation.x = -Math.PI / 2; tm.position.set(e.tx, 0.05, e.tz);
            const life = e.type === 'burn' ? 0.45 : 0.6;
            addFx(tm, life, (f, k) => { tm.material.opacity = 0.15 + 0.25 * k; });
            const ball = new THREE.Mesh(new THREE.SphereGeometry(e.type === 'burn' ? 0.45 : 0.8, 12, 10), new THREE.MeshBasicMaterial({ color: col }));
            const sx = e.type === 'burn' ? e.x : e.tx + 3, sz = e.type === 'burn' ? e.z : e.tz - 2;
            addFx(ball, life, (f, k) => { ball.position.set(sx + (e.tx - sx) * k, e.type === 'burn' ? 1 + Math.sin(k * Math.PI) * 4 : 12 * (1 - k), sz + (e.tz - sz) * k); });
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
        if (e.me) shake = Math.max(shake, e.crit ? 0.3 : 0.16);
        if (!e.me && performance.now() - lastHitSfx > 70) { lastHitSfx = performance.now(); cfg.sfx?.hit?.(); }
        break;
      }
      case 'heal': if (v && e.h > 0) numText('+' + fmt(e.h), v, 'heal'); break;
      case 'miss': if (v) numText('回避', v, 'miss'); break;
      case 'stun': if (v) numText('気絶！', v, 'miss'); break;
      case 'counter': if (v) ringFx(v.u.x, v.u.z, 1.6, 0xff9a3d, 0.3); break;
      case 'pop': burst(e.x, 1, e.z, e.kind === 'curse' ? 0xb97bff : 0x8ad8ff, 6, 3); break;
      case 'spark': burst(e.x, 1, e.z, 0xffffff, 5, 3); break;
      case 'dash': if (v) ringFx(v.u.x, v.u.z, 1.2, 0xffffff, 0.25); break;
      case 'die': if (v) { v.dieT = 0; burst(e.x, 1, e.z, e.boss ? 0xffcb3d : 0xffffff, e.boss ? 40 : 16, e.boss ? 10 : 6); } break;
      case 'wave': banner('援軍が来た！'); break;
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
  root.querySelectorAll('.ar-b').forEach((b) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const k = b.dataset.b;
      if (k === 'atk') { atkHeld.btn = true; syncAtk(); } else input[k] = true;
      b.classList.add('press');
    });
    const up = () => { if (b.dataset.b === 'atk') { atkHeld.btn = false; syncAtk(); } b.classList.remove('press'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
  });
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
  $('.ar-exit').addEventListener('click', (e) => {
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
    const main = foes.find((u) => u.boss) || foes.find((u) => u.kind === 'hero') || foes.find((u) => u.leader && u.alive) || foes.find((u) => u.alive) || foes[0];
    if (main) {
      const k = main.id + '';
      if (k !== foeKey) { foeKey = k; hud.foeNm.innerHTML = `<b>${esc(main.name)}</b>${main.kind === 'hero' && main.f.title ? ` <span class="t${main.f.tier}">${esc(main.f.title)}</span>` : main.boss ? ' <span class="t4">BOSS</span>' : ''}`; }
      hud.foeHp.style.width = Math.max(0, (main.hp / main.maxHp) * 100) + '%';
      hud.foeN.textContent = `${fmt(main.hp)} / ${fmt(main.maxHp)}`;
    }
    const left = foes.filter((u) => u.alive).length;
    if (W.mode === 'pve') hud.sub.textContent = `残り ${left}体`;
    else hud.sub.textContent = W.t > W.heatStart ? `🔥 ヒートアップ ×${W.heat().toFixed(1)}` : '';
    const tl = W.timeLimit ? Math.max(0, W.timeLimit - W.t) : W.t;
    hud.time.textContent = `${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')}`;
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
  let raf = 0, last = performance.now(), countdown = cfg.countdown ?? 3, alive = true;
  function resize() {
    const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);
  centerEl.innerHTML = `<div class="ar-count">${Math.ceil(countdown)}</div>`;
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
    for (const e of W.ev.splice(0)) onEvent(e);
    if (W.over && !endSent && now - endAt > 1100) { endSent = true; cfg.onEnd?.(W.result); }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0 && countdown <= 0) centerEl.innerHTML = ''; }
    // キャラ
    for (const [id, v] of VIS) {
      const u = v.u;
      v.root.position.x += (u.x - v.root.position.x) * Math.min(1, dt * 30);
      v.root.position.z += (u.z - v.root.position.z) * Math.min(1, dt * 30);
      v.body.rotation.y = u.face;
      if (v.grow != null) { v.grow = Math.min(1, v.grow + dt * 3); const s0 = u.boss ? 1.9 : u.minion ? 0.75 : 1; v.body.scale.setScalar(s0 * (0.01 + 0.99 * v.grow)); if (v.grow >= 1) v.grow = null; }
      const bob = u.moving ? Math.abs(Math.sin(now / 90)) * 0.12 : Math.sin(now / 400) * 0.03;
      v.body.position.y = bob;
      if (v.sword) { v.swing = Math.max(0, (v.swing || 0) - dt); v.sword.rotation.y = v.swing > 0 ? -1.6 + (1 - v.swing / 0.2) * 3.2 : -0.5; v.sword.rotation.x = v.cast > 0 ? -1 : 0; }
      v.cast = Math.max(0, (v.cast || 0) - dt);
      v.flashT = Math.max(0, (v.flashT || 0) - dt);
      for (const m of v.mats) m.emissiveIntensity = v.flashT > 0 ? 0.9 : u.wind ? 0.5 + Math.sin(now / 40) * 0.3 : 0.15;
      if (v.aura) { v.aura.rotation.z += dt * 1.5; v.aura.material.opacity = 0.6 + Math.sin(now / 300) * 0.25; }
      if (v.pillar) v.pillar.material.opacity = 0.08 + Math.sin(now / 500) * 0.05;
      v.bubble.visible = u.fx.guard.t > 0; v.spikes.visible = u.fx.counter.t > 0; v.rage.visible = u.fx.atkUp.t > 0;
      if (v.spikes.visible) v.spikes.rotation.z += dt * 4;
      v.stars.visible = u.fx.stun > 0; v.stars.position.y = v.height + 0.2; v.stars.rotation.z += dt * 6;
      if (v.bar) {
        v.bar.quaternion.copy(camera.quaternion);
        const r = Math.max(0, u.hp / u.maxHp), fg = v.bar.userData.fg;
        fg.scale.x = 1.56 * r; fg.position.x = -0.78 * (1 - r);
        v.bar.visible = u.alive && (u.hp < u.maxHp || u.boss || u.kind === 'hero');
      }
      v.root.traverse((o) => { if (o.isSprite) o.visible = u.alive; });
      if (!u.alive) {
        v.dieT = (v.dieT ?? 0) + dt;
        v.body.scale.multiplyScalar(Math.max(0, 1 - dt * 4)); v.root.position.y = -v.dieT * 0.5;
        if (v.dieT > 0.8) { scene.remove(v.root); VIS.delete(id); }
      }
    }
    // 予兆
    for (const [id, m] of TELE) {
      m.userData.t += dt;
      m.material.opacity = 0.12 + 0.4 * Math.min(1, m.userData.t / m.userData.life);
      const u = W.units.find((x) => x.id === id);
      if (!u || !u.alive || (!u.wind && m.userData.t > 0.1)) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); TELE.delete(id); }
    }
    syncProjs(dt); syncZones(now);
    for (let i = FX.length - 1; i >= 0; i--) {
      const f = FX[i]; f.t += dt; const k = Math.min(1, f.t / f.life);
      f.update && f.update(f, k, dt);
      if (k >= 1) { scene.remove(f.obj); f.obj.geometry?.dispose(); f.obj.material?.dispose(); FX.splice(i, 1); }
    }
    gems.forEach((g, i) => { g.rotation.y += dt; g.position.y = 5.8 + Math.sin(now / 600 + i) * 0.25; });
    // カメラ
    const portrait = camera.aspect < 1;
    const off = portrait ? [0, 12.5, 14.5] : [0, 9.5, 11.5];
    const tgt = W.me.alive ? W.me : { x: camLook.x, z: camLook.z };
    camLook.x += (tgt.x - camLook.x) * Math.min(1, dt * 6); camLook.z += (tgt.z - camLook.z) * Math.min(1, dt * 6);
    camPos.set(camLook.x + off[0], off[1], camLook.z + off[2]);
    shake = Math.max(0, shake - dt);
    camera.position.copy(camPos);
    if (shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
    camera.lookAt(camLook.x, 0.8, camLook.z - 2);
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
        m.scale.setScalar(p.r); scene.add(m); PROJ.set(p, m);
      }
      m.position.set(p.x, 1, p.z);
    }
    for (const [p, m] of PROJ) if (!seen.has(p)) { scene.remove(m); m.material.dispose(); PROJ.delete(p); }
  }
  const ZONE = new Map();
  const zoneGeo = keep(new THREE.CircleGeometry(1, 36));
  function syncZones(now) {
    const seen = new Set();
    for (const z of W.zones) {
      seen.add(z);
      let m = ZONE.get(z);
      if (!m) { m = new THREE.Mesh(zoneGeo, new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.4, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.scale.setScalar(z.r); m.position.set(z.x, 0.07, z.z); scene.add(m); ZONE.set(z, m); }
      m.material.opacity = 0.3 + Math.sin(now / 60) * 0.1;
    }
    for (const [z, m] of ZONE) if (!seen.has(z)) { scene.remove(m); m.material.dispose(); ZONE.delete(z); }
  }
  raf = requestAnimationFrame((t) => { last = t; frame(t); });

  // ---------- 外から使う ----------
  return {
    world: W,
    showResult(html) { const r = $('.ar-result'); r.innerHTML = html; r.hidden = false; root.querySelector('.ar-btns').hidden = true; },
    banner,
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); removeEventListener('resize', resize);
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
