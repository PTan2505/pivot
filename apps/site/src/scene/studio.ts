import * as THREE from "three";
import type { Shot } from "./camera";
import { isPortrait, rad } from "./math";
import type { Mode } from "@/lib/mode";

const UP = new THREE.Vector3(0, 1, 0);

/** The softboxes the objects reflect, one room for each mode. */
function room(mode: Mode) {
  const light = mode === "light";
  const s = new THREE.Scene();
  const grey = (v: number, side: THREE.Side) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(v), side });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), grey(light ? 0.62 : 0.05, THREE.BackSide)));
  const lamp = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), grey(power, THREE.DoubleSide));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  lamp(-14, 8, 16, 16, 11, light ? 5 : 7); // softbox, high left
  lamp(15, 12, 5, 2.4, 20, light ? 4 : 9); // strip, behind right: the edge highlight
  lamp(6, -18, 6, 16, 5, light ? 1.4 : 0.7); // weak fill from the viewer's side
  return s;
}

export type Studio = ReturnType<typeof createStudio>;

/** The renderer, the lights and the camera. The canvas is clear: the page's own gradient shows through. */
export function createStudio(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 1, 0.5, 1100);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rooms = { dark: pmrem.fromScene(room("dark"), 0.015), light: pmrem.fromScene(room("light"), 0.015) };
  pmrem.dispose();

  // the key: one soft lamp, high left; it carries the shadows
  const key = new THREE.SpotLight(0xffffff, 2.2, 0, 0.74, 0.6, 0);
  key.castShadow = true;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 95;
  key.shadow.mapSize.setScalar(isPortrait() ? 1280 : 2560);
  key.shadow.radius = 15;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  // the accent's own light, low right
  const wash = new THREE.PointLight("#63d0b5", 0, 34, 1.4);
  wash.position.set(9, -5.5, 1.6);
  scene.add(key, key.target, wash);

  let mode: Mode = "dark";
  const centre = new THREE.Vector3();
  const point = new THREE.Vector3();
  const surround = (m: Mode) => {
    scene.environment = rooms[m].texture;
    scene.environmentIntensity = m === "light" ? 0.75 : 0.62;
  };

  return {
    renderer,
    scene,
    camera,
    key,
    wash,
    size() {
      renderer.setPixelRatio(Math.min(devicePixelRatio, isPortrait() ? 1.5 : 2));
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
    },
    setMode(m: Mode) {
      mode = m;
      surround(m);
      key.intensity = m === "light" ? 2.9 : 3.3;
      renderer.toneMappingExposure = m === "light" ? 1 : 1.05;
    },
    /** Paper and steel are always seen in the bright studio. */
    setLook(slate: boolean) {
      surround(slate ? mode : "light");
    },
    aim(c: Shot) {
      const e = rad(c.el);
      const a = rad(c.az);
      centre.set(c.x, c.y, c.z);
      camera.fov = c.fov;
      camera.position
        .set(0, -c.d * Math.sin(e), c.d * Math.cos(e))
        .applyAxisAngle(UP, a)
        .add(centre);
      camera.up.set(0, Math.cos(e), Math.sin(e)).applyAxisAngle(UP, a);
      camera.lookAt(centre);
      camera.setViewOffset(innerWidth, innerHeight, -c.sx * innerWidth, -c.sy * innerHeight, innerWidth, innerHeight);
      camera.updateMatrixWorld();
    },
    /** A world point in CSS pixels. */
    project(x: number, y: number, z: number): [number, number] {
      point.set(x, y, z).project(camera);
      return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
    },
    dispose() {
      rooms.dark.dispose();
      rooms.light.dispose();
      key.dispose();
      renderer.dispose();
    },
  };
}
