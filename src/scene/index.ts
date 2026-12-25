import gsap from 'gsap';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeBox, makeHeroGift } from './gift';
import { snowLevel } from './materials';
import { makeTree, type Person } from './tree';
import { groundY, makeCabin, makeForest, makeGround, makeSky, makeSnowfall, makeSnowman } from './world';

export type View = 'tree' | 'gift';

export function createScene(canvas: HTMLCanvasElement) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let ratio = Math.min(devicePixelRatio, small ? 1.75 : 2);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#4a4672', 16, 80);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  pmrem.dispose();

  // Last light of the evening from the left, blue sky filling the shadows.
  scene.add(new THREE.HemisphereLight('#7f9fe6', '#46558e', 1.25));
  const sun = new THREE.DirectionalLight('#ffc6a0', 1.5);
  sun.position.set(-9, 9, 10);
  sun.target.position.set(0, 2, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -7, near: 1, far: 34 });
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);

  scene.add(makeSky(), makeGround(), makeForest(small ? 130 : 210));
  const cabin = makeCabin();
  cabin.group.position.set(-7.6, groundY(-7.6, -10) - 0.12, -10);
  cabin.group.rotation.y = 0.42;
  const snowman = makeSnowman();
  snowman.position.set(3.5, groundY(3.5, 1.3) - 0.06, 1.3);
  snowman.rotation.y = -0.45;
  const tree = makeTree(small ? 'low' : 'high');
  tree.group.position.y = -0.1;
  scene.add(cabin.group, snowman, tree.group);

  const treeLight = new THREE.PointLight('#ffb066', 11, 8, 1.6);
  treeLight.position.set(0, 1, 2.9);
  scene.add(treeLight);

  const pile: [number, number, number, number, number, string, string, string, 'stripe' | 'star'][] = [
    [-1.75, 1.75, 0.95, 0.7, 0.4, '#12605c', '#e9dcc0', '#e9dcc0', 'star'],
    [-0.75, 2.35, 0.6, 0.55, -0.3, '#f0e2c8', '#a51d2b', '#a51d2b', 'stripe'],
    [1.55, 1.9, 0.8, 0.95, -0.5, '#2a4486', '#dfe8fa', '#f0e2c8', 'star'],
    [0.75, 2.5, 0.7, 0.42, 0.25, '#a51d2b', '#f0e2c8', '#12605c', 'stripe'],
    [2.35, 0.9, 0.55, 0.5, 0.7, '#c0702f', '#fbeed6', '#fbeed6', 'stripe'],
  ];
  for (const [x, z, w, h, turn, bg, ink, ribbon, kind] of pile) {
    const b = makeBox(w, h, w * 0.92, bg, ink, ribbon, kind).group;
    b.position.set(x, groundY(x, z) - 0.05, z);
    b.rotation.y = turn;
    scene.add(b);
  }

  const gift = makeHeroGift(scene, still);
  const GZ = 5.2;
  gift.root.position.set(0, groundY(0, GZ) - 0.05, GZ);

  const snow = makeSnowfall(small ? 2600 : 5200, ratio);
  scene.add(snow.points);

  // ---- Camera ----
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
  const pose = { y: 3, z: 13, ty: 3.2, tz: 0, ox: 0, oy: 0 };
  let view: View = 'tree';
  let W = 1, H = 1;
  let free = { x: 0, y: 0, w: 1, h: 1 }; // the part of the screen the panel leaves open
  /** Camera spot that centres the subject in the open part of the screen and fits it there. */
  function goal(): typeof pose {
    const gifting = view === 'gift';
    const tall = gifting ? (W < 600 ? 3.3 : 4.1) : W < 600 ? 6.5 : 8.7;
    const wide = gifting ? 3 : 5.2;
    const mid = gifting ? 1.36 : 7.75 - tall / 2;
    const perHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max((tall * H) / free.h, (wide * H) / free.w) / perHeight;
    const tz = gifting ? GZ : 0;
    return { y: gifting ? 2.7 : 2.9, z: tz + dist, ty: mid, tz, ox: W / 2 - (free.x + free.w / 2), oy: H / 2 - (free.y + free.h / 2) };
  }
  function measure() {
    const card = document.getElementById('card')!.getBoundingClientRect();
    const title = document.querySelector('h1')!.getBoundingClientRect();
    if (card.width < W * 0.6) free = { x: card.right + 10, y: 20, w: Math.max(120, W - card.right - 20), h: H - 40 };
    else free = { x: 0, y: title.bottom + 6, w: W, h: Math.max(150, card.top - title.bottom - 6) };
  }
  function frameSubject(seconds: number) {
    measure();
    if (seconds && !still) gsap.to(pose, { ...goal(), duration: seconds, ease: 'power3.inOut', overwrite: true });
    else {
      gsap.killTweensOf(pose);
      Object.assign(pose, goal());
    }
  }
  function resize() {
    W = innerWidth;
    H = innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    snow.uniforms.px.value = ratio;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    frameSubject(0);
  }
  addEventListener('resize', resize);
  resize();
  // The panel grows and shrinks with its message; keep the subject clear of it.
  let cardTop = 0;
  new ResizeObserver(() => {
    const top = Math.round(document.getElementById('card')!.getBoundingClientRect().top);
    if (Math.abs(top - cardTop) > 6) frameSubject(cardTop ? 0.9 : 0);
    cardTop = top;
  }).observe(document.getElementById('card')!);

  // ---- Drag to turn the tree ----
  const spin = { angle: 0, speed: 0 };
  let dragX: number | null = null, idleAt = 0;
  const aim = { x: 0, y: 0, cx: 0, cy: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    dragX = e.clientX;
    gsap.killTweensOf(spin);
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    aim.x = (e.clientX / W) * 2 - 1;
    aim.y = (e.clientY / H) * 2 - 1;
    if (dragX === null || view !== 'tree') return;
    spin.speed = (e.clientX - dragX) * 0.008;
    spin.angle += spin.speed;
    dragX = e.clientX;
  });
  for (const ev of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(ev, () => {
      dragX = null;
      idleAt = performance.now() + 2500;
    });

  if (still) snowLevel.value = 1;
  else gsap.fromTo(snowLevel, { value: 0.15 }, { value: 1, duration: 6, ease: 'power1.out' });

  // ---- Frame loop ----
  let last = performance.now(), time = 0, slow = 0, frames = 0, frame = 0;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    const dt = Math.min(raw, 0.05);
    last = now;
    if (!still) time += dt;

    // Phones that struggle get a softer picture instead of a slow one.
    if (raw < 0.5 && ++frames > 30) {
      slow = raw > 0.03 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 40 && ratio > 0.8) {
        ratio = Math.max(0.8, ratio - 0.3);
        slow = 0;
        renderer.setPixelRatio(ratio);
        renderer.setSize(W, H, false);
        snow.uniforms.px.value = ratio;
      }
    }

    if (dragX === null) {
      spin.speed *= Math.exp(-dt * 3);
      spin.angle += spin.speed;
      if (!still && now > idleAt) spin.angle += dt * 0.09;
    }
    tree.group.rotation.y = spin.angle;
    tree.update(time, H * ratio);
    cabin.update(time);
    gift.update(time);
    snow.uniforms.t.value = time;

    const k = 1 - Math.exp(-dt * 2.5);
    aim.cx += ((still ? 0 : aim.x) - aim.cx) * k;
    aim.cy += ((still ? 0 : aim.y) - aim.cy) * k;
    snow.uniforms.wind.value = aim.cx * 0.5;
    camera.position.set(aim.cx * 0.55, pose.y - aim.cy * 0.25, pose.z);
    camera.lookAt(0, pose.ty, pose.tz);
    camera.setViewOffset(W, H, pose.ox, pose.oy, W, H);
    // Shadows barely move, so redraw them now and then, except while the gift is in motion.
    if (gift.busy() || frame++ % 6 === 0) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  });

  return {
    setPeople: (people: Person[]) => tree.setPeople(people),
    /** Turns the tree until this person's bauble faces the front, then hangs it. */
    showBauble(id: string, arriving: boolean) {
      const b = tree.bauble(id);
      if (!b) return;
      const turn = Math.PI * 2;
      const target = -b.angle + Math.round((spin.angle + b.angle) / turn) * turn;
      idleAt = performance.now() + 6000;
      spin.speed = 0;
      gsap.to(spin, { angle: target, duration: still ? 0 : 1.4, ease: 'power2.inOut' });
      if (arriving && !still) {
        const { x, y, z } = b.node.position;
        const size = b.node.scale.x;
        const out = new THREE.Vector3(x, 0, z).normalize();
        gsap.from(b.node.position, { x: x + out.x * 2.6, z: z + out.z * 2.6, y: y + 0.8, duration: 1.7, delay: 0.5, ease: 'power3.inOut' });
        gsap.fromTo(b.node.scale, { x: 0, y: 0, z: 0 }, { x: size, y: size, z: size, duration: 0.9, delay: 0.3, ease: 'back.out(1.8)' });
      }
    },
    setView(next: View) {
      if (view === next) return;
      view = next;
      if (next === 'gift') gift.land();
      else gift.hide();
      frameSubject(1.8);
    },
    openGift: (name: string) => gift.open(name),
    closeGift: () => gift.close(),
  };
}
export type SantaScene = ReturnType<typeof createScene>;
