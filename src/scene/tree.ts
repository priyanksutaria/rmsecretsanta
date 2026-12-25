import * as THREE from 'three';
import { dotTexture, mesh, rng, snowy, std } from './materials';

const HEIGHT = 6.1, BASE = 0.95, RADIUS = 2.45, TIERS = 8;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Radius of the tree at height fraction t, with shelves where the snow sits. */
const radiusAt = (t: number) => {
  const shelf = 1 - ((t * TIERS) % 1);
  return RADIUS * Math.pow(1 - t, 0.88) * (0.78 + 0.27 * shelf) + 0.1;
};

function frond() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const tri = (a: number[], b: number[], c: number[], shade: number) => {
    for (const v of [a, b, c]) {
      pos.push(...v);
      const n = new THREE.Vector3(v[0] * 1.1, 0.75, 0.5 * v[2]).normalize();
      nor.push(n.x, n.y, n.z);
      const s = shade * (0.55 + 0.6 * v[2]);
      col.push(s, s, s);
    }
  };
  const spine = (k: number) => [0, 0.1 * Math.sin(k * 3) - k * k * 0.16, k];
  for (let i = 0; i < 11; i++) {
    const k = 0.08 + i * 0.085, base = spine(k), next = spine(k + 0.075);
    const len = 0.36 * (1 - k * 0.72);
    for (const s of [-1, 1]) {
      const tip = [s * len, base[1] - 0.07 + (i % 2) * 0.05, k + len * 0.75];
      tri(base, tip, next, 0.85 + (i % 3) * 0.12);
      tri(base, [s * len * 0.6, base[1] + 0.1, k + len * 0.85], next, 1.05);
    }
  }
  tri([-0.05, spine(0.9)[1], 0.88], [0, spine(1.1)[1], 1.12], [0.05, spine(0.9)[1], 0.88], 1.1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const PAINT = [
  ['#a51d2b', '#fff4e2'],
  ['#f2e6cf', '#8c1723'],
  ['#12605c', '#fff4e2'],
  ['#c0702f', '#fff4e2'],
  ['#2a4486', '#fff4e2'],
] as const;

function nameTexture(name: string, [bg, ink]: readonly [string, string]) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = ink;
  g.globalAlpha = 0.85;
  for (const y of [148, 358]) g.fillRect(0, y, W, 6);
  g.globalAlpha = 1;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const words = name.split(' ');
  const cut = Math.ceil(words.length / 2);
  const lines = name.length > 9 && words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [name];
  let size = lines.length > 1 ? 92 : 136;
  const fits = () => {
    g.font = `700 ${size}px Kalam, "Nirmala UI", "Noto Sans Devanagari", "Noto Sans Gujarati", sans-serif`;
    return lines.every((l) => g.measureText(l).width < 305);
  };
  while (!fits() && size > 34) size -= 4;
  // Written on the front, and again on the back so it reads from either side.
  for (const x of [W * 0.25, W * 0.75]) lines.forEach((l, i) => g.fillText(l, x, 262 + (i - (lines.length - 1) / 2) * size * 0.98));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export interface Person {
  id: string;
  name: string;
}

export function makeTree(quality: 'high' | 'low') {
  const group = new THREE.Group();
  const r = rng(11);
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';

  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.6, 14), snowy(std('#4b2f20', 1), 0.8), 0, 0.55, 0));
  group.add(mesh(new THREE.ConeGeometry(1.5, HEIGHT - 0.5, 20), std('#0c2620', 1), 0, BASE + (HEIGHT - 0.5) / 2, 0));

  const n = quality === 'high' ? 2100 : 1300;
  const needles = new THREE.InstancedMesh(frond(), snowy(std('#2c6e52', 0.9, { side: THREE.DoubleSide, vertexColors: true }), 0.76), n);
  const tint = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const t = 1 - Math.sqrt(1 - (i + 0.5) / n);
    const R = radiusAt(t);
    const a = i * GOLDEN + (r() - 0.5) * 1.1;
    const inner = R * (0.2 + r() * 0.35);
    o.position.set(Math.sin(a) * inner, BASE + t * HEIGHT + (r() - 0.5) * 0.12, Math.cos(a) * inner);
    o.rotation.set(0.5 - t * 0.3 + (r() - 0.5) * 0.5, a + (r() - 0.5) * 0.7, (r() - 0.5) * 0.9);
    const len = (R - inner) * (0.92 + r() * 0.2) + 0.12;
    o.scale.set(len * 0.55 + 0.42, 0.95, len);
    o.updateMatrix();
    needles.setMatrixAt(i, o.matrix);
    needles.setColorAt(i, tint.setHSL(0, 0, 0.72 + r() * 0.28));
  }
  needles.castShadow = needles.receiveShadow = true;
  group.add(needles);

  // Fairy lights wound round the tree, each with a small halo.
  const bulbs = 150;
  const palette = ['#ffd08a', '#ffd08a', '#ff8f6b', '#ffe9c4', '#9fd0ff'].map((c) => new THREE.Color(c));
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 8, 6), new THREE.MeshBasicMaterial(), bulbs);
  const hp = new Float32Array(bulbs * 3), hc = new Float32Array(bulbs * 3), hs = new Float32Array(bulbs);
  for (let i = 0; i < bulbs; i++) {
    const t = 0.02 + 0.93 * (1 - Math.sqrt(1 - i / bulbs));
    const a = t * Math.PI * 2 * 7.5, R = radiusAt(t) * 0.99 + 0.05;
    const c = palette[i % palette.length];
    o.position.set(Math.sin(a) * R, BASE + t * HEIGHT - 0.1, Math.cos(a) * R);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1);
    o.updateMatrix();
    bulbMesh.setMatrixAt(i, o.matrix);
    bulbMesh.setColorAt(i, c);
    o.position.toArray(hp, i * 3);
    c.toArray(hc, i * 3);
    hs[i] = r() * 6.28;
  }
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  haloGeo.setAttribute('tone', new THREE.BufferAttribute(hc, 3));
  haloGeo.setAttribute('phase', new THREE.BufferAttribute(hs, 1));
  const haloU = { t: { value: 0 }, map: { value: dotTexture() }, scale: { value: 400 } };
  const halos = new THREE.Points(
    haloGeo,
    new THREE.ShaderMaterial({
      uniforms: haloU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 tone; attribute float phase; uniform float t, scale; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); mv.z += .12;
          vC = tone * (.62 + .34 * sin(t * 1.7 + phase)); gl_PointSize = scale * .5 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(map, gl_PointCoord).a, 1.); }`,
    }),
  );
  group.add(bulbMesh, halos);

  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, R = i % 2 ? 0.17 : 0.42;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R);
  }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelThickness: 0.09, bevelSize: 0.05, bevelSegments: 1 }).translate(0, 0, -0.025);
  const topper = mesh(starGeo, snowy(std('#e9b64f', 0.32, { metalness: 0.55, emissive: '#7a4a10', emissiveIntensity: 0.7 }), 0.86), 0, BASE + HEIGHT + 0.42, 0);
  group.add(topper);

  // One bauble per person.
  const ball = new THREE.SphereGeometry(1, 40, 28);
  const capGeo = new THREE.CylinderGeometry(0.22, 0.24, 0.2, 14).translate(0, 1.04, 0);
  const ringGeo = new THREE.TorusGeometry(0.11, 0.028, 6, 16).translate(0, 1.24, 0);
  const brass = std('#c89a4b', 0.35, { metalness: 0.8 });
  const baubles = new Map<string, { node: THREE.Group; name: string; slot: number; angle: number }>();

  function place(node: THREE.Group, slot: number) {
    // Spreads evenly for any number of people; first slots land at eye level.
    const u = (0.42 + slot * 0.7548776662) % 1;
    const t = 0.09 + 0.86 * (1 - Math.sqrt(1 - u * 0.94));
    const angle = ((0.04 + slot * 0.569840291) % 1) * Math.PI * 2;
    const R = radiusAt(t) + 0.2;
    node.position.set(Math.sin(angle) * R, BASE + t * HEIGHT - 0.18, Math.cos(angle) * R);
    node.rotation.set(0, angle, 0);
    return angle;
  }
  const drop = (b: { node: THREE.Group }) => {
    group.remove(b.node);
    const m = (b.node.children[0] as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
    m.map?.dispose();
    m.dispose();
  };

  return {
    group,
    topper,
    /** Matches the baubles to the list. Returns the ids that are new. */
    setPeople(people: Person[]) {
      const fresh: string[] = [];
      const keep = new Set(people.map((p) => p.id));
      for (const [id, b] of baubles)
        if (!keep.has(id)) {
          drop(b);
          baubles.delete(id);
        }
      const used = new Set([...baubles.values()].map((b) => b.slot));
      const size = people.length > 70 ? 0.24 : people.length > 35 ? 0.29 : 0.34;
      let next = 0;
      for (const p of people) {
        let b = baubles.get(p.id);
        if (b && b.name !== p.name) {
          drop(b);
          baubles.delete(p.id);
        }
        const oldSlot = b?.slot;
        if (!b || b.name !== p.name) {
          while (used.has(next)) next++;
          const slot = oldSlot ?? next;
          used.add(slot);
          const mat = snowy(new THREE.MeshPhysicalMaterial({ map: nameTexture(p.name, PAINT[slot % PAINT.length]), roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 }), 0.93);
          const node = new THREE.Group();
          node.add(mesh(ball, mat), mesh(capGeo, brass), mesh(ringGeo, brass));
          b = { node, name: p.name, slot, angle: place(node, slot) };
          baubles.set(p.id, b);
          group.add(node);
          if (oldSlot === undefined) fresh.push(p.id);
        }
        b.node.scale.setScalar(size);
      }
      return fresh;
    },
    bauble: (id: string) => baubles.get(id),
    update(t: number, pointScale: number) {
      haloU.t.value = t;
      haloU.scale.value = pointScale;
      topper.rotation.y = Math.sin(t * 0.5) * 0.4;
      for (const b of baubles.values()) b.node.rotation.z = Math.sin(t * 1.1 + b.slot) * 0.035;
    },
  };
}
