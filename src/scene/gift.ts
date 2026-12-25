import gsap from 'gsap';
import * as THREE from 'three';
import { mesh, snowy, std } from './materials';

/** Wrapping paper: stripes or little stars, drawn once per colour. */
function paper(bg: string, ink: string, kind: 'stripe' | 'star') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = ink;
  if (kind === 'stripe') for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 8, 0, 12, 256);
  else
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        g.save();
        g.translate(x * 64 + (y % 2 ? 48 : 16), y * 64 + 32);
        for (let k = 0; k < 6; k++) {
          g.rotate(Math.PI / 3);
          g.fillRect(-1.6, 0, 3.2, 14);
          g.fillRect(-5, 7, 10, 2.6);
        }
        g.restore();
      }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function bow(mat: THREE.Material, s: number) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const loop = mesh(new THREE.TorusGeometry(0.2 * s, 0.055 * s, 8, 22), mat);
    loop.scale.set(1, 0.62, 1.9);
    const arm = new THREE.Group();
    loop.position.x = 0.2 * s;
    arm.add(loop);
    arm.rotation.set(0, (i / 6) * Math.PI * 2, i % 2 ? 0.75 : 0.35, 'YXZ');
    g.add(arm);
  }
  g.add(mesh(new THREE.SphereGeometry(0.09 * s, 14, 10), mat, 0, 0.06 * s, 0));
  return g;
}

export function makeBox(w: number, h: number, d: number, bg: string, ink: string, ribbon: string, kind: 'stripe' | 'star', detail = 1) {
  const g = new THREE.Group(), lid = new THREE.Group();
  const wrap = snowy(std('#ffffff', 0.62, { map: paper(bg, ink, kind) }), 0.8);
  const silk = snowy(std(ribbon, 0.42), 1.05);
  const T = 0.035, lh = h * 0.2;
  // A real open box: four walls and a floor, so it is hollow when the lid is off.
  g.add(mesh(new THREE.BoxGeometry(w, h, T), wrap, 0, h / 2, d / 2 - T / 2), mesh(new THREE.BoxGeometry(w, h, T), wrap, 0, h / 2, -d / 2 + T / 2));
  g.add(mesh(new THREE.BoxGeometry(T, h, d), wrap, w / 2 - T / 2, h / 2, 0), mesh(new THREE.BoxGeometry(T, h, d), wrap, -w / 2 + T / 2, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w, T, d), std('#3a1016', 1), 0, T, 0));
  const rw = Math.min(w, d) * 0.15;
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(rw, h, 0.02), silk, 0, h / 2, (s * d) / 2), mesh(new THREE.BoxGeometry(0.02, h, rw), silk, (s * w) / 2, h / 2, 0));
  }
  const lidGeo = new THREE.BoxGeometry(w + 0.08, lh, d + 0.08);
  const uv = lidGeo.attributes.uv;
  // The lid's sides are short, so show a short strip of the paper instead of squashing it all in.
  for (let i = 0; i < uv.count; i++) if (i < 8 || i > 15) uv.setY(i, uv.getY(i) * 0.25);
  lid.add(mesh(lidGeo, wrap));
  lid.add(mesh(new THREE.BoxGeometry(rw, lh + 0.03, d + 0.11), silk), mesh(new THREE.BoxGeometry(w + 0.11, lh + 0.03, rw), silk));
  const b = bow(silk, detail * Math.min(w, d) * 0.95);
  b.position.y = lh / 2 + 0.05;
  lid.add(b);
  lid.position.y = h;
  g.add(lid);
  return { group: g, lid };
}

function tagTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const write = (name: string) => {
    const g = c.getContext('2d')!;
    g.fillStyle = '#f7ecd6';
    g.fillRect(0, 0, 1024, 640);
    g.strokeStyle = '#a51d2b';
    g.lineWidth = 7;
    g.strokeRect(34, 34, 956, 572);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#7a2a2a';
    g.font = '500 58px "Alegreya Sans", sans-serif';
    g.fillText('A gift for', 512, 176);
    g.fillStyle = '#8c1723';
    let size = 210;
    do {
      size -= 6;
      g.font = `700 ${size}px Kalam, "Nirmala UI", "Noto Sans Devanagari", "Noto Sans Gujarati", sans-serif`;
    } while (g.measureText(name).width > 850 && size > 50);
    g.fillText(name, 512, 380);
    t.needsUpdate = true;
  };
  return { t, write };
}

export function makeHeroGift(scene: THREE.Scene, still: boolean) {
  const { group, lid } = makeBox(1.5, 1.25, 1.5, '#a31c2a', '#f3e3c6', '#f3e3c6', 'star');
  const root = new THREE.Group();
  root.add(group);
  root.visible = false;
  scene.add(root);

  const { t, write } = tagTexture();
  const tag = new THREE.Group();
  const card = std('#f7ecd6', 0.85);
  const face = std('#ffffff', 0.85, { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.38 });
  const slab = mesh(new THREE.BoxGeometry(1.9, 1.19, 0.05), [card, card, card, card, face, card] as unknown as THREE.Material);
  slab.receiveShadow = false;
  tag.add(slab);
  tag.visible = false;
  root.add(tag);

  // Snow that bursts out when the lid comes off.
  const N = 260;
  const flakes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.026, 0), std('#ffffff', 0.7, { emissive: '#8fa6cc', emissiveIntensity: 0.4 }), N);
  flakes.frustumCulled = false;
  flakes.visible = false;
  root.add(flakes);
  const speed = Array.from({ length: N }, () => {
    const a = Math.random() * Math.PI * 2, k = Math.random();
    return new THREE.Vector3(Math.cos(a) * (0.4 + k * 1.6), 3.4 + Math.random() * 3.6, Math.sin(a) * (0.4 + k * 1.6));
  });
  const o = new THREE.Object3D();
  const burst = { t: 0 };
  const drawBurst = () => {
    speed.forEach((v, i) => {
      const s = Math.max(0, burst.t - (i % 23) * 0.02); // staggered, so it sprays
      o.position.set(v.x * s, 1.1 + v.y * s - 3.6 * s * s, v.z * s);
      o.scale.setScalar(Math.max(0, Math.min(1, s * 8)) * (o.position.y < 0 ? 0 : 1));
      o.updateMatrix();
      flakes.setMatrixAt(i, o.matrix);
    });
    flakes.instanceMatrix.needsUpdate = true;
  };

  let tl: gsap.core.Timeline | null = null;
  let isOpen = false;
  const close = () => {
    tl?.kill();
    isOpen = false;
    lid.position.set(0, 1.25, 0);
    lid.rotation.set(0, 0, 0);
    tag.visible = flakes.visible = false;
    group.rotation.set(0, 0, 0);
    group.scale.setScalar(1);
  };

  return {
    root,
    close,
    land() {
      close();
      root.visible = true;
      if (still) return;
      tl = gsap.timeline();
      tl.fromTo(group.position, { y: 9 }, { y: 0, duration: 0.95, ease: 'power2.in' })
        .fromTo(group.rotation, { z: 0.35, y: -1.4 }, { z: 0, y: 0, duration: 0.95, ease: 'power1.in' }, 0)
        .to(group.scale, { y: 0.8, x: 1.09, z: 1.09, duration: 0.09, ease: 'power2.out' })
        .to(group.scale, { y: 1, x: 1, z: 1, duration: 0.55, ease: 'elastic.out(1, .45)' });
    },
    hide() {
      close();
      root.visible = false;
    },
    open(name: string) {
      tl?.progress(1);
      close();
      write(name);
      isOpen = true;
      tag.visible = true;
      tag.rotation.set(-0.06, 0, 0);
      tag.scale.setScalar(1);
      tag.position.set(0, 2.05, 0.1);
      if (still) {
        lid.position.set(1.75, 0.12, 0.1);
        lid.rotation.set(0, 0.5, 0.08);
        return Promise.resolve();
      }
      flakes.visible = true;
      burst.t = 0;
      tl = gsap.timeline();
      tl.to(group.rotation, { z: 0.045, duration: 0.07, yoyo: true, repeat: 9, ease: 'sine.inOut' })
        .set(group.rotation, { z: 0 })
        .to(group.scale, { y: 0.88, duration: 0.14, ease: 'power2.out' })
        .to(group.scale, { y: 1, duration: 0.5, ease: 'elastic.out(1.1, .4)' })
        .addLabel('pop', '-=0.48')
        .to(lid.position, { x: 1.75, z: 0.1, duration: 1.05, ease: 'power1.out' }, 'pop')
        .to(lid.position, { y: 3.5, duration: 0.45, ease: 'power2.out' }, 'pop')
        .to(lid.position, { y: 0.12, duration: 0.6, ease: 'power2.in' }, 'pop+=0.45')
        .to(lid.rotation, { z: -Math.PI * 2 + 0.08, y: 0.5, duration: 1.05, ease: 'none' }, 'pop')
        .to(burst, { t: 2.3, duration: 2.3, ease: 'none', onUpdate: drawBurst }, 'pop')
        .set(flakes, { visible: false })
        .from(tag.position, { y: 0.55, duration: 1.1, ease: 'back.out(1.5)' }, 'pop+=0.1')
        .from(tag.scale, { x: 0.05, y: 0.05, z: 0.05, duration: 0.8, ease: 'power3.out' }, 'pop+=0.1')
        .from(tag.rotation, { y: -Math.PI * 2, duration: 1.3, ease: 'power3.out' }, 'pop+=0.1');
      const shown = tl;
      return new Promise<void>((done) => shown.call(() => done(), [], 'pop+=1'));
    },
    busy: () => !!tl?.isActive(),
    update(time: number) {
      if (isOpen && !still) tag.position.z = 0.1 + Math.sin(time * 1.3) * 0.04;
    },
  };
}
