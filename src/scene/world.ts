import * as THREE from 'three';
import { dotTexture, mesh, rng, snowy, std } from './materials';

const noise = (x: number, z: number) =>
  Math.sin(x * 0.55 + 1.3) * Math.cos(z * 0.48) * 0.5 + Math.sin(x * 1.3 + z * 0.9) * 0.18 + Math.sin(z * 2.1 - x * 0.7) * 0.07;

/** Snow height at a point: a calm clearing that rolls up into hills. */
export function groundY(x: number, z: number) {
  const d = Math.hypot(x, z);
  const away = THREE.MathUtils.smoothstep(d, 5, 16);
  const behind = THREE.MathUtils.smoothstep(-z, 12, 48);
  return noise(x, z) * (0.12 + away * 0.6) + behind * (6 + 3.4 * Math.sin(x * 0.11 + 0.8) + 1.5 * Math.sin(x * 0.27));
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float y = vP.y;
        vec3 c = mix(vec3(.46,.24,.26), vec3(.20,.17,.33), smoothstep(.03, .14, y));
        c = mix(c, vec3(.045,.085,.23), smoothstep(.10, .26, y));
        c = mix(c, vec3(.012,.028,.095), smoothstep(.22, .55, y));
        vec2 g = vec2(atan(vP.z, vP.x) * 60., y * 70.);
        vec2 id = floor(g); float r = h(id);
        vec2 o = fract(g) - .5 - (vec2(h(id + 3.), h(id + 9.)) - .5) * .6;
        c += step(.93, r) * smoothstep(.09, .0, length(o)) * smoothstep(.12, .3, y) * (.4 + r * .6);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(140, 48, 32), mat);
}

export function makeGround() {
  const geo = new THREE.PlaneGeometry(170, 110, 240, 160).rotateX(-Math.PI / 2).translate(0, 0, -30);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std('#e9f0fb', 0.95));
  m.receiveShadow = true;
  return m;
}

/** Snow-laden pines, all drawn in one go. */
export function makeForest(count: number) {
  const r = rng(7);
  const tiers: THREE.BufferGeometry[] = [];
  for (let t = 0; t < 5; t++) {
    const g = new THREE.ConeGeometry(1.15 - t * 0.2, 1.25, 11, 3, true).translate(0, 0.9 + t * 0.62, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + 0.16 * Math.sin(a * 5 + t * 2);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
      p.setY(i, p.getY(i) - 0.14 * Math.sin(a * 5 + t * 2));
    }
    g.computeVertexNormals();
    tiers.push(g);
  }
  const spots: THREE.Matrix4[] = [];
  const o = new THREE.Object3D();
  while (spots.length < count) {
    const z = -8 - Math.pow(r(), 0.8) * 42;
    const x = (r() - 0.5) * (44 + -z * 1.7);
    if (Math.abs(x) < 5 && z > -13) continue;
    if (x > -14 && x < -4 && z > -19) continue; // the cabin's clearing
    o.position.set(x, groundY(x, z) - 0.25, z);
    o.rotation.set((r() - 0.5) * 0.06, r() * 6.3, (r() - 0.5) * 0.06);
    const s = 1 + r() * 1.5;
    o.scale.set(s * (0.8 + r() * 0.3), s * 1.15, s * (0.8 + r() * 0.3));
    o.updateMatrix();
    spots.push(o.matrix.clone());
  }
  const group = new THREE.Group();
  const mat = snowy(std('#1d4a42', 0.95, { side: THREE.DoubleSide }), 0.47);
  for (const g of tiers) {
    const inst = new THREE.InstancedMesh(g, mat, count);
    spots.forEach((m, i) => inst.setMatrixAt(i, m));
    group.add(inst);
  }
  return group;
}

export function makeCabin() {
  const g = new THREE.Group();
  const wood = snowy(std('#6d4029', 0.9), 0.75);
  const dark = snowy(std('#40241a', 0.9), 0.6);
  const lit = new THREE.MeshBasicMaterial({ color: '#ffc875' });
  const W = 4.4, D = 3.4, R = 0.17;
  for (let i = 0; i < 8; i++) {
    const y = R + i * R * 1.9;
    for (const s of [-1, 1]) {
      const a = mesh(new THREE.CylinderGeometry(R, R, W + 0.5, 10).rotateZ(Math.PI / 2), wood, 0, y, (s * D) / 2);
      const b = mesh(new THREE.CylinderGeometry(R, R, D + 0.5, 10).rotateX(Math.PI / 2), wood, (s * W) / 2, y + R * 0.9, 0);
      g.add(a, b);
    }
  }
  const top = R + 8 * R * 1.9;
  const gable = new THREE.Shape([new THREE.Vector2(-D / 2 - 0.1, 0), new THREE.Vector2(D / 2 + 0.1, 0), new THREE.Vector2(0, 1.75)]);
  for (const s of [-1, 1]) {
    const m = mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.16, bevelEnabled: false }).rotateY(Math.PI / 2), dark, s * (W / 2) - 0.08, top - 0.25, 0);
    g.add(m);
  }
  // Roof boards with a thick, rounded blanket of snow over them.
  const snow = std('#eef4ff', 0.95);
  const slope = Math.atan2(1.75, D / 2 + 0.1), len = 2.95;
  for (const s of [-1, 1]) {
    const side = new THREE.Group();
    side.add(mesh(new THREE.BoxGeometry(W + 1, 0.12, len), dark, 0, 0, len / 2));
    const drift = new THREE.BoxGeometry(W + 1.05, 0.34, len + 0.08, 30, 3, 16);
    const p = drift.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ex = Math.abs(x) / (W / 2 + 0.52), ez = Math.max(0, z / (len / 2));
      const round = Math.pow(ex, 8) * 0.17 + Math.pow(ez, 8) * 0.17;
      if (y > 0) p.setY(i, y - round + Math.sin(x * 2.3 + z) * 0.05);
      else if (z > len / 2 - 0.05) p.setY(i, y - 0.09 - Math.abs(Math.sin(x * 3.1)) * 0.09);
    }
    drift.computeVertexNormals();
    side.add(mesh(drift, snow, 0, 0.22, len / 2));
    side.position.set(0, top + 1.52, 0);
    side.rotation.set(slope, s < 0 ? Math.PI : 0, 0, 'YXZ');
    g.add(side);
  }
  const front = D / 2 + R;
  const door = mesh(new THREE.BoxGeometry(0.95, 1.85, 0.1), std('#8e2027', 0.7), 0.1, 0.95, front);
  const knob = mesh(new THREE.SphereGeometry(0.05, 12, 8), std('#d8b16a', 0.3, { metalness: 0.8 }), 0.42, 0.95, front + 0.09);
  const wreath = mesh(new THREE.TorusGeometry(0.21, 0.07, 8, 20), snowy(std('#24563f', 1), 0.3), 0.1, 1.4, front + 0.09);
  g.add(door, knob, wreath);
  for (const x of [-1.35, 1.45]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.8), lit);
    pane.position.set(x, 1.3, front + 0.03);
    g.add(pane);
    for (const [w, h, dx, dy] of [[0.99, 0.08, 0, 0.42], [1.1, 0.1, 0, -0.44], [0.08, 0.9, -0.45, 0], [0.08, 0.9, 0.45, 0], [0.04, 0.8, 0, 0], [0.85, 0.04, 0, 0]])
      g.add(mesh(new THREE.BoxGeometry(w, h, 0.1), dark, x + dx, 1.3 + dy, front + 0.05));
    g.add(mesh(new THREE.CapsuleGeometry(0.08, 0.95, 4, 10).rotateZ(Math.PI / 2), snow, x, 0.95, front + 0.1));
  }
  const stone = snowy(std('#6c6a72', 1), 0.6);
  g.add(mesh(new THREE.BoxGeometry(0.7, 2.1, 0.7), stone, -1.3, top + 1.4, -0.6));
  g.add(mesh(new THREE.BoxGeometry(0.86, 0.2, 0.86), snow, -1.3, top + 2.5, -0.6));
  const lamp = new THREE.PointLight('#ff9d4a', 13, 10, 1.8);
  lamp.position.set(0, 1.3, front + 1.3);
  g.add(lamp);

  const smokeMat = new THREE.SpriteMaterial({ map: dotTexture(), color: '#b9bfd6', transparent: true, depthWrite: false });
  const puffs = Array.from({ length: 9 }, () => new THREE.Sprite(smokeMat.clone()));
  g.add(...puffs);
  const update = (t: number) =>
    puffs.forEach((p, i) => {
      const k = (t * 0.07 + i / puffs.length) % 1;
      p.position.set(-1.3 + k * k * 1.6 + Math.sin(k * 7 + i) * 0.12, top + 2.6 + k * 3.4, -0.6);
      p.scale.setScalar(0.4 + k * 1.7);
      p.material.opacity = 0.34 * Math.sin(Math.PI * Math.min(1, k * 1.05));
    });
  return { group: g, update };
}

export function makeSnowman() {
  const g = new THREE.Group();
  const snow = std('#f3f7ff', 0.95), coal = std('#17191f', 0.6), wool = std('#a92530', 1);
  g.add(mesh(new THREE.SphereGeometry(0.62, 32, 24), snow, 0, 0.5, 0));
  g.add(mesh(new THREE.SphereGeometry(0.45, 32, 24), snow, 0, 1.3, 0));
  g.add(mesh(new THREE.SphereGeometry(0.33, 32, 24), snow, 0, 1.93, 0));
  g.add(mesh(new THREE.ConeGeometry(0.055, 0.34, 10).rotateX(Math.PI / 2), std('#e0752d', 0.8), 0, 1.93, 0.46));
  for (const x of [-0.12, 0.12]) g.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), coal, x, 2.03, 0.3));
  for (let i = -2; i <= 2; i++) g.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), coal, i * 0.055, 1.8 + Math.abs(i) * 0.018, 0.31));
  for (const y of [1.15, 1.32, 1.48]) g.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), coal, 0, y, 0.45 - Math.abs(y - 1.3) * 0.12));
  const scarf = mesh(new THREE.TorusGeometry(0.29, 0.085, 10, 28).rotateX(Math.PI / 2), wool, 0, 1.66, 0);
  const tail = mesh(new THREE.BoxGeometry(0.17, 0.55, 0.06), wool, 0.2, 1.4, 0.37);
  tail.rotation.set(-0.16, 0.2, 0.12);
  g.add(scarf, tail);
  const hat = new THREE.Group();
  const felt = snowy(std('#23262f', 0.9), 0.6);
  hat.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 28), felt), mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.38, 28), felt, 0, 0.2, 0), mesh(new THREE.CylinderGeometry(0.255, 0.26, 0.08, 28), wool, 0, 0.06, 0));
  hat.position.set(-0.05, 2.2, -0.03);
  hat.rotation.z = 0.16;
  g.add(hat);
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.85, 6), std('#4a3022', 1), s * 0.72, 1.55, 0);
    arm.rotation.z = -s * 1.05;
    const twig = mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.24, 5), std('#4a3022', 1), s * 1.0, 1.77, 0);
    twig.rotation.z = -s * 0.3;
    g.add(arm, twig);
  }
  return g;
}

/** Falling snow, moved entirely on the graphics card. */
export function makeSnowfall(count: number, pixelRatio: number) {
  const r = rng(3);
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(r() - 0.5) * 34, r() * 16, r() * 34 - 20], i * 3);
    seed[i] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { t: { value: 0 }, wind: { value: 0 }, px: { value: pixelRatio } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float seed; uniform float t, wind, px; varying float vA;
      void main(){
        vec3 p = position; float s = .55 + seed * .9;
        p.y = mod(p.y - t * s, 16.) - .3;
        p.x += sin(t * .6 * s + seed * 40.) * .45 + wind * (16. - p.y) * .12;
        p.x = mod(p.x + 17., 34.) - 17.;
        p.z += cos(t * .5 * s + seed * 70.) * .35;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        float d = -mv.z;
        gl_PointSize = min(px * (24. + seed * 46.) / max(d, .5), 26. * px);
        vA = smoothstep(.6, 2.6, d) * mix(.95, .5, smoothstep(5., 26., d));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.95,.97,1.), smoothstep(.5, .12, d) * vA); }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, uniforms };
}
