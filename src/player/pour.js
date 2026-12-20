import * as THREE from 'three';
import { texture, unit } from '../game/coffee.js';

// Both hands share camera space. Put the receiving cup in the left hand,
// then solve the right wrist position from the pitcher lip and liquid level.
export function createPour({ group, rig, anchor, spout, geometry, mesh, ownMaterial, topTexture,
  bodyGeo, sleeveGeo, liquidGeo, paper, sleeve, foam, skin, cuff, milkDisc }) {
  const left = new THREE.Group();
  left.name = 'pour.left';
  group.add(left);
  const cup = new THREE.Group();
  left.add(cup);
  const inside = ownMaterial(paper.clone());
  inside.side = THREE.BackSide;
  mesh(bodyGeo,paper,cup);
  mesh(bodyGeo,inside,cup);
  mesh(sleeveGeo,sleeve,cup).position.y = -0.018;
  const rim = mesh(geometry(new THREE.TorusGeometry(0.043,0.0018,8,40)),paper,cup);
  rim.rotation.x = Math.PI/2;
  rim.position.y = 0.066;
  const drink = ownMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36 }));
  const liquid = mesh(liquidGeo,drink,cup);
  liquid.name = 'pour.surface';
  liquid.rotation.x = -Math.PI/2;
  const pool = mesh(liquidGeo,foam,cup);
  pool.rotation.x = -Math.PI/2;
  const wrist = mesh(geometry(new THREE.CylinderGeometry(0.024,0.032,0.223,16)),cuff,left);
  wrist.position.set(-0.099,-0.10,0.055);
  wrist.rotation.set(-0.49,0,-0.5);
  const palm = mesh(geometry(new THREE.SphereGeometry(0.035,14,10)),skin,left);
  palm.position.set(-0.052,-0.019,0.006);
  palm.scale.set(0.6,1.13,1.07);
  const fingerGeo = geometry(new THREE.CapsuleGeometry(0.007,0.028,4,8));
  for (let i=0; i<4; i++) {
    const finger = mesh(fingerGeo,skin,left);
    finger.rotation.set(0,-0.61,1.5);
    finger.position.set(-0.029,-0.041 + i*0.015,-0.033);
  }
  const thumb = mesh(fingerGeo,skin,left);
  thumb.position.set(-0.025,0.004,0.044);
  thumb.rotation.set(0,-0.5,-1.25);
  thumb.scale.setScalar(1.28);
  const stream = mesh(geometry(new THREE.CylinderGeometry(0.003,0.002,1,12)),foam,group);
  stream.name = 'pour.stream';
  stream.visible = left.visible = false;
  const start = new THREE.Vector3(), end = new THREE.Vector3(), segment = new THREE.Vector3();
  const up = new THREE.Vector3(0,1,0);
  const tip = new THREE.Vector3(), offset = new THREE.Vector3();
  const entry = new THREE.Vector3();
  let sway = 0;

  return function update(view, dt) {
    const h = view?.hold;
    if (h?.kind !== 'milk' || !view.jug || !view.cup) {
      left.visible = stream.visible = false;
      sway = 0;
      return;
    }
    const { cup: drinkCup, jug } = view;
    const m = texture(jug);
    const available = jug.volume * (1 + m.air/100);
    const ml = Math.min(available,h.line*h.value);
    const fill = unit((drinkCup.volume + ml) / drinkCup.capacity);
    const progress = unit(h.elapsed / 0.30);
    const low = h.lowered == null ? 0 : unit((h.value-h.lowered)*10);
    const pouring = ml < available;
    const sink = -0.058 + 0.119 * fill;
    const matcha = drinkCup.flavours.includes('matcha');
    const espresso = !!drinkCup.contents.espresso;
    const paint = low && (espresso || matcha) && jug.stage === 'rest' && ['wet','micro'].includes(m.foam);
    const photo = paint && h.value > 0.82 ? matcha ? 'matcha' : h.strokes >= 4 ? 'rosetta' : 'heart'
      : espresso ? (ml < 35 ? 'crema' : 'plain') : 'foam';
    const map = topTexture(photo);
    if (drink.map !== map) { drink.map = map; drink.needsUpdate = true; }
    drink.color.setHex(matcha && !paint ? 0x92af5e : 0xffffff);
    left.visible = true;
    left.scale.setScalar(drinkCup.size === 'venti' ? 1.08 : drinkCup.size === 'tall' ? 0.94 : 1);
    left.position.set(-0.052,-0.06 - (1-progress)*0.13,-0.44);
    left.rotation.x = 0.47 - fill*0.18;
    left.rotation.z = -0.2*(1-fill);
    liquid.position.y = sink;
    liquid.scale.setScalar((0.032+fill*0.011)/0.038);
    pool.visible = !!paint && h.value <= 0.82;
    pool.position.y = sink+0.001;
    pool.scale.setScalar(Math.min(0.43,Math.max(0,h.value-h.lowered)*1.6));
    milkDisc.position.y = 0.007 + 0.09 * unit((available-ml)/650);
    milkDisc.visible = pouring;

    sway += ((h.direction || 0) * low * 0.009 - sway) * (1 - Math.exp(-dt * 18));
    end.set(sway,sink,0).multiplyScalar(left.scale.x).applyQuaternion(left.quaternion).add(left.position);
    rig.rotation.set(-0.05,-0.14,0.82 + 0.52*unit(ml/available),'YXZ');
    tip.set(-0.010,0,0).add(spout.position).add(anchor.position).applyQuaternion(rig.quaternion);
    // Keep the lip clear of the rim, even on a short fill.
    offset.set(0.018 - 0.012*low, Math.max(0.078-sink,0.136-0.099*low),-0.006);
    entry.copy(end).add(offset).sub(tip);
    rig.position.lerp(entry, progress);
    start.copy(rig.position).add(tip);
    stream.visible = pouring && progress >= 0.9;
    segment.subVectors(start,end);
    stream.position.copy(end).lerp(start,0.5);
    stream.scale.set(1+low*0.72,segment.length(),1+low*0.72);
    stream.quaternion.setFromUnitVectors(up,segment.normalize());
  };
}
