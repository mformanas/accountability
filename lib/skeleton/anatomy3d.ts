// Draws the anatomical figure with three.js: the scanned muscle model from public/anatomy/figure.bin,
// bent to the exercise rig's joints every frame, with the props, steps and floor around it.
// Loaded only when a figure is first shown; ExerciseFigure falls back to the flat drawing if this fails.

import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { MuscleId, MuscleWork } from "@/lib/muscles";
import { BONES, poser, splitFigure, type FigureHeader } from "./anatomy";
import {
  HELPER,
  boxes,
  heatHsl,
  jointsAt,
  propsAt,
  type Fit,
  type Motion,
  type Paint,
  type V3,
  type View,
} from "./rig";

/** Decoded figure, shared by every figure on the page. */
type Figure = {
  header: FigureHeader;
  position: Float32Array;
  normal: Float32Array;
  ao: Uint8Array;
  mat: Float32Array;
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  index: Uint32Array;
};

let figure: Promise<Figure> | null = null;

/** Fetches and unpacks figure.bin once. */
export function loadFigure(url: string): Promise<Figure> {
  return (figure ??= (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`figure ${res.status}`);
    const { header, vb, ib } = splitFigure(await res.arrayBuffer());
    await MeshoptDecoder.ready;
    const n = header.vertices;
    const raw = new Uint8Array(n * header.stride);
    MeshoptDecoder.decodeVertexBuffer(raw, n, header.stride, vb);
    const index = new Uint32Array(header.indices);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), header.indices, 4, ib);
    const dv = new DataView(raw.buffer);
    const position = new Float32Array(n * 3);
    const normal = new Float32Array(n * 3);
    const ao = new Uint8Array(n * 3);
    const mat = new Float32Array(n * 2);
    const skinIndex = new Uint8Array(n * 4);
    const skinWeight = new Uint8Array(n * 4);
    const { lo, hi } = header;
    for (let i = 0; i < n; i++) {
      const b = i * header.stride;
      for (let k = 0; k < 3; k++) {
        position[i * 3 + k] = lo[k] + (dv.getUint16(b + k * 2, true) / 65535) * (hi[k] - lo[k]);
        normal[i * 3 + k] = dv.getInt8(b + 8 + k) / 127;
      }
      // Baked shading, kept gentle so creases read without going muddy.
      const occ = Math.round(150 + (dv.getUint8(b + 6) / 255) * 105);
      ao[i * 3] = ao[i * 3 + 1] = ao[i * 3 + 2] = occ;
      mat[i * 2] = (dv.getUint8(b + 7) + 0.5) / PALETTE;
      mat[i * 2 + 1] = 0.5;
      for (let k = 0; k < 4; k++) {
        skinIndex[i * 4 + k] = dv.getUint8(b + 12 + k);
        skinWeight[i * 4 + k] = dv.getUint8(b + 16 + k);
      }
    }
    return { header, position, normal, ao, mat, skinIndex, skinWeight, index };
  })().catch((e) => {
    figure = null;
    throw e;
  }));
}

/** Palette slots: 0 other muscle, 1 tendon, 2 bone, 3 head, then two per app muscle (left, right) from 10. */
const PALETTE = 64;
const SLOT = { muscle: 0, tendon: 1, bone: 2, head: 3, first: 10 };

const IDLE: [number, number, number] = [0.78, 0.62, 0.6];
const TENDON: [number, number, number] = [0.9, 0.88, 0.86];
const BONE: [number, number, number] = [0.93, 0.89, 0.8];
const HEAD: [number, number, number] = [0.84, 0.8, 0.78];

export type PropColors = { db: string; band: string; frame: string; cable: string; floor: string; mat: string };

export type Figure3D = {
  /** Draws one moment. `heat` is how warm the worked muscles are, per side. */
  render(t: number, view: View, heat: [number, number]): void;
  resize(w: number, h: number, dpr: number): void;
  setColors(c: PropColors): void;
  dispose(): void;
  credit: string;
};

/** Forearm turn from the figure's palms-forward rest: small for curls, a half turn otherwise. */
export function twistFor(exerciseId: string): [number, number] {
  if (/curl/.test(exerciseId) && !/hammer|reverse|wrist|leg|hamstring/.test(exerciseId)) return [0.15, 0.15];
  return [1.4, 1.4];
}

export async function createFigure3D(
  canvas: HTMLCanvasElement,
  url: string,
  motion: Motion,
  fit: Fit,
  work: MuscleWork | null | undefined,
  twist: [number, number],
  colors: PropColors,
): Promise<Figure3D> {
  const fig = await loadFigure(url);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  scene.add(camera);

  // Soft sky and ground light, plus a key light that turns with the camera, like the flat drawing's.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f86, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(-0.45, 0.6, 0.66);
  camera.add(key);
  camera.add(key.target);
  key.target.position.set(0, 0, 0);

  // ---------- the figure ----------
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(fig.position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(fig.normal, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(fig.ao, 3, true));
  geo.setAttribute("uv", new THREE.BufferAttribute(fig.mat, 2));
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(fig.skinIndex, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(fig.skinWeight, 4, true));
  geo.setIndex(new THREE.BufferAttribute(fig.index, 1));

  const pal = new Uint8Array(PALETTE * 4);
  const palette = new THREE.DataTexture(pal, PALETTE, 1, THREE.RGBAFormat);
  palette.colorSpace = THREE.SRGBColorSpace;
  palette.magFilter = THREE.NearestFilter;
  palette.minFilter = THREE.NearestFilter;
  palette.generateMipmaps = false;
  const setSlot = (i: number, c: [number, number, number]) => {
    pal.set([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), 255], i * 4);
  };
  for (let i = 0; i < PALETTE; i++) setSlot(i, IDLE);
  setSlot(SLOT.tendon, TENDON);
  setSlot(SLOT.bone, BONE);
  setSlot(SLOT.head, HEAD);

  const material = new THREE.MeshStandardMaterial({ map: palette, vertexColors: true, roughness: 0.62, metalness: 0 });
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.frustumCulled = false;
  const bones = BONES.map(() => new THREE.Bone());
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  mesh.bind(skeleton, new THREE.Matrix4());
  // Big enough for any pose; saves three.js working it out from the rest pose.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.5);
  const pose = poser(fig.header.rest);
  let posed: Float32Array = new Float32Array(BONES.length * 16);
  // The bone matrices come straight from the rig, not from a bone hierarchy.
  skeleton.update = () => {
    skeleton.boneMatrices?.set(posed);
    if (skeleton.boneTexture) skeleton.boneTexture.needsUpdate = true;
  };
  scene.add(mesh);

  // Which palette slot is which muscle, and its job in this exercise.
  const ids = fig.header.ids as MuscleId[];
  const roles = ids.map((id) => (!work ? null : work.main.includes(id) ? "main" : work.also.includes(id) ? "also" : null));
  const hsl = new THREE.Color();
  const heatRgb = (heat: number, helper: boolean): [number, number, number] => {
    const [h, s, l] = heatHsl(heat, helper);
    hsl.setHSL(h / 360, s / 100, l / 100, THREE.SRGBColorSpace);
    const c = hsl.clone().convertLinearToSRGB();
    return [c.r, c.g, c.b];
  };
  const paintMuscles = (heat: [number, number]) => {
    ids.forEach((_, i) => {
      for (const s of [0, 1] as const) {
        const idle = (motion.side === "L" && s === 1) || (motion.side === "R" && s === 0);
        const r = idle ? null : roles[i];
        let c = IDLE;
        if (r === "main") c = heatRgb(heat[s], false);
        else if (r === "also") {
          const h = heatRgb(heat[s] * HELPER, true);
          c = [0, 1, 2].map((k) => IDLE[k] * 0.4 + h[k] * 0.6) as [number, number, number];
        }
        setSlot(SLOT.first + i * 2 + s, c);
      }
    });
    palette.needsUpdate = true;
  };

  // ---------- floor, mat, steps ----------
  const props = new THREE.Group();
  scene.add(props);
  const gridMat = new THREE.LineBasicMaterial({ color: colors.floor, transparent: true, vertexColors: true });
  const grid = (() => {
    const g = 0.35;
    const n = 4;
    const gx = Math.round(fit.centre[0] / g) * g;
    const gz = Math.round(fit.centre[2] / g) * g;
    const pts: number[] = [];
    const fade: number[] = [];
    for (let i = -n; i <= n; i++) {
      const a = 0.9 - (Math.abs(i) / n) * 0.6;
      pts.push(gx + i * g, 0, gz - n * g, gx + i * g, 0, gz + n * g);
      pts.push(gx - n * g, 0, gz + i * g, gx + n * g, 0, gz + i * g);
      for (let k = 0; k < 4; k++) fade.push(1, 1, 1, a);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    gg.setAttribute("color", new THREE.Float32BufferAttribute(fade, 4));
    return new THREE.LineSegments(gg, gridMat);
  })();
  scene.add(grid);

  const flat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const mats: Record<Paint, THREE.MeshStandardMaterial> = {
    body: flat(colors.frame),
    skin: flat(colors.frame),
    db: new THREE.MeshStandardMaterial({ color: colors.db, roughness: 0.45, metalness: 0.2 }),
    band: flat(colors.band),
    frame: flat(colors.frame),
    cable: flat(colors.cable),
  };
  const matFloor = new THREE.MeshStandardMaterial({ color: colors.mat, roughness: 0.9, side: THREE.DoubleSide });
  const edgeMat = new THREE.LineBasicMaterial({ color: colors.cable, transparent: true, opacity: 0.35 });
  if (motion.mat) {
    const [x, z, mw, ml] = motion.mat;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(mw, ml), matFloor);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.002, z);
    scene.add(m);
  }
  for (const [x, y, z, bw, bh, bd] of boxes(motion.box)) {
    const bg = new THREE.BoxGeometry(bw, bh, bd);
    const b = new THREE.Mesh(bg, matFloor);
    b.position.set(x, y, z);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(bg), edgeMat);
    e.position.copy(b.position);
    scene.add(b, e);
  }

  // A soft round shadow under the body.
  const shadowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(40,20,50,0.35)");
    r.addColorStop(1, "rgba(40,20,50,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  // Props are rebuilt from a small pool of rods, balls and plates each frame.
  const rodGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
  const ballGeo = new THREE.SphereGeometry(1, 16, 12);
  const discGeo = new THREE.CylinderGeometry(1, 1, 0.035, 24);
  const pool: { rod: THREE.Mesh[]; ball: THREE.Mesh[]; disc: THREE.Mesh[] } = { rod: [], ball: [], disc: [] };
  const take = (kind: "rod" | "ball" | "disc", used: Record<string, number>, paint: Paint) => {
    const list = pool[kind];
    const i = used[kind]++;
    if (!list[i]) {
      list[i] = new THREE.Mesh(kind === "rod" ? rodGeo : kind === "ball" ? ballGeo : discGeo, mats[paint]);
      props.add(list[i]);
    }
    list[i].material = mats[paint];
    list[i].visible = true;
    return list[i];
  };
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const drawProps = (t: number) => {
    const used = { rod: 0, ball: 0, disc: 0 };
    for (const p of propsAt(motion, t)) {
      if (p.k === "line") {
        const r = take("rod", used, p.paint);
        v.set(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]);
        const l = v.length();
        r.position.set((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2);
        r.quaternion.setFromUnitVectors(up, l > 1e-6 ? v.divideScalar(l) : up);
        r.scale.set(p.w, Math.max(l, 1e-4), p.w);
      } else if (p.k === "ball") {
        const b = take("ball", used, p.paint);
        b.position.set(...p.c);
        b.scale.setScalar(p.r);
      } else if (p.k === "disc") {
        const d = take("disc", used, p.paint);
        d.position.set(...p.c);
        v.set(...p.n).normalize();
        d.quaternion.setFromUnitVectors(up, v);
        d.scale.set(p.r, 1, p.r);
      }
    }
    for (const k of ["rod", "ball", "disc"] as const) for (let i = used[k]; i < pool[k].length; i++) pool[k][i].visible = false;
  };

  // ---------- camera ----------
  // Matches the flat drawing: a camera 5 m from the motion's centre, zoomed so the turning figure always fits.
  const D = Math.PI / 180;
  const dist = 5;
  let w = 1;
  let h = 1;
  const place = (view: View) => {
    const yaw = view.yaw * D;
    const pitch = view.pitch * D;
    const sp = Math.abs(Math.sin(pitch));
    const tall = fit.half * Math.cos(pitch) + fit.across * sp;
    const near = dist - fit.across;
    const scale = Math.min(((w / 2) * 0.98) / fit.across, ((h / 2) * 0.97) / tall) * near;
    camera.fov = (2 * Math.atan(h / 2 / scale)) / D;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const c = fit.centre;
    camera.position.set(
      c[0] + dist * Math.cos(pitch) * Math.sin(yaw),
      c[1] + dist * Math.sin(pitch),
      c[2] + dist * Math.cos(pitch) * Math.cos(yaw),
    );
    camera.lookAt(c[0], c[1], c[2]);
  };

  return {
    credit: fig.header.credit,
    resize(nw, nh, dpr) {
      w = Math.max(1, nw);
      h = Math.max(1, nh);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    },
    setColors(c) {
      mats.db.color.set(c.db);
      mats.band.color.set(c.band);
      for (const k of ["frame", "body", "skin"] as const) mats[k].color.set(c.frame);
      mats.cable.color.set(c.cable);
      matFloor.color.set(c.mat);
      edgeMat.color.set(c.cable);
      gridMat.color.set(c.floor);
    },
    render(t, view, heat) {
      const J = jointsAt(motion, t);
      posed = pose(J, twist);
      paintMuscles(heat);
      drawProps(t);
      const P: V3 = J.P.o;
      shadow.position.set(P[0], 0.001, P[2]);
      shadow.scale.setScalar(0.75);
      place(view);
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry && m.geometry !== geo) m.geometry.dispose();
      });
      geo.dispose();
      for (const m of [material, matFloor, edgeMat, gridMat, ...Object.values(mats)]) m.dispose();
      palette.dispose();
      shadowTex.dispose();
      skeleton.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
