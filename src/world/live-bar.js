import * as THREE from 'three';
import { coffeeSurface } from '../gfx/coffee.js';
import { mulberry32 } from '../core/rng.js';

// Small moving parts share the geometry and materials lifetime of equipment.
export function liveBar(ctx, group, materials, ownedMaterials, ownedTextures) {
  const { back, kiosk, front } = ctx.layout;
  const y = kiosk.backTop;
  const z = kiosk.backSlab.z1 - 0.03;
  const gx = back.espresso.groups[0];
  const gz = z - 0.075;
  const rng = mulberry32(4120);

  function own(m) { ownedMaterials.add(m); return m; }
  function mesh(name, geo, material, x, up, depth, parent = group) {
    const m = new THREE.Mesh(geo, material);
    m.name = 'live.' + name;
    m.position.set(x,up,depth);
    parent.add(m);
    return m;
  }
  function texture(canvas) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    ownedTextures.add(map);
    return map;
  }
  function surface(kind) {
    return own(new THREE.MeshStandardMaterial({ map: texture(coffeeSurface(kind)), roughness: 0.34 }));
  }
  const crema = surface('crema');
  const coffee = own(new THREE.MeshStandardMaterial({ color: 0x502210, roughness: 0.28 }));
  const syrup = own(new THREE.MeshStandardMaterial({ color: 0x753710, roughness: 0.23 }));
  const white = own(new THREE.MeshStandardMaterial({ color: 0xfff4de, roughness: 0.23 }));
  const warm = own(new THREE.MeshBasicMaterial({ color: 0xffe6be, toneMapped: false }));
  const steel = materials.chrome;
  const cylinder = (r,h) => new THREE.CylinderGeometry(r,r,h,32);
  const torus = (r,w) => new THREE.TorusGeometry(r,w,8,36);
  const box = (w,h,d) => new THREE.BoxGeometry(w,h,d);
  const shotBase = y + 0.068;
  mesh('scale',box(0.127,0.012,0.136),materials.black,gx,shotBase-0.005,gz);
  mesh('glass',new THREE.CylinderGeometry(0.029,0.025,0.058,36,1,true),
    materials.glass,gx,shotBase+0.03,gz);
  mesh('rim',torus(0.029,0.0016),materials.glass,gx,shotBase+0.059,gz).rotation.x = Math.PI/2;
  const body = mesh('shot', cylinder(0.025,1),coffee,gx,shotBase,gz);
  const cap = mesh('crema',new THREE.CircleGeometry(0.026,36),crema,gx,shotBase,gz);
  cap.rotation.x = -Math.PI/2;
  const streams = [-1,1].map(sign =>
    mesh('stream',new THREE.CylinderGeometry(0.0017,0.0012,1,8),syrup,gx + sign*0.016,y,gz));
  mesh('taskLight',box(0.96,0.008,0.013),warm,back.espresso.x,y+0.417,z+0.035);
  const illumination = new THREE.PointLight(0xffd7aa,0.09,0.65,1.8);
  illumination.position.set(gx+0.105,y+0.29,gz+0.07);
  group.add(illumination);

  // The display is recessed between the machine's three physical gauges.
  const panel = document.createElement('canvas');
  panel.width = 512; panel.height = 196;
  const display = texture(panel);
  const oled = own(new THREE.MeshBasicMaterial({ map: display, toneMapped: false }));
  const displayX = (gx + back.espresso.x) / 2;
  mesh('bezel',box(0.298,0.121,0.01),steel,displayX,y+0.543,z+0.056);
  mesh('screen',new THREE.PlaneGeometry(0.285,0.109),oled,displayX,y+0.543,z+0.063);
  const c = panel.getContext('2d');
  let lastDisplay;
  function refreshDisplay(reading, phase) {
    const weight = (reading?.grams ?? 0).toFixed(1);
    const seconds = (reading?.seconds ?? 0).toFixed(1);
    const bar = (reading?.bar ?? 0).toFixed(1);
    const next = weight + '/' + seconds + '/' + phase;
    if (next === lastDisplay) return;
    lastDisplay = next;
    c.fillStyle = '#071815'; c.fillRect(0,0,512,196);
    c.textAlign = 'left';
    c.fillStyle = '#9dffd0'; c.font = 'bold 25px monospace';
    c.fillText('01   /   ' + phase, 19, 35);
    c.textAlign = 'right'; c.fillText('93 °C',490,35);
    c.fillStyle = '#f7fff7'; c.font = 'bold 63px monospace';
    c.fillText(weight+'g',227,118);
    c.fillText(seconds+'s',490,118);
    c.fillStyle = '#ffad71'; c.font = 'bold 24px monospace';
    c.fillText(bar+' BAR',490,174);
    c.fillStyle = '#23403a'; c.fillRect(22,155,297,16);
    c.fillStyle = '#72e6ae'; c.fillRect(22,155,Math.min(297,297*Number(weight)/36),16);
    display.needsUpdate = true;
  }

  // Portafilter basket sits on the grinder forks while the burrs spin.
  const grinder = back.grinder;
  const tray = new THREE.Group();
  tray.position.set(grinder.x, y+0.12, grinder.z+0.175);
  group.add(tray);
  mesh('basket',new THREE.CylinderGeometry(0.047,0.042,0.038,28),steel,0,0,0,tray);
  mesh('basketLip',torus(0.046,0.004),steel,0,0.021,0,tray).rotation.x = Math.PI/2;
  mesh('grip',cylinder(0.013,0.16),materials.black,0,0,0.108,tray).rotation.x = Math.PI/2;
  const grounds = mesh('grounds',new THREE.ConeGeometry(0.041,0.026,24),coffee,0,0.018,0,tray);
  const grains = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.0016,0),coffee,85);
  grains.frustumCulled = false;
  tray.add(grains);
  const paths = Array.from({ length: grains.count }, () => [rng()-0.5,rng()-0.5,rng()]);
  const dummy = new THREE.Object3D();
  const steam = back.steamWand;
  const milk = mesh('microfoam',cylinder(0.062,0.003),white,steam.x+0.035,y+0.116,steam.z+0.08);
  const ripple = mesh('whirlpool',torus(0.034,0.0025),materials.paper,steam.x+0.035,y+0.12,steam.z+0.08);
  ripple.rotation.x = Math.PI/2;

  // A finished cup remains on the pickup tray briefly while its owner collects.
  const pickup = new THREE.Group();
  const pos = front.handoff;
  pickup.position.set((pos.x0+pos.x1)/2,kiosk.counterTop+0.03,(pos.z0+pos.z1)/2);
  group.add(pickup);
  mesh('takeaway',new THREE.CylinderGeometry(0.046,0.032,0.13,28),materials.paper,0,0.065,0,pickup);
  mesh('sleeve',new THREE.CylinderGeometry(0.043,0.038,0.05,28),materials.cardboard,0,0.064,0,pickup);
  mesh('lid',cylinder(0.048,0.011),materials.black,0,0.133,0,pickup);
  const bag = mesh('bag',box(0.134,0.205,0.09),materials.cardboard,-0.16,0.102,0,pickup);
  const beans = group.getObjectByName('equip.grinder.beans');
  const beanY = beans?.position.y;
  const needles = group.getObjectByName('equip.espresso.gaugeNeedles');
  let nextRefresh = -1;
  const phase = ['IDLE','LOCKED','BREWING','READY','FLUSH'];
  function update(t) {
    const bar = ctx.bar;
    const { shot, jug, hold, dirtyGroup, puck } = bar?.view ?? {};
    const r = shot?.reading;
    const liquidH = Math.max(0.001, Math.min(0.054, (r?.grams || 0) * 0.00057));
    body.visible = cap.visible = !!r && r.grams > 0.1;
    body.scale.y = liquidH;
    body.position.y = shotBase + liquidH*0.5;
    cap.position.y = shotBase + liquidH + 0.0005;
    for (const [i,stream] of streams.entries()) {
      stream.visible = !!shot?.running && r.flow > 0.05;
      if (!stream.visible) continue;
      const scale = Math.sqrt(r.flow / 2) * (1 + 0.09 * Math.sin(t*45+i));
      stream.scale.set(scale,y+0.16-cap.position.y,scale);
      stream.position.y = (cap.position.y + y + 0.16) / 2;
      stream.rotation.z = 0.021*Math.sin(t*20+i*3);
      syrup.color.setHex(0x54210a).lerp(warm.color,Math.min(0.66, r.grams / 90));
    }
    if (t >= nextRefresh) {
      refreshDisplay(r,phase[shot ? shot.running ? 2 : 3 : dirtyGroup ? 4 : puck?.locked ? 1 : 0]);
      nextRefresh = t + 0.07;
    }
    if (needles) {
      const angle = 2.1 - (shot?.running ? r.bar : 0) * 0.38;
      dummy.rotation.set(0,0,angle);
      dummy.position.set(gx - back.espresso.x - 0.012*Math.sin(angle),y+0.545+0.012*Math.cos(angle),z-back.espresso.z+0.067);
      dummy.updateMatrix();
      needles.setMatrixAt(0,dummy.matrix);
      needles.instanceMatrix.needsUpdate = true;
    }
    if (beans && bar) {
      const fill = Math.min(1, Math.max(0.01, (bar.stock.remaining.beans - (hold?.dose || 0)) / 180));
      beans.scale.y = fill;
      beans.position.y = beanY - (1 - fill) * 0.0675;
    }
    tray.visible = hold?.kind === 'dose';
    if (tray.visible) {
      grounds.scale.y = Math.min(1,hold.value);
      for (let i=0; i<paths.length; i++) {
        const [a,b,p] = paths[i], u = (p + t*5) % 1;
        dummy.position.set(a*(0.012+u*0.03),0.063-u*u*0.038,b*0.017);
        dummy.updateMatrix(); grains.setMatrixAt(i,dummy.matrix);
      }
      grains.instanceMatrix.needsUpdate = true;
    }
    milk.visible = !!jug;
    ripple.visible = jug?.stage === 'air' || jug?.stage === 'roll';
    if (jug) {
      milk.position.y = y + 0.052 + Math.min(0.11, jug.volume / 650 * 0.11 * (1 + jug.airSeconds * 0.1));
      ripple.position.y = milk.position.y+0.002;
      ripple.scale.setScalar(0.9+0.2*Math.sin(13*t));
    }
    pickup.visible = !!bar?.result && bar.result.until - bar.view.time > 3.8;
    bag.visible = !!bar?.result?.built.food;
  }
  update(0);
  return update;
}
