import * as THREE from "three";

export function canvasTexture(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, scale = 3) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * scale));
  c.height = Math.max(1, Math.ceil(h * scale));
  const x = c.getContext("2d")!;
  x.scale(scale, scale);
  draw(x);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export async function imageTexture(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 12;
  t.needsUpdate = true;
  return t;
}

const noise = new Map<string, THREE.Texture>();

/** Slight surface variation, made once: `grain` for paper, `brushed` for steel. */
export function noiseTexture(kind: "grain" | "brushed") {
  const made = noise.get(kind);
  if (made) return made;
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d")!;
  const d = x.createImageData(n, n);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < n; j++) {
    const row = random();
    for (let i = 0; i < n; i++) {
      const v = kind === "brushed" ? 150 + row * 70 + random() * 25 : 185 + random() * 70;
      d.data.set([v, v, v, 255], (j * n + i) * 4);
    }
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.6, 0.6);
  t.anisotropy = 8;
  t.userData.shared = true;
  noise.set(kind, t);
  return t;
}

/** Frees an object that was taken out of the scene. Textures marked userData.shared stay. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const material of [m.material ?? []].flat()) {
      const { map } = material as THREE.MeshStandardMaterial;
      if (map && !map.userData.shared) map.dispose();
      material.dispose();
    }
  });
}
