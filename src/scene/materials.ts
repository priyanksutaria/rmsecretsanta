import * as THREE from 'three';

// One shared dial: how much snow has settled on everything (0 to 1).
export const snowLevel = { value: 0 };

/** Lets snow settle on any upward-facing part of a standard material. */
export function snowy<T extends THREE.Material>(mat: T, threshold = 0.5): T {
  const uThreshold = { value: threshold };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uSnowLevel = snowLevel;
    s.uniforms.uThreshold = uThreshold;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vUp; varying vec3 vSpot;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vUp = objectNormal;
        #ifdef USE_INSTANCING
          vUp = mat3(instanceMatrix) * vUp;
        #endif
        vUp = mat3(modelMatrix) * vUp;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSpot = transformed;
        #ifdef USE_INSTANCING
          vSpot = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vUp; varying vec3 vSpot;
        uniform float uSnowLevel; uniform float uThreshold;
        float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float vnoise(vec3 p){
          vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float up = normalize(vUp).y - (1. - uSnowLevel) * 1.6;
        float sn = .5;
        if (abs(up - uThreshold) < .45) sn = vnoise(vSpot * 3.1) * .65 + vnoise(vSpot * 9.) * .35;
        float settled = smoothstep(uThreshold, uThreshold + .08, up + (sn - .5) * .7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .96, 1.), settled);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .92, settled);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - settled;');
  };
  return mat;
}

/** Shiny things reflect their surroundings; matte things use a much cheaper material, which phones need. */
export const std = (color: string, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) =>
  roughness < 0.5
    ? new THREE.MeshStandardMaterial({ color, roughness, ...extra })
    : new THREE.MeshLambertMaterial({ color, ...(extra as THREE.MeshLambertMaterialParameters) });

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft round dot, used for flakes, light halos and smoke. */
export function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
