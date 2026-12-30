import * as THREE from "three";
import { renderThree, tubeLine, vecArrow, mesh, textPlane3D } from "./threeStage";
import { drawStageMath, mathTextWidth } from "./mathText";
import { dot } from "./stage";

type P3 = [number, number, number];

function lineObj(pts: P3[], color: THREE.ColorRepresentation, opacity = 1): THREE.Line | null {
  if (pts.length < 2) return null;
  const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
  return new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}
function addLine(scene: THREE.Scene, pts: P3[], color: THREE.ColorRepresentation, opacity = 1) {
  const l = lineObj(pts, color, opacity); if (l) scene.add(l);
}
function sphere(scene: THREE.Scene, p: P3, r: number, color: THREE.ColorRepresentation, opacity = 1, emissive = false) {
  mesh(scene, new THREE.SphereGeometry(r, 24, 18), color, { opacity, emissive: emissive ? color : undefined, roughness: 0.32 });
  const m = scene.children[scene.children.length - 1] as THREE.Mesh; m.position.set(...p); return m;
}
function box(scene: THREE.Scene, p: P3, size: P3, color: THREE.ColorRepresentation, opacity = 1) {
  mesh(scene, new THREE.BoxGeometry(size[0], size[1], size[2]), color, { opacity, roughness: 0.42, metalness: 0.35 });
  const m = scene.children[scene.children.length - 1] as THREE.Mesh; m.position.set(...p); return m;
}
/** Styled 3-D field arrow: smooth cylindrical shaft plus a proportional cone head. */
function fieldArrow(scene: THREE.Scene, from: P3, to: P3, color: THREE.ColorRepresentation, shaftR = 0.055) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  if (len < 0.05) return;
  const dir = b.clone().sub(a).normalize();
  const headLen = Math.min(0.72, Math.max(0.26, len * 0.30));
  const headR = shaftR * 2.35;
  const shaftLen = Math.max(0.02, len - headLen * 0.86);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.16 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftR * 0.92, shaftR, shaftLen, 14), mat);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  shaft.position.copy(a).addScaledVector(dir, shaftLen * 0.5);
  scene.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(headR, headLen, 20), mat);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  head.position.copy(b).addScaledVector(dir, -headLen * 0.5);
  scene.add(head);
}
function floor(scene: THREE.Scene, y = -12) {
  const g = new THREE.GridHelper(44, 12, 0xbfc9d6, 0xdbe3ec);
  g.position.y = y; (g.material as THREE.Material).transparent = true; (g.material as THREE.Material).opacity = 0.55; scene.add(g);
}
function axes(scene: THREE.Scene, len = 12) {
  addLine(scene, [[-len, 0, 0], [len, 0, 0]], 0xb6c2d2, 0.55);
  addLine(scene, [[0, -len, 0], [0, len, 0]], 0xb6c2d2, 0.55);
  addLine(scene, [[0, 0, -len], [0, 0, len]], 0xb6c2d2, 0.45);
}

/** Build a true Three.js scene for an electromagnetism page. */
export function renderEmPage(
  ctx: CanvasRenderingContext2D, W: number, H: number, id: string, res: any, state: any, T: any,
): void {
  let lab: Array<{ p: P3; t: string; c?: string }> = [];
  const isDip = id === "dipole-field-lines";
  const isDroplet = id === "charged-droplet-deflection";
  const isCyc = id === "cyclotron-helix";
  const isCap = id === "capacitor-field-fd";
  const isImage = id === "image-charge-conductor";
  const isCoil = id === "carrying-loop-solenoid";
  const isEddy = id === "eddy-em-electromagnet";
  const dirFrom = (azDeg: number, elDeg: number, dist: number): P3 => {
    const a = azDeg * Math.PI / 180, e = elDeg * Math.PI / 180;
    return [Math.cos(e) * Math.sin(a) * dist, Math.sin(e) * dist, Math.cos(e) * Math.cos(a) * dist];
  };
  const addP = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  // Droplet uses a +z camera so the collector screen (+x) appears on the right.
  const camTarget: P3 = isDip ? [0, 0.8, 0] : isDroplet ? [1.5, -0.3, 0] : isImage ? [0, 1.8, 0] : [0, 0, 0];
  const camPos: P3 = isDip ? [16.5, 12.5, -26]
    : isDroplet ? addP(camTarget, dirFrom(-42.5, 16.7, 40))
    : isCyc ? [14, 10.5, -19]
    : isCap ? addP(camTarget, dirFrom(140, 10, 36))
    : isImage ? addP(camTarget, dirFrom(116.7, 4.4, 34))
    : isCoil ? [18, 14, -24]
    : isEddy ? addP(camTarget, dirFrom(140, 15, 34))
    : [18, 14, -24];
  const camFov = isDip ? 36 : isDroplet ? 36 : isCap ? 31 : 35;
  const defZoom = isDroplet ? 0.9 : isCyc ? 0.6 : isCap ? 1.13 : isCoil ? 1.35 : isEddy ? 1.25 : id === "conductor-frame-braking" ? 1.2 : 1;
  const offX = isCap ? Math.round(W * 0.10) : 0;
  const offY = isDroplet ? Math.round(H * 0.10) : isCyc ? Math.round(H * 0.06) : isCap ? Math.round(H * 0.15) : isImage ? -Math.round(H * 0.15) : 0;
  renderThree(ctx, { w: W, h: H, pos: camPos, target: camTarget, fov: camFov, orbitKey: id, defaultZoom: defZoom, offsetX: offX, offsetY: offY }, (scene, camera) => {
    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    if (id === "dipole-field-lines") {
      const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
      const isMulti = state.mode === "multi";
      const p = res.__p ?? {};
      const NP = Math.max(1, Math.round(p.pos_count ?? 2)), NN = Math.max(1, Math.round(p.neg_count ?? 2));
      interface Q3 { p: P3; q: number }
      let charges: Q3[] = [];
      let dipoleHalf = 4;
      if (isMulti) {
        for (let k = 0; k < NP + NN; k++) {
          const a = k * 2.399963 + 0.4;
          const rr = 4.6 + 3.0 * Math.abs(Math.sin(k * 1.7 + 0.6));
          charges.push({ p: [rr * Math.cos(a), 3.6 * Math.sin(k * 2.1 + 0.3), rr * Math.sin(a)], q: k < NP ? 1 : -1 });
        }
      } else {
        const sepD = Math.max(5.6, Math.min(14, (res.separation_mm ?? 4) * 2.0));
        dipoleHalf = sepD / 2;
        charges = [{ p: [0, dipoleHalf, 0], q: 1 }, { p: [0, -dipoleHalf, 0], q: -1 }];
      }
      const E3 = (x: number, y: number, z: number): P3 => {
        let ex = 0, ey = 0, ez = 0;
        for (const c of charges) {
          const dx = x - c.p[0], dy = y - c.p[1], dz = z - c.p[2];
          const rr = Math.max(0.12, Math.hypot(dx, dy, dz));
          const f = c.q / (rr * rr * rr); ex += dx * f; ey += dy * f; ez += dz * f;
        }
        return [ex, ey, ez] as P3;
      };
      // Electric potential φ (arbitrary units) at any 3-D point; colour of every field line follows φ:
      // near + charge → red, near − charge → purple, with blue/green in between.
      const phi3 = (x: number, y: number, z: number): number => {
        let s = 0;
        for (const c of charges) {
          const rr = Math.max(0.38, Math.hypot(x - c.p[0], y - c.p[1], z - c.p[2]));
          s += c.q / rr;
        }
        return s;
      };
      const POT_STOPS: Array<[number, [number, number, number]]> = [
        [0.00, [124, 58, 237]],
        [0.25, [59, 130, 246]],
        [0.50, [16, 185, 129]],
        [0.75, [245, 158, 11]],
        [1.00, [220, 38, 38]],
      ];
      const potentialColor = (phi: number): [number, number, number] => {
        const u = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.tanh(phi * 0.95)));
        for (let i = 1; i < POT_STOPS.length; i++) {
          if (u <= POT_STOPS[i][0]) {
            const a = POT_STOPS[i - 1], b = POT_STOPS[i], f = (u - a[0]) / Math.max(1e-9, b[0] - a[0]);
            return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f];
          }
        }
        return POT_STOPS[POT_STOPS.length - 1][1];
      };
      const addPotentialTube = (pts: P3[], radius: number, opacity: number): void => {
        if (pts.length < 2) return;
        const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
        const segs = Math.min(96, Math.max(8, pts.length - 1));
        const geo = new THREE.TubeGeometry(curve, segs, radius, 5, false);
        const posA = geo.attributes.position;
        const colA = new Float32Array(posA.count * 3);
        for (let i = 0; i < posA.count; i++) {
          const rgb = potentialColor(phi3(posA.getX(i), posA.getY(i), posA.getZ(i)));
          colA[i * 3] = rgb[0] / 255; colA[i * 3 + 1] = rgb[1] / 255; colA[i * 3 + 2] = rgb[2] / 255;
        }
        geo.setAttribute("color", new THREE.BufferAttribute(colA, 3));
        const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: opacity < 1, opacity });
        scene.add(new THREE.Mesh(geo, mat));
      };
      const pulses: P3[][] = [];
      if (!isMulti) {
        // Genuine volumetric 3-D field lines: integrate in the xy meridian plane, then revolved around the dipole axis.
        const seeds = Math.max(5, Math.min(8, Math.round((res.n_lines ?? 24) / 3)));
        const base: P3[][] = [];
        for (let si = 0; si < seeds; si++) {
          const ang = (si / seeds) * Math.PI * 2 + 0.26;
          let x = Math.cos(ang) * 0.72, y = dipoleHalf + Math.sin(ang) * 0.72;
          const pts: P3[] = [[x, y, 0]];
          for (let st = 0; st < 155; st++) {
            const [fx, fy] = E3(x, y, 0), fm = Math.hypot(fx, fy) + 1e-9;
            x += 0.24 * fx / fm; y += 0.24 * fy / fm;
            if (Math.hypot(x, y) > 10.8) break;
            if (Math.hypot(x, y + dipoleHalf) < 0.62) { pts.push([x, y, 0]); break; }
            pts.push([x, y, 0]);
          }
          if (pts.length > 6) base.push(pts);
        }
        const azN = 10;
        for (let az = 0; az < azN; az++) {
          const th = (az / azN) * Math.PI * 2, ca = Math.cos(th), sa = Math.sin(th);
          for (let li = 0; li < base.length; li++) {
            const pts = base[li].map(([x, y, z]) => [x * ca - z * sa, y, x * sa + z * ca] as P3);
            addPotentialTube(pts, az === 0 ? 0.070 : 0.048, az === 0 ? 0.96 : 0.6);
            if (az === 0 || az === 5) pulses.push(pts);
          }
        }
      } else {
        // Multi-charge random configuration: real 3-D field line tracing through the superposed Coulomb field.
        const seeds = NP + NN > 6 ? 4 : 6;
        for (let ci = 0; ci < charges.length; ci++) {
          const c = charges[ci];
          if (c.q < 0) continue;
          for (let k = 0; k < seeds; k++) {
            const tt = (k + 0.5) / seeds, ph = Math.acos(1 - 2 * tt), th = Math.PI * (1 + Math.sqrt(5)) * k + ci * 0.7;
            let x = c.p[0] + 0.5 * Math.sin(ph) * Math.cos(th), y = c.p[1] + 0.5 * Math.sin(ph) * Math.sin(th), z = c.p[2] + 0.5 * Math.cos(ph);
            const pts: P3[] = [[x, y, z]];
            for (let st = 0; st < 100; st++) {
              const [fx, fy, fz] = E3(x, y, z), fm = Math.hypot(fx, fy, fz) + 1e-9;
              x += 0.24 * fx / fm; y += 0.24 * fy / fm; z += 0.24 * fz / fm;
              if (Math.hypot(x, y, z) > 15) break;
              let hit = false;
              for (const q of charges) if (q.q < 0 && Math.hypot(x - q.p[0], y - q.p[1], z - q.p[2]) < 0.5) { hit = true; break; }
              if (hit) break;
              pts.push([x, y, z]);
            }
            if (pts.length > 4) {
              addPotentialTube(pts, 0.044, 0.9);
              if (k === 0) pulses.push(pts);
            }
          }
        }
      }
      // Charges rendered as glossy 3-D spheres.
      for (const c of charges) {
        const col = c.q > 0 ? 0xdc2626 : 0x2563eb;
        sphere(scene, c.p, isMulti ? 0.42 : 0.52, col, 1, true);
        const glow = mesh(scene, new THREE.SphereGeometry(isMulti ? 0.68 : 0.84, 20, 14), col, { opacity: 0.16 });
        glow.position.set(...c.p);
      }
      // Moving beads make the 3-D flow visible; each bead takes the local potential colour.
      for (let k = 0; k < pulses.length; k++) {
        const pl = pulses[k];
        if (pl.length < 4) continue;
        const ph = ((frac * 1.6 + k / Math.max(1, pulses.length)) % 1 + 1) % 1;
        const pi = Math.min(pl.length - 1, Math.floor(ph * (pl.length - 1)));
        const bp = pl[pi];
        const bc = potentialColor(phi3(bp[0], bp[1], bp[2]));
        const beadCol = new THREE.Color(bc[0] / 255, bc[1] / 255, bc[2] / 255);
        sphere(scene, bp, 0.15, 0xffffff, 1, true);
        sphere(scene, bp, 0.10, beadCol.getHex(), 1, true);
      }
      // Subtle translucent Gaussian sphere (animated with R) with true 3-D latitude/longitude rings.
      const Rtar = Math.max(0.5, p.sphere_r_mm ?? 3);
      const Rscene = (isMulti ? Math.min(9.5, Math.max(2.2, Rtar * 1.55)) : Math.max(1.4, Math.min(6.5, Rtar * 1.02))) * (0.12 + 0.88 * frac);
      const cScale = isMulti ? 1 : 2;
      const cx = (p.sphere_cx_mm ?? 0) * cScale, cy = (p.sphere_cy_mm ?? 0) * cScale, cz = (p.sphere_cz_mm ?? 0) * cScale;
      const glass = mesh(scene, new THREE.SphereGeometry(1, 36, 24), 0xf59e0b, { opacity: 0.09 });
      glass.position.set(cx, cy, cz);
      glass.scale.setScalar(Rscene);
      const ringMat = 0xf59e0b;
      const circle = (plane: number) => {
        const pts: P3[] = [];
        for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, u = Rscene * Math.cos(a), v = Rscene * Math.sin(a); pts.push(plane === 0 ? [cx + u, cy + v, cz] : plane === 1 ? [cx + u, cy, cz + v] : [cx, cy + u, cz + v]); }
        addLine(scene, pts, ringMat, 0.42);
      };
      circle(0); circle(1); circle(2);
      for (const lat of [-0.55, 0.55]) {
        const rr = Rscene * Math.cos(lat), yy = Rscene * Math.sin(lat), pts: P3[] = [];
        for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; pts.push([cx + rr * Math.cos(a), cy + yy, cz + rr * Math.sin(a)]); }
        addLine(scene, pts, ringMat, 0.24);
      }
      const grd = new THREE.GridHelper(30, 12, 0xbfc9d6, 0xdbe3ec);
      grd.position.y = -8.4; (grd.material as THREE.Material).transparent = true; (grd.material as THREE.Material).opacity = 0.55; scene.add(grd);
      // Adjustable Gaussian-surface centre marker and the selected arbitrary direction as a ray to infinity.
      sphere(scene, [cx, cy, cz], 0.30, 0xffffff, 1, true);
      sphere(scene, [cx, cy, cz], 0.18, 0xf59e0b, 1, true);
      const cRing = mesh(scene, new THREE.RingGeometry(0.5, 0.63, 36), 0xf59e0b, { opacity: 0.95 });
      cRing.rotation.x = -Math.PI / 2; cRing.position.set(cx, cy + 0.02, cz);
      const thRay = ((p.theta_deg ?? 35) * Math.PI) / 180, phRay = ((p.phi_deg ?? 40) * Math.PI) / 180;
      const dirRay: P3 = [Math.sin(thRay) * Math.cos(phRay), Math.cos(thRay), Math.sin(thRay) * Math.sin(phRay)];
      const rayEnd: P3 = [dirRay[0] * 10.6, dirRay[1] * 10.6, dirRay[2] * 10.6];
      vecArrow(scene, [0, 0, 0], rayEnd, 0x94a3b8, 0.032);
      const qe = res.charge_nc;
      const rayLab: { p: P3; t: string; c?: string } = {
        p: [rayEnd[0] * 0.80 - 1.15, rayEnd[1] * 0.80 + 0.35, rayEnd[2] * 0.80],
        t: `θ=${Math.round(p.theta_deg ?? 35)}°, φ=${Math.round(p.phi_deg ?? 40)}°`,
        c: "#6d28d9",
      };
      // 3-D animation carries no numeric/letter overlays; the flux chart on the right holds the readouts.
      lab = [];
      void qe; void rayLab;
    } else if (id === "image-charge-conductor") {
      const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
      const h = Math.min(8, Math.max(2.4, (res.height_mm ?? 8) * 0.42));
      // Grounded conducting plane: flat pale slab with a crisp edge, in the same palette as the mixed-boundary page.
      box(scene, [0, -0.45, 0], [26, 0.9, 20], 0xcbd5e1, 0.62);
      const planeGlow = mesh(scene, new THREE.PlaneGeometry(25.4, 19.4), 0xdbeafe, { opacity: 0.14 });
      planeGlow.rotation.x = -Math.PI / 2; planeGlow.position.y = 0.02;
      const edgePts: P3[] = [[-13, 0.01, -10], [13, 0.01, -10], [13, 0.01, 10], [-13, 0.01, 10], [-13, 0.01, -10]];
      addLine(scene, edgePts, 0x64748b, 0.65);
      const chargeP: P3 = [0, h, 0], imageP: P3 = [0, -h, 0];
      // Field of the real charge + grounded-plane image charge.
      const Eimg = (x: number, y: number, z: number): P3 => {
        let ex = 0, ey = 0, ez = 0;
        for (const [cx, cy, cz, q] of [[0, h, 0, 1], [0, -h, 0, -1]] as Array<[number, number, number, number]>) {
          const dx = x - cx, dy = y - cy, dz = z - cz;
          const rr = Math.max(0.16, Math.hypot(dx, dy, dz));
          const f = q / (rr * rr * rr); ex += dx * f; ey += dy * f; ez += dz * f;
        }
        return [ex, ey, ez];
      };
      const phiImg = (x: number, y: number, z: number): number =>
        1 / Math.max(0.3, Math.hypot(x, y - h, z)) - 1 / Math.max(0.3, Math.hypot(x, y + h, z));
      const IMG_STOPS: Array<[number, [number, number, number]]> = [
        [0.0, [124, 58, 237]], [0.3, [59, 130, 246]], [0.55, [16, 185, 129]], [0.8, [245, 158, 11]], [1.0, [220, 38, 38]],
      ];
      const imgColor = (phi: number): [number, number, number] => {
        const u = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.tanh(phi * 2.6)));
        for (let i = 1; i < IMG_STOPS.length; i++) if (u <= IMG_STOPS[i][0]) {
          const a = IMG_STOPS[i - 1], b = IMG_STOPS[i], f = (u - a[0]) / Math.max(1e-9, b[0] - a[0]);
          return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f];
        }
        return [220, 38, 38];
      };
      const imgTube = (pts: P3[], radius: number, opacity: number, mirror = false): void => {
        if (pts.length < 2) return;
        const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
        const geo = new THREE.TubeGeometry(curve, Math.min(84, Math.max(8, pts.length - 1)), radius, 5, false);
        const posA = geo.attributes.position, colA = new Float32Array(posA.count * 3);
        for (let i = 0; i < posA.count; i++) {
          const yy = mirror ? -posA.getY(i) : posA.getY(i);
          const rgb = imgColor(phiImg(posA.getX(i), Math.max(0, yy), posA.getZ(i)));
          colA[i * 3] = rgb[0] / 255; colA[i * 3 + 1] = rgb[1] / 255; colA[i * 3 + 2] = rgb[2] / 255;
        }
        geo.setAttribute("color", new THREE.BufferAttribute(colA, 3));
        scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity })));
      };
      const pulses: P3[][] = [];
      const azN = 8;
      for (let az = 0; az < azN; az++) {
        const phiA = (az / azN) * Math.PI * 2;
        for (let si = 0; si < 5; si++) {
          const th0 = 0.55 + (si / 4) * 1.95;
          let x = Math.sin(th0) * Math.cos(phiA) * 0.55, y = h + Math.cos(th0) * 0.55, z = Math.sin(th0) * Math.sin(phiA) * 0.55;
          const pts: P3[] = [[x, y, z]];
          for (let st = 0; st < 130; st++) {
            const [fx, fy, fz] = Eimg(x, y, z), fm = Math.hypot(fx, fy, fz) + 1e-9;
            x += 0.22 * fx / fm; y += 0.22 * fy / fm; z += 0.22 * fz / fm;
            if (y <= 0.08) { pts.push([x, 0.08, z]); break; }
            if (Math.hypot(x, y, z) > 16) break;
            pts.push([x, y, z]);
          }
          if (pts.length > 5) {
            imgTube(pts, az === 0 ? 0.06 : 0.04, az === 0 ? 0.95 : 0.62, false);
            imgTube(pts, 0.034, 0.18, true);
            if (az === 0 && (si === 1 || si === 3)) pulses.push(pts);
            // faint induced-charge spot where each line meets the conductor
            const hit = pts[pts.length - 1];
            if (hit[1] <= 0.1) { const spot = mesh(scene, new THREE.SphereGeometry(0.11, 10, 8), 0x60a5fa, { opacity: 0.55 }); spot.position.set(hit[0], 0.1, hit[2]); }
          }
        }
      }
      for (const c of [[chargeP, 0.5, 0xdc2626, 1] as const, [imageP, 0.46, 0x2563eb, 0.34] as const]) {
        sphere(scene, c[0], c[1], c[2], c[3], true);
        const glow = mesh(scene, new THREE.SphereGeometry(c[1] * 1.65, 20, 14), c[2], { opacity: 0.16 });
        glow.position.set(...c[0]);
      }
      // Moving beads trace the field from the real charge to the conducting plane.
      for (let k = 0; k < pulses.length; k++) {
        const pl = pulses[k]; if (pl.length < 4) continue;
        const u = ((frac * 1.5 + k / Math.max(1, pulses.length)) % 1 + 1) % 1;
        const pi = Math.min(pl.length - 1, Math.floor(u * (pl.length - 1)));
        const bp = pl[pi];
        const bc = imgColor(phiImg(bp[0], Math.max(0, bp[1]), bp[2]));
        const col = new THREE.Color(bc[0] / 255, bc[1] / 255, bc[2] / 255).getHex();
        sphere(scene, bp, 0.15, 0xffffff, 1, true);
        sphere(scene, bp, 0.10, col, 1, true);
      }
      const grd = new THREE.GridHelper(34, 14, 0xbfc9d6, 0xdbe3ec);
      grd.position.y = -h - 3.8; (grd.material as THREE.Material).transparent = true; (grd.material as THREE.Material).opacity = 0.5; scene.add(grd);
      lab = [];
    } else if (id === "charged-droplet-deflection") {
      const frac = Math.max(0, Math.min(1, state.frac));
      const uScan = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac);
      const Unow = (res.voltage_v ?? 0) * (0.35 + 0.9 * uScan);
      const den = (res.voltage_v ?? 0) - (res.neutralizing_voltage_v ?? 0);
      const ratio = Math.abs(den) > 1e-6 ? (Unow - (res.neutralizing_voltage_v ?? 0)) / den : 1;
      const xs: number[] = res.x_mm ?? [0, 1], ys: number[] = res.y_mm ?? [0, 0];
      const gapMm = Math.max(1e-6, res.gap_mm ?? 8);
      const xTot = Math.max(1e-6, res.plate_length_mm ?? 60) + Math.max(0, res.drift_mm ?? 40);
      const X0 = -12.2, X1 = 8.85, span = X1 - X0;
      const kx = span / xTot;
      const ky = kx * 2.6; // mild vertical exaggeration so the deflection is clearly visible
      const gapVis = Math.max(5.2, gapMm * ky);
      const halfGap = gapVis / 2;
      const xPlateEnd = X0 + Math.max(0.5, (res.plate_length_mm ?? 60)) * kx;
      const mapP = (x: number, y: number): P3 => [X0 + x * kx, y * ratio * ky, 0];
      const path: P3[] = xs.map((x, i) => mapP(x, ys[i] ?? 0));
      // Optical/mechanical bench grid.
      const grd = new THREE.GridHelper(38, 16, 0xbfc9d6, 0xdbe3ec);
      grd.position.set(-0.5, -halfGap - 4.4, 0); (grd.material as THREE.Material).transparent = true; (grd.material as THREE.Material).opacity = 0.55; scene.add(grd);
      // Deflector plates (true 3-D slabs) + uniform E-field arrows whose intensity follows U.
      const plateLen = Math.max(2, xPlateEnd - X0);
      box(scene, [X0 + plateLen / 2, halfGap + 0.22, 0], [plateLen, 0.4, 9.2], 0xe7a594, 0.62);
      box(scene, [X0 + plateLen / 2, -halfGap - 0.22, 0], [plateLen, 0.4, 9.2], 0x9fbce3, 0.62);
      for (let k = 0; k <= 4; k++) {
        const xx = X0 + (plateLen * (0.12 + 0.76 * k / 4));
        for (const zz of [-2.8, 0, 2.8]) vecArrow(scene, [xx, halfGap * 0.84, zz], [xx, -halfGap * 0.84, zz], 0x334155, 0.038);
      }
      // Nozzle / droplet source at far left.
      const nozzle = mesh(scene, new THREE.CylinderGeometry(0.55, 0.72, 1.5, 16), 0x475569, { metalness: 0.5, roughness: 0.3 });
      nozzle.rotation.z = Math.PI / 2; nozzle.position.set(X0 - 1.0, 0, 0);
      // Collector screen on the right with a subtle frame and grid.
      const scrH = Math.max(7.8, gapVis * 1.85);
      box(scene, [X1 + 0.55, 0, 0], [0.34, scrH, 9.8], 0xb8c4d4, 0.62);
      const scrFace = mesh(scene, new THREE.PlaneGeometry(9.4, scrH - 0.5), 0x64748b, { opacity: 0.38 });
      scrFace.rotation.y = -Math.PI / 2; scrFace.position.set(X1 + 0.36, 0, 0);
      for (let k = -2; k <= 2; k++) addLine(scene, [[X1 + 0.35, k * scrH / 5.5, -4.6], [X1 + 0.35, k * scrH / 5.5, 4.6]], 0x64748b, 0.28);
      addLine(scene, [[X1 + 0.35, -scrH / 2 + 0.3, 0], [X1 + 0.35, scrH / 2 - 0.3, 0]], 0x64748b, 0.3);
      // Faint full trajectory guide.
      const guide = tubeLine(path, 0x38bdf8, 0.045, 0.28); if (guide) scene.add(guide);
      // A continuous stream of many droplets travels along the physically deflected path.
      const hit = path[path.length - 1] ?? [X1, 0, 0];
      const Ndrop = 18;
      const tPhase = (frac * 2.4) % 1;
      for (let k = 0; k < Ndrop; k++) {
        const u = ((tPhase + k / Ndrop) % 1 + 1) % 1;
        const fi = u * (xs.length - 1);
        const i0 = Math.floor(fi), i1 = Math.min(xs.length - 1, i0 + 1), f = fi - i0;
        const yy = ((ys[i0] ?? 0) * (1 - f) + (ys[i1] ?? 0) * f) * ratio;
        const px = X0 + (xs[i0] * (1 - f) + xs[i1] * f) * kx;
        const p3: P3 = [px, yy * ky, 0];
        if (u > 0.955) {
          // Impact burst: expanding ripple ring at the collector screen.
          const q = (u - 0.955) / 0.045;
          const ring = mesh(scene, new THREE.TorusGeometry(0.22 + 0.85 * q, 0.035, 6, 24), 0x7dd3fc, { opacity: 1 - q * 0.85 });
          ring.rotation.y = Math.PI / 2; ring.position.set(X1 + 0.32, hit[1], 0);
          const sp = Math.max(1.35 - 0.65 * q, 0.55);
          ring.scale.set(1, sp, 1);
        } else {
          const drop = sphere(scene, p3, 0.17, 0x0ea5e9, 0.96, true);
          drop.scale.set(1.25, 1.0, 1.0);
          sphere(scene, p3, 0.085, 0xdff6ff, 1, true);
        }
      }
      // Persistent bright impact spot on the screen.
      sphere(scene, [X1 + 0.31, hit[1], 0], 0.2 + 0.08 * Math.abs(ratio), 0x7dd3fc, 0.9, true);
      const glowP = mesh(scene, new THREE.SphereGeometry(0.62, 16, 12), 0x38bdf8, { opacity: 0.22 });
      glowP.position.set(X1 + 0.25, hit[1], 0);
      lab = [];
    } else if (id === "capacitor-field-fd") {
      const isCoax = state.mode === "coax";
      if (!isCoax) {
        const sep = Math.min(11.5, Math.max(4.0, (res.plate_separation_mm ?? 8) * 1.05));
        const w = Math.min(15.5, Math.max(7.5, (res.plate_width_mm ?? 18) * 0.72));
        box(scene, [0, sep / 2, 0], [w, 0.42, 12.5], 0xe7a594, 0.62);
        box(scene, [0, -sep / 2, 0], [w, 0.42, 12.5], 0x9fbce3, 0.62);
        // Field arrows are static and parameter-driven: field strength E ~ U/d sets
        // their length, and every arrow stays strictly between the two plate edges.
        const eField = (res.voltage_v ?? 300) / Math.max(0.5, res.plate_separation_mm ?? 4);
        const strength = Math.max(0.22, Math.min(1, Math.pow(eField / 90, 0.55)));
        const maxLen = Math.max(0.8, sep - 1.0);
        const arrowLen = maxLen * (0.34 + 0.56 * strength);
        const yStart = sep / 2 - 0.50;
        const yEnd = Math.max(-sep / 2 + 0.48, yStart - arrowLen);
        for (let i = -3; i <= 3; i++) for (const z of [-3.7, 0, 3.7]) {
          const xx = i * (w * 0.36 / 3);
          fieldArrow(scene, [xx, yStart, z], [xx, yEnd, z], 0x27496d, 0.055);
        }
        floor(scene, -sep - 1.5);
        lab = [{ p: [0, sep / 2 + 0.9, 0], t: "+V 极板", c: "#c62828" }, { p: [0, -sep / 2 - 0.9, 0], t: "接地极板", c: "#1565c0" }];
      } else {
        const r1 = Math.max(1.8, Math.min(4.8, (res.r_inner_mm ?? 2) * 0.55));
        const r2 = Math.max(r1 + 1.8, Math.min(10.2, (res.r_outer_mm ?? 8) * 0.9));
        const L = Math.max(12, Math.min(21, (res.coax_length_mm ?? 100) * 0.18));
        // outer cylindrical shell (transparent, open ended) and inner conductor along x
        const outerGeo = new THREE.CylinderGeometry(r2, r2, L, 56, 1, true);
        const outerMat = new THREE.MeshPhysicalMaterial({ color: 0x9fbce3, transparent: true, opacity: 0.24, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
        const outer = new THREE.Mesh(outerGeo, outerMat); outer.rotation.z = Math.PI / 2; scene.add(outer);
        for (const xx of [-L / 2, L / 2]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r2, 0.08, 8, 64), new THREE.MeshStandardMaterial({ color: 0x6488b8, transparent: true, opacity: 0.78 }));
          ring.rotation.y = Math.PI / 2; ring.position.x = xx; scene.add(ring);
        }
        const inner = new THREE.Mesh(new THREE.CylinderGeometry(r1, r1, L * 1.01, 40), new THREE.MeshStandardMaterial({ color: 0xd98d75, roughness: 0.4, metalness: 0.15, transparent: true, opacity: 0.78 }));
        inner.rotation.z = Math.PI / 2; scene.add(inner);
        // Radial E arrows strictly inside the dielectric annulus; their length
        // follows the field strength set by the current parameters.
        const rInReal = Math.max(0.2, res.r_inner_mm ?? 2);
        const rOutReal = Math.max(rInReal + 0.1, res.r_outer_mm ?? 8);
        const eRef = (res.voltage_v ?? 300) / Math.max(0.12, rInReal * Math.log(rOutReal / rInReal));
        const strength = Math.max(0.24, Math.min(1, Math.pow(eRef / 95, 0.55)));
        const startR = r1 * 1.07;
        const maxLen = Math.max(0.35, r2 - startR - 0.16);
        const arrowLen = maxLen * (0.34 + 0.56 * strength);
        for (const xx of [-L * 0.30, 0, L * 0.30]) {
          for (let k = 0; k < 8; k++) {
            const a = k / 8 * Math.PI * 2 + Math.PI / 8;
            const sa = Math.sin(a), ca = Math.cos(a);
            fieldArrow(scene, [xx, startR * sa, startR * ca], [xx, (startR + arrowLen) * sa, (startR + arrowLen) * ca], 0x27496d, 0.04);
          }
        }
        // potential colour rings on the mid-plane at x=0
        if (typeof document !== "undefined" && res.coax_potential_v?.length) {
          const nr = res.coax_nr ?? 1, nz = res.coax_nz ?? 1;
          const cv = document.createElement("canvas"); cv.width = Math.max(2, nr); cv.height = Math.max(2, nz);
          const c = cv.getContext("2d")!; const im = c.createImageData(cv.width, cv.height);
          const maxV = Math.max(1e-9, res.voltage_v ?? 1);
          for (let i = 0; i < cv.width * cv.height; i++) {
            const v = Math.max(0, Math.min(1, (res.coax_potential_v[i] ?? 0) / maxV));
            const p = i * 4; im.data[p] = 30 + 220 * v; im.data[p + 1] = 80 + 110 * (1 - Math.abs(v - 0.5) * 2); im.data[p + 2] = 240 - 180 * v; im.data[p + 3] = 190;
          }
          c.putImageData(im, 0, 0);
          const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
          const diskA = new THREE.Mesh(new THREE.CircleGeometry(r2 * 0.99, 48), new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
          diskA.rotation.y = Math.PI / 2; diskA.position.x = -L / 2 - 0.06; scene.add(diskA);
        }
        axes(scene, 9); floor(scene, -r2 - 2);
        lab = [{ p: [0, r2 + 1.0, 0], t: "外导体", c: "#1d4ed8" }, { p: [0, -r1 - 1.2, 0], t: "内导体 +V", c: "#b91c1c" }];
      }
    } else if (id === "mixed-dielectric-mc") {
      const frac = Math.max(0, Math.min(1, state.frac));
      const nx = res.grid_nx ?? 2, ny = res.grid_ny ?? 2;
      const intFrac = Math.max(0.15, Math.min(0.85, res.interface_fraction ?? 0.5));
      const Hbox = 10, Wbox = 16, Dbox = 10, th = 0.35;
      const yInt = (intFrac - 0.5) * Hbox;
      // two dielectric blocks with real depth
      box(scene, [0, (-Hbox / 2 + yInt) / 2, 0], [Wbox, yInt + Hbox / 2, Dbox], 0x93c5fd, 0.28);
      box(scene, [0, (Hbox / 2 + yInt) / 2, 0], [Wbox, Hbox / 2 - yInt, Dbox], 0xfca5a5, 0.24);
      // electrodes top/bottom
      box(scene, [0, Hbox / 2 + th / 2, 0], [Wbox + 1, th, Dbox + 1], 0xdc2626, 0.72);
      box(scene, [0, -Hbox / 2 - th / 2, 0], [Wbox + 1, th, Dbox + 1], 0x2563eb, 0.72);
      // field arrows sampled from finite-difference potential gradient
      const nxF = Math.max(2, nx), nyF = Math.max(2, ny);
      const idx = (i: number, j: number) => Math.max(0, Math.min(nx * ny - 1, i + j * nx));
      const phi = res.phi_grid_v ?? [];
      for (let j = 1; j < nyF - 1; j += Math.max(1, Math.floor(nyF / 7))) for (let i = 1; i < nxF - 1; i += Math.max(1, Math.floor(nxF / 8))) {
        if (!phi.length) break;
        const ex = -(phi[idx(i + 1, j)] - phi[idx(i - 1, j)]);
        const ey = -(phi[idx(i, j + 1)] - phi[idx(i, j - 1)]);
        const m = Math.hypot(ex, ey); if (m < 1e-9) continue;
        const X = (i / (nxF - 1) - 0.5) * Wbox * 0.88, Y = (j / (nyF - 1) - 0.5) * Hbox * 0.88;
        const L = 0.7;
        vecArrow(scene, [X - ex / m * L, Y - ey / m * L, 0], [X + ex / m * L, Y + ey / m * L, 0], 0x334155, 0.055);
      }
      // Physical diagram only: random-walk trajectories are shown separately in the algorithm panel.
      floor(scene, -Hbox / 2 - 2);
      lab = [{ p: [0, Hbox / 2 + 1.2, 0], t: "上极板", c: "#c62828" }, { p: [0, -Hbox / 2 - 1.4, 0], t: "下极板", c: "#1d4ed8" }, { p: [0, yInt, Dbox / 2 + 0.6], t: "介质界面", c: "#334155" }];
    } else if (id === "carrying-loop-solenoid") {
      const frac = Math.max(0, Math.min(1, state.frac));
      const isSol = state.mode === "solenoid";
      const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac);
      const pscan = 2 * u - 1;
      if (!isSol) {
        // Only the current-carrying circular loop is present in this mode.
        const R = Math.max(2.4, Math.min(5.4, (res.loop_radius_mm ?? 30) * 0.11));
        const loop = mesh(scene, new THREE.TorusGeometry(R, 0.28, 14, 72), 0xf97316, { metalness: 0.55, roughness: 0.3 });
        loop.rotation.y = Math.PI / 2;
        const dir = (res.current_a ?? 1) >= 0 ? 1 : -1;
        const ring: P3[] = [];
        for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2; ring.push([0, R * Math.sin(a), R * Math.cos(a)]); }
        addLine(scene, ring, 0xf97316, 0.45);
        for (let k = 0; k < 8; k++) {
          const a = dir * frac * Math.PI * 6 + k / 8 * Math.PI * 2;
          sphere(scene, [0, R * Math.sin(a), R * Math.cos(a)], 0.17, 0xf97316, 1, true);
        }
        // axial B field arrows and probe
        for (let k = -2; k <= 2; k++) {
          const xx = k * 2.1;
          vecArrow(scene, [xx - dir * 1.1, 0, 0], [xx + dir * 1.1, 0, 0], 0x2563eb, 0.075);
        }
        const zl = res.loop_axis_z_mm ?? [0];
        const zNow = pscan * (zl[zl.length - 1] ?? 1) * 0.9;
        const zn = Math.max(0, Math.min(1, (zNow / Math.max(1e-9, zl[zl.length - 1] ?? 1)) * 0.5 + 0.5));
        const probeX = (zn - 0.5) * 14;
        sphere(scene, [probeX, 0, 0], 0.34, 0xef4444, 1, true);
        addLine(scene, [[-11, 0, 0], [11, 0, 0]], 0x94a3b8, 0.45);
        axes(scene, 8); floor(scene, -R - 2.4);
        lab = [{ p: [0, -R - 1.3, 0], t: "载流圆环", c: "#9a3412" }, { p: [probeX, 0.9, 0], t: "轴向探测点", c: "#b91c1c" }];
      } else {
        // Only the finite helical solenoid is present in this mode.
        const solLen = Math.max(8, Math.min(17, (res.solenoid_length_mm ?? 100) * 0.14));
        const Rs = Math.max(2.4, Math.min(4.2, solLen * 0.25));
        const turns = Math.max(5, Math.min(14, Math.round(res.turns ?? 10)));
        const pts: P3[] = [];
        for (let i = 0; i <= turns * 48; i++) {
          const t = i / (turns * 48), a = t * Math.PI * 2 * turns;
          pts.push([-solLen / 2 + t * solLen, Rs * Math.sin(a), Rs * Math.cos(a)]);
        }
        const helixCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
        const helixGeo = new THREE.TubeGeometry(helixCurve, turns * 64, 0.155, 16, false);
        const helixMesh = new THREE.Mesh(helixGeo, new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3, metalness: 0.55 }));
        scene.add(helixMesh);
        for (const x of [-solLen / 2, solLen / 2]) {
          const r = new THREE.Mesh(new THREE.TorusGeometry(Rs, 0.05, 6, 48), new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 }));
          r.rotation.y = Math.PI / 2; r.position.x = x; scene.add(r);
        }
        const dir = (res.current_a ?? 1) >= 0 ? 1 : -1;
        for (let k = -2; k <= 2; k++) {
          const xx = k * solLen * 0.18;
          vecArrow(scene, [xx - dir * 1.3, 0, 0], [xx + dir * 1.3, 0, 0], 0x2563eb, 0.08);
        }
        const zs = res.solenoid_axis_z_mm ?? [0];
        const zNow = pscan * (zs[zs.length - 1] ?? 1) * 0.9;
        const zn = Math.max(0, Math.min(1, (zNow / Math.max(1e-9, zs[zs.length - 1] ?? 1)) * 0.5 + 0.5));
        const probeX = -solLen / 2 + zn * solLen;
        sphere(scene, [probeX, 0, 0], 0.34, 0xef4444, 1, true);
        addLine(scene, [[-solLen / 2 - 3, 0, 0], [solLen / 2 + 3, 0, 0]], 0x94a3b8, 0.45);
        axes(scene, 8); floor(scene, -Rs - 2.4);
        lab = [{ p: [0, -Rs - 1.35, 0], t: "螺线管", c: "#9a3412" }, { p: [probeX, 0.9, 0], t: "轴向探测点", c: "#b91c1c" }];
      }
    } else if (id === "conductor-frame-braking") {
      const frac = Math.max(0, Math.min(1, state.frac));
      const xs = res.x_mm ?? [0], xmax = Math.max(1e-6, ...xs.map((v: number) => Math.abs(v)));
      const idx = Math.min(xs.length - 1, Math.max(0, Math.floor(frac * (xs.length - 1))));
      const xNow = (xs[idx] / xmax) * 8;
      // magnetic field region slab with blue field arrows into page / -z
      box(scene, [0, 0, 0], [14, 10, 4], 0x93c5fd, 0.22);
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) vecArrow(scene, [i * 2.6, j * 2.6, 3], [i * 2.6, j * 2.6, -2.5], 0x2563eb, 0.06);
      const side = Math.min(6.6, Math.max(2.64, (res.side_mm ?? 40) * 0.132));
      const cMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 });
      const edges: Array<[[number, number, number], [number, number, number]]> = [
        [[-side / 2, side / 2, 0], [side / 2, side / 2, 0]], [[side / 2, side / 2, 0], [side / 2, -side / 2, 0]],
        [[side / 2, -side / 2, 0], [-side / 2, -side / 2, 0]], [[-side / 2, -side / 2, 0], [-side / 2, side / 2, 0]],
      ];
      for (const [a, b] of edges) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(len + 0.25, 0.3, 0.3), cMat);
        bar.position.set(xNow + (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
        bar.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); scene.add(bar);
      }
      // Flowing induced-current beads around the frame; direction follows the sign of i.
      const iArr = res.current_a ?? [0];
      const iIdx = Math.min(iArr.length - 1, Math.max(0, Math.floor(frac * (iArr.length - 1))));
      const iNow = iArr[iIdx] ?? 0;
      const iNorm = Math.min(1, Math.abs(iNow) / Math.max(1e-9, res.peak_current_a ?? Math.max(...iArr.map((v: number) => Math.abs(v)))));
      if (iNorm > 0.01) {
        const dir = Math.sign(iNow) || 1;
        const pts: P3[] = [[-side / 2, side / 2, 0], [side / 2, side / 2, 0], [side / 2, -side / 2, 0], [-side / 2, -side / 2, 0]];
        const segs = pts.map((a, i) => { const b = pts[(i + 1) % 4]; return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
        const per = segs.reduce((acc, sgm) => acc + sgm.len, 0);
        const phase = frac * 5.5 * dir;
        const nBeads = 10;
        for (let k = 0; k < nBeads; k++) {
          let q = (((k / nBeads + phase) % 1) + 1) % 1;
          let d = q * per;
          for (const sgm of segs) {
            if (d <= sgm.len) {
              const t = d / Math.max(1e-9, sgm.len);
              const wx = xNow + sgm.a[0] + (sgm.b[0] - sgm.a[0]) * t;
              const wy = sgm.a[1] + (sgm.b[1] - sgm.a[1]) * t;
              sphere(scene, [wx, wy, 0], 0.15 + 0.09 * iNorm, 0xef4444, 1, true);
              break;
            }
            d -= sgm.len;
          }
        }
        // current direction arrow near the leading edge
        const labPt = xNow + side / 2 + 0.6;
        vecArrow(scene, [labPt, 0.7 * dir, 0.2], [labPt, -0.7 * dir, 0.2], 0xdc2626, 0.06);
      }
      sphere(scene, [xNow + side / 2, 0, 0], 0.24, 0xef4444, 1, true);
      floor(scene, -6.5);
      lab = [{ p: [xNow, side / 2 + 0.8, 0], t: "导体框", c: "#92400e" }, { p: [0, 5.7, 0], t: "磁场区", c: "#1d4ed8" }];
    } else if (id === "cyclotron-helix") {
      const frac = Math.max(0, Math.min(1, state.frac));
      const xs = res.x_mm ?? [0], ys = res.y_mm ?? [0], zs = res.z_mm ?? [0];
      const n = xs.length; const idx = Math.max(1, Math.floor(frac * (n - 1)) + 1);
      const maxR = Math.max(1e-6, ...xs.map((v: number) => Math.abs(v)), ...ys.map((v: number) => Math.abs(v)));
      const maxZ = Math.max(1e-6, ...zs.map((v: number) => Math.abs(v)));
      const scaleXY = 11.5 / maxR, scaleZ = 11.5 / maxZ;
      const scale = scaleXY;
      const pts: P3[] = [];
      for (let i = 0; i < idx; i += Math.max(1, Math.floor(n / 900))) pts.push([xs[i] * scaleXY, ys[i] * scaleXY, zs[i] * scaleZ]);
      const tube = tubeLine(pts, 0x0ea5e9, 0.11); if (tube) scene.add(tube);
      const last = pts.length ? pts[pts.length - 1] : [0, 0, 0] as P3;
      sphere(scene, last, 0.42, 0xef4444, 1, true);
      // Several groups of thin red magnetic-field lines parallel to +z (kept subtle behind the helix).
      for (const ix of [-8.5, -4.25, 0, 4.25, 8.5]) for (const iy of [-8.5, -4.25, 0, 4.25, 8.5]) {
        addLine(scene, [[ix, iy, -8.5], [ix, iy, 8.5]], 0xdc2626, 0.13);
        for (const zc of [-6.3, -2.1, 2.1, 6.3]) vecArrow(scene, [ix, iy, zc - 0.72], [ix, iy, zc + 0.72], 0xdc2626, 0.026);
      }
      axes(scene, 9); floor(scene, -9.5);
      lab = [{ p: [0, 0, 8], t: "B", c: "#1d4ed8" }, { p: [last[0], last[1] + 0.8, last[2]], t: "带电粒子", c: "#c62828" }];
    } else if (id === "magnetic-mirror") {
      const frac = Math.max(0, Math.min(1, state.frac));
      const L = 9;
      for (const x of [-L, L]) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.38, 14, 56), new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.55, roughness: 0.32 }));
        coil.rotation.y = Math.PI / 2; coil.position.x = x; scene.add(coil);
      }
      // converging field lines: wide at center, narrow at coils
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const pts: P3[] = [];
        for (let i = 0; i <= 40; i++) {
          const t = -1 + 2 * i / 40, x = L * t, rr = 3.0 + 1.9 * t * t;
          pts.push([x, rr * Math.sin(a), rr * Math.cos(a)]);
        }
        addLine(scene, pts, 0x3b82f6, 0.36);
      }
      if (state.mode === "focus") {
        for (let q = 0; q < 7; q++) {
          const pts: P3[] = [];
          for (let i = 0; i <= 120; i++) {
            const t = i / 120, x = -L * 0.7 + 1.4 * L * t, env = Math.sin(Math.PI * t);
            const rr = 0.15 + 2.3 * env * (1 - 0.4 * Math.abs(q - 3) / 3);
            const ang = (q - 3) * 0.22 + t * Math.PI * 8;
            pts.push([x, rr * Math.sin(ang), rr * Math.cos(ang)]);
          }
          const tube = tubeLine(pts, [0x1f77b4, 0xff7f0e, 0x2ca02c, 0xd62728, 0x9467bd, 0x8c564b, 0x17becf][q], 0.06, 0.85);
          if (tube) scene.add(tube);
        }
      } else {
        const xs = res.x_mm ?? [0], ys = res.y_mm ?? [0], zs = res.z_mm ?? [0];
        const n = xs.length; const scale = 10 / Math.max(1e-6, ...xs.map((v: number) => Math.abs(v)), ...ys.map((v: number) => Math.abs(v)));
        const idx = Math.max(1, Math.floor(frac * (n - 1)) + 1);
        for (let q = 0; q < 8; q++) {
          const ph = q / 8, pts: P3[] = [];
          for (let i = 0; i < idx; i += Math.max(1, Math.floor(n / 360))) {
            const ii = (i + Math.floor(ph * n)) % n;
            pts.push([ys[ii] * scale * 0.6, xs[ii] * scale * 0.5, zs[ii] * scale]);
          }
          const tube = tubeLine(pts, 0x0ea5e9, 0.065, 0.6); if (tube) scene.add(tube);
          if (pts.length) sphere(scene, pts[pts.length - 1], 0.2, 0xef4444, 1, true);
        }
      }
      floor(scene, -6);
      lab = [{ p: [-L, 5.2, 0], t: "磁镜线圈", c: "#c2410c" }, { p: [L, 5.2, 0], t: "磁镜线圈", c: "#c2410c" }];
    } else if (id === "eddy-em-electromagnet") {
      const frac = Math.max(0, Math.min(1, state.frac));
      // laminated iron core
      box(scene, [0, 3.4, 0], [14, 2.2, 7], 0x64748b, 0.85);
      box(scene, [-5.2, 0.2, 0], [2.6, 6.0, 7], 0x64748b, 0.85);
      box(scene, [5.2, 0.2, 0], [2.6, 6.0, 7], 0x64748b, 0.85);
      // excitation coil as orange torus around left limb
      const coil = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.32, 12, 48), new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.5, roughness: 0.3 }));
      coil.rotation.x = Math.PI / 2; coil.position.set(-5.2, 3.2, 0); scene.add(coil);
      // aluminium plate below gap
      box(scene, [0, -3.8, 0], [15, 0.55, 9], 0xb8c4d4, 0.72);
      // oscillating flux in core and eddy loops in plate
      const amp = 0.55 + 0.45 * Math.cos(2 * Math.PI * frac);
      for (let k = 0; k < 3; k++) {
        const zz = -2 + 2 * k;
        vecArrow(scene, [0, 2.4, zz], [0, 4.5, zz], 0x2563eb, 0.075 * amp);
        vecArrow(scene, [0, -4.6, zz], [0, -2.3, zz], 0xdc2626, 0.07 * Math.abs(amp));
      }
      // eddy current loops drawn as thin tori on plate surface
      for (const [x, rr] of [[-1.6, 1.5], [1.6, 1.5]] as Array<[number, number]>) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.055, 6, 48), new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x16a34a, emissiveIntensity: 0.35 }));
        ring.rotation.x = Math.PI / 2; ring.position.set(x, -3.48, 0); scene.add(ring);
      }
      // highlighted air-gap line at front
      addLine(scene, [[-4, -1.15, 3.8], [4, -1.15, 3.8]], 0xdc2626, 0.95);
      floor(scene, -6.5);
      lab = [{ p: [0, -0.7, 4.3], t: "气隙", c: "#dc2626" }, { p: [0, 5.2, 0], t: "铁芯", c: "#334155" }, { p: [0, -4.9, 0], t: "涡流板", c: "#334155" }];
    }
    // Device labels are genuine 3-D planes fixed in the apparatus frame, so they
    // rotate and scale together with the model when the camera is orbited.
    const labYaw = Math.atan2(camPos[0] - camTarget[0], camPos[2] - camTarget[2]);
    // Device labels default to the 15 px body size at the current camera distance,
    // independent of each scene's world scale and camera zoom.
    const glyphK = 64 / 96;
    for (const l of lab) {
      const d = camera.position.distanceTo(new THREE.Vector3(l.p[0], l.p[1], l.p[2]));
      const pxPerWorld = H / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(1e-6, d));
      const labH = 15 / (glyphK * Math.max(1e-6, pxPerWorld));
      const m = textPlane3D(l.t, l.c ?? "#475569", labH, labYaw);
      m.position.set(l.p[0], l.p[1], l.p[2]);
      scene.add(m);
    }
  });
  void T;
}


function drawDipoleFlux(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, res: any, state: any, T: any) {
  const isMulti = state.mode === "multi";
  const R: number[] = res.scan_radii_mm ?? [];
  const N = R.length;
  if (N < 2) return;
  const p = res.__p ?? {};
  const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
  const targetR = Math.max(0.5, Number(p.sphere_r_mm ?? 3));
  const Rnow = targetR * (0.12 + 0.88 * frac);
  const cx = Number(p.sphere_cx_mm ?? 0), cy = Number(p.sphere_cy_mm ?? 0), cz = Number(p.sphere_cz_mm ?? 0);
  const half = Math.max(0.5, Number(res.separation_mm ?? p.separation_mm ?? 4)) / 2;
  const NP = Math.max(1, Math.round(p.pos_count ?? 2)), NN = Math.max(1, Math.round(p.neg_count ?? 2));
  const netAt = (r: number) => {
    let net = 0;
    if (isMulti) {
      for (let k = 0; k < NP + NN; k++) {
        const a = k * 2.399963 + 0.4, rr = 4.6 + 3.0 * Math.abs(Math.sin(k * 1.7 + 0.6));
        const qx = rr * Math.cos(a), qy = 3.6 * Math.sin(k * 2.1 + 0.3), qz = rr * Math.sin(a);
        if (Math.hypot(qx - cx, qy - cy, qz - cz) <= r) net += k < NP ? 1 : -1;
      }
    } else {
      if (Math.hypot(cx, cy - half, cz) <= r) net += 1;
      if (Math.hypot(cx, cy + half, cz) <= r) net -= 1;
    }
    return net;
  };
  const F: number[] = R.map(netAt);
  const fNow = netAt(Rnow);
  const refRaw: number[] = (!isMulti && Array.isArray(res.flux_plus_centered_vm)) ? res.flux_plus_centered_vm : [];
  const qUnit = Math.max(1e-12, res.expected_single_plus_vm ?? 1);
  const ref: number[] = refRaw.length === N ? refRaw.map((v: number) => v / qUnit) : [];
  const rmax = R[N - 1];
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  ctx.strokeStyle = "rgba(148,163,184,0.42)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x + 2, y, w - 4, h, 10); ctx.fill(); ctx.stroke();
  drawStageMath(ctx, isMulti ? "\\text{高斯定理 · 多电荷净通量}" : "\\text{高斯定理 · 电通量随半径变化}", x + 14, y + 12, { size: 15, color: T.ink, align: "left", baseline: "top" });
  drawStageMath(ctx, `\\text{球心 }(${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cz.toFixed(1)})\\,\\text{mm}`, x + 14, y + 34, { size: 11.5, color: T.muted, align: "left", baseline: "top" });
  const BX = x + 66, BY = y + 66, BW = Math.max(80, w - 88), BH = Math.max(70, h - 132);
  const allF = ref.length ? F.concat(ref) : F;
  const fMin0 = Math.min(0, ...allF), fMax0 = Math.max(0, ...allF);
  const padY = Math.max(0.25, (fMax0 - fMin0) * 0.18);
  const yMin = fMin0 - padY, yMax = fMax0 + padY;
  const px = (r: number) => BX + (r / rmax) * BW;
  const py = (val: number) => BY + BH - ((val - yMin) / Math.max(1e-9, yMax - yMin)) * BH;
  ctx.strokeStyle = "rgba(148,163,184,0.22)"; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const val = yMin + ((yMax - yMin) * i) / 4;
    const Y = py(val);
    ctx.beginPath(); ctx.moveTo(BX, Y); ctx.lineTo(BX + BW, Y); ctx.stroke();
    drawStageMath(ctx, isMulti ? val.toFixed(0) : val.toFixed(1), BX - 8, Y, { size: 11.5, color: T.muted, align: "right", baseline: "middle" });
    const rv = (rmax * i) / 4, X = px(rv);
    ctx.beginPath(); ctx.moveTo(X, BY); ctx.lineTo(X, BY + BH); ctx.stroke();
    drawStageMath(ctx, rv.toFixed(rmax >= 10 ? 0 : 1), X, BY + BH + 7, { size: 11.5, color: T.muted, align: "center", baseline: "top" });
  }
  ctx.strokeStyle = "rgba(100,116,139,0.78)"; ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.moveTo(BX, BY); ctx.lineTo(BX, BY + BH); ctx.lineTo(BX + BW, BY + BH); ctx.stroke();
  if (yMin < 0 && yMax > 0) {
    ctx.save(); ctx.strokeStyle = "rgba(100,116,139,0.45)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(BX, py(0)); ctx.lineTo(BX + BW, py(0)); ctx.stroke(); ctx.restore();
  }
  const stepPath = (from: number, to: number) => {
    ctx.beginPath();
    for (let i = from; i <= to; i++) {
      const X = px(R[i]), Y = py(F[i]);
      if (i === from) ctx.moveTo(X, Y);
      else { const Yp = py(F[i - 1]); ctx.lineTo(X, Yp); ctx.lineTo(X, Y); }
    }
  };
  if (ref.length) {
    ctx.save(); ctx.strokeStyle = T.energy; ctx.globalAlpha = 0.78; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < N; i++) { const X = px(R[i]), Y = py(ref[i]); if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); }
    ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.strokeStyle = T.speed; ctx.globalAlpha = 0.26; ctx.lineWidth = 1.7; ctx.lineJoin = "round";
  stepPath(0, N - 1); ctx.stroke(); ctx.restore();
  const cut = Math.max(1, Math.min(N - 1, Math.round((Math.min(rmax, Rnow) / rmax) * (N - 1))));
  ctx.save(); ctx.strokeStyle = T.speed; ctx.lineWidth = 2.4; ctx.lineJoin = "round";
  stepPath(0, cut); ctx.stroke(); ctx.restore();
  const mx = px(Math.min(rmax, Rnow)), my = py(fNow);
  ctx.save(); ctx.strokeStyle = T.accent; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(mx, BY); ctx.lineTo(mx, BY + BH); ctx.stroke(); ctx.restore();
  dot(ctx, mx, my, 4.2, T.accent, "#fff");
  const chip = isMulti
    ? `R=${Math.min(rmax, Rnow).toFixed(2)}\\,\\text{mm},\\ \\Phi=${fNow >= 0 ? "+" : ""}${fNow}\\,e/\\epsilon_0`
    : `R=${Math.min(rmax, Rnow).toFixed(2)}\\,\\text{mm},\\ \\Phi=${fNow >= 0 ? "+" : ""}${fNow}\\,q/\\epsilon_0`;
  const cw = mathTextWidth(ctx, chip, 11) + 16;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath(); ctx.roundRect(BX + BW - cw - 2, BY + 5, cw, 21, 5); ctx.fill();
  drawStageMath(ctx, chip, BX + BW - 8, BY + 15.5, { size: 11, color: "#b45309", align: "right", baseline: "middle" });
  drawStageMath(ctx, "R\\,/\\,\\text{mm}", BX + BW / 2, y + h - 9, { size: 13, color: T.body, align: "center", baseline: "bottom" });
  ctx.save(); ctx.translate(x + 17, BY + BH / 2); ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, isMulti ? "\\Phi\\,/\\,(e/\\epsilon_0)" : "\\Phi\\,/\\,(q/\\epsilon_0)", 0, 0, { size: 13, color: T.body, align: "center", baseline: "middle" });
  ctx.restore();
  const leg = ref.length ? "\\text{当前球心}" : "\\text{净通量 }\\Phi(R)";
  const tw = mathTextWidth(ctx, leg, 11);
  drawStageMath(ctx, leg, x + w - 14, y + 36, { size: 11, color: T.speed, align: "right", baseline: "middle" });
  ctx.strokeStyle = T.speed; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + w - 30 - tw, y + 36); ctx.lineTo(x + w - 24 - tw, y + 36); ctx.stroke();
  if (ref.length) {
    const leg2 = "\\text{球心在 }+q";
    const tw2 = mathTextWidth(ctx, leg2, 11);
    drawStageMath(ctx, leg2, x + w - 14, y + 53, { size: 11, color: "#b45309", align: "right", baseline: "middle" });
    ctx.save(); ctx.strokeStyle = T.energy; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x + w - 30 - tw2, y + 53); ctx.lineTo(x + w - 24 - tw2, y + 53); ctx.stroke(); ctx.restore();
  }
  ctx.restore();
}

function drawCyclotronInsets(ctx: CanvasRenderingContext2D, W: number, H: number, res: any, state: any, T: any) {
  const xs: number[] = res.x_mm ?? [], ys: number[] = res.y_mm ?? [], zs: number[] = res.z_mm ?? [], ts: number[] = res.time_ns ?? [];
  const n = xs.length;
  if (n < 2) return;
  const frac = Math.max(0, Math.min(1, state.frac ?? 0));
  const idx = Math.max(1, Math.min(n, Math.floor(frac * (n - 1)) + 1));
  const pw = Math.min(304, Math.max(268, W * 0.25)), ph = 204, gap = 10;
  const y0 = H - ph - 12;
  const xA = W - pw * 2 - gap * 2 - 12, xB = W - pw - 12;
  const card = (x: number, title: string) => {
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y0, pw, ph, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = T.ink; ctx.font = '600 13px "PhysSim Song", "PhysSim Kai", serif';
    ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(title, x + 12, y0 + 9);
    ctx.restore();
  };
  // ---- x–y cyclotron orbit: equal-axis square plot with three clean ticks per axis ----
  card(xA, "x-y 平面回旋轨迹");
  const xb = xA + 58, yb = y0 + 35, side = ph - 84;
  const maxR = Math.max(1e-9, ...xs.map((v: number) => Math.abs(v)), ...ys.map((v: number) => Math.abs(v)));
  const rLim = maxR * 1.08, cx = xb + side / 2, cy = yb + side / 2, sc = (side / 2 - 4) / rLim;
  ctx.save();
  ctx.strokeStyle = "rgba(148,163,184,0.22)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx, yb); ctx.lineTo(cx, yb + side); ctx.moveTo(xb, cy); ctx.lineTo(xb + side, cy); ctx.stroke();
  ctx.strokeStyle = "rgba(100,116,139,0.75)"; ctx.lineWidth = 1.1; ctx.strokeRect(xb, yb, side, side);
  for (const t of [-1, 0, 1]) {
    drawStageMath(ctx, (t * rLim).toFixed(1), cx + t * (side / 2 - 4), yb + side + 6, { size: 10.5, color: T.muted, align: "center", baseline: "top" });
    drawStageMath(ctx, (t * rLim).toFixed(1), xb - 7, cy - t * (side / 2 - 4), { size: 10.5, color: T.muted, align: "right", baseline: "middle" });
  }
  ctx.beginPath(); ctx.strokeStyle = T.speed; ctx.globalAlpha = 0.24; ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) { const px = cx + xs[i] * sc, py = cy - ys[i] * sc; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < idx; i++) { const px = cx + xs[i] * sc, py = cy - ys[i] * sc; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.stroke();
  dot(ctx, cx + xs[idx - 1] * sc, cy - ys[idx - 1] * sc, 3.6, T.external, "#fff");
  ctx.restore();
  drawStageMath(ctx, "x\\,/\\,\\text{mm}", xb + side / 2, y0 + ph - 8, { size: 12, color: T.body, align: "center", baseline: "bottom" });
  ctx.save(); ctx.translate(xA + 14, yb + side / 2); ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, "y\\,/\\,\\text{mm}", 0, 0, { size: 12, color: T.body, align: "center", baseline: "middle" }); ctx.restore();

  // ---- axial advance z(t), same frame size ----
  card(xB, "螺旋轴向推进");
  const xb2 = xB + 58, yb2 = y0 + 35, bw2 = pw - 76, bh2 = ph - 84;
  const tMax = Math.max(1e-9, ts[n - 1] ?? 1), zMin = Math.min(0, ...zs), zMax = Math.max(1e-9, ...zs);
  const px2 = (t: number) => xb2 + (Math.max(0, Math.min(tMax, t)) / tMax) * bw2;
  const py2 = (z: number) => yb2 + bh2 - ((z - zMin) / Math.max(1e-9, zMax - zMin)) * bh2;
  ctx.save();
  ctx.strokeStyle = "rgba(148,163,184,0.22)"; ctx.lineWidth = 1;
  for (let i = 0; i <= 2; i++) {
    const yy = yb2 + bh2 * i / 2; ctx.beginPath(); ctx.moveTo(xb2, yy); ctx.lineTo(xb2 + bw2, yy); ctx.stroke();
    drawStageMath(ctx, (zMax + (zMin - zMax) * i / 2).toFixed(1), xb2 - 7, yy, { size: 10.5, color: T.muted, align: "right", baseline: "middle" });
    const xx = xb2 + bw2 * i / 2; ctx.beginPath(); ctx.moveTo(xx, yb2); ctx.lineTo(xx, yb2 + bh2); ctx.stroke();
    drawStageMath(ctx, (tMax * i / 2).toFixed(0), xx, yb2 + bh2 + 6, { size: 10.5, color: T.muted, align: "center", baseline: "top" });
  }
  ctx.strokeStyle = "rgba(100,116,139,0.75)"; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(xb2, yb2); ctx.lineTo(xb2, yb2 + bh2); ctx.lineTo(xb2 + bw2, yb2 + bh2); ctx.stroke();
  ctx.beginPath(); ctx.strokeStyle = T.external; ctx.globalAlpha = 0.24; ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) { const px = px2(ts[i]), py = py2(zs[i]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < idx; i++) { const px = px2(ts[i]), py = py2(zs[i]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.stroke();
  dot(ctx, px2(ts[idx - 1]), py2(zs[idx - 1]), 3.6, T.external, "#fff");
  ctx.restore();
  drawStageMath(ctx, "t\\,/\\,\\text{ns}", xb2 + bw2 / 2, y0 + ph - 8, { size: 12, color: T.body, align: "center", baseline: "bottom" });
  ctx.save(); ctx.translate(xB + 14, yb2 + bh2 / 2); ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, "z\\,/\\,\\text{mm}", 0, 0, { size: 12, color: T.body, align: "center", baseline: "middle" }); ctx.restore();
}

function heatColor(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  const a = [31, 59, 115], b = [244, 244, 236], c = [155, 34, 38];
  return x < 0.5 ? [a[0] + (b[0] - a[0]) * x * 2, a[1] + (b[1] - a[1]) * x * 2, a[2] + (b[2] - a[2]) * x * 2]
    : [b[0] + (c[0] - b[0]) * (x - 0.5) * 2, b[1] + (c[1] - b[1]) * (x - 0.5) * 2, b[2] + (c[2] - b[2]) * (x - 0.5) * 2];
}

/** Separate 2-D "algorithm demonstration" panel kept to the right of the physical 3-D scene. */
function drawAlgorithmPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, id: string, res: any, state: any, T: any) {
  const frac = Math.max(0, Math.min(1, state.frac ?? 0));
  ctx.save();
  ctx.fillStyle = "rgba(248,250,252,0.96)";
  ctx.strokeStyle = "rgba(148,163,184,0.55)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = T.ink;
  ctx.font = '600 14px "PhysSim Song", "PhysSim Kai", serif';
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  const title = id === "capacitor-field-fd" ? "算法演示 · 有限差分网格" : "算法演示 · 蒙特卡洛随机游走";
  ctx.fillText(title, x + 14, y + 12);
  ctx.font = '11.5px "PhysSim Song", "PhysSim Kai", serif';
  ctx.fillStyle = T.muted;
  ctx.fillText(id === "capacitor-field-fd" ? "电势 φ(i,j) 与迭代更新示意" : "从界面探针出发的随机游走采样", x + 14, y + 32);
  ctx.restore();

  const ax = x + 16, ay = y + 54, aw = w - 32, ah = h - 74;
  ctx.save();
  if (id === "capacitor-field-fd") {
    const isCoax = state.mode === "coax";
    const nx = isCoax ? (res.coax_nr ?? 2) : (res.plate_nx ?? 2);
    const ny = isCoax ? (res.coax_nz ?? 2) : (res.plate_ny ?? 2);
    const vals: number[] = isCoax ? (res.coax_potential_v ?? []) : (res.plate_potential_v ?? []);
    const maxV = Math.max(1e-9, res.voltage_v ?? 1);
    // Preserve grid aspect inside the panel.
    const aspect = isCoax ? Math.max(0.5, Math.min(2.2, (res.coax_length_mm ?? 100) / Math.max(1e-6, (res.r_outer_mm ?? 8) - (res.r_inner_mm ?? 2)) * 0.55)) : Math.max(0.45, Math.min(2.2, (res.plate_width_mm ?? 40) / Math.max(1e-6, res.plate_separation_mm ?? 4)));
    let gw = aw, gh = aw / aspect;
    if (gh > ah) { gh = ah; gw = ah * aspect; }
    const gx = ax + (aw - gw) / 2, gy = ay + (ah - gh) / 2;
    const cw = gw / nx, ch = gh / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = Math.max(0, Math.min(1, (vals[i + j * nx] ?? 0) / maxV));
      const [r, g, b] = heatColor(v);
      ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
      ctx.fillRect(gx + i * cw, gy + (ny - 1 - j) * ch, cw + 0.6, ch + 0.6);
    }
    // finite-difference grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 0.6;
    const stepI = Math.max(1, Math.round(nx / 18)), stepJ = Math.max(1, Math.round(ny / 13));
    for (let i = 0; i <= nx; i += stepI) { ctx.beginPath(); ctx.moveTo(gx + i * cw, gy); ctx.lineTo(gx + i * cw, gy + gh); ctx.stroke(); }
    for (let j = 0; j <= ny; j += stepJ) { ctx.beginPath(); ctx.moveTo(gx, gy + j * ch); ctx.lineTo(gx + gw, gy + j * ch); ctx.stroke(); }
    ctx.strokeStyle = "rgba(71,85,105,0.75)"; ctx.lineWidth = 1.2; ctx.strokeRect(gx, gy, gw, gh);
    // sweeping highlighted stencil cell showing Gauss-Seidel / SOR update order
    const ci = Math.min(nx - 2, Math.floor(frac * (nx - 2)));
    const cj = Math.min(ny - 2, Math.floor(((frac * 2.3) % 1) * (ny - 2)));
    const px = gx + ci * cw, py = gy + (ny - 2 - cj) * ch;
    ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fillRect(px, py, cw * 3, ch * 3);
    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 1.6; ctx.strokeRect(px, py, cw * 3, ch * 3);
    ctx.beginPath(); ctx.moveTo(px + cw * 1.5, py); ctx.lineTo(px + cw * 1.5, py + ch * 3); ctx.moveTo(px, py + ch * 1.5); ctx.lineTo(px + cw * 3, py + ch * 1.5); ctx.stroke();
    ctx.fillStyle = "#0f172a"; ctx.beginPath(); ctx.arc(px + cw * 1.5, py + ch * 1.5, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = T.body; ctx.font = '11.5px "PhysSim Song", "PhysSim Kai", serif'; ctx.textAlign = "center";
    if (isCoax) ctx.fillText(`r ∈ [${res.r_inner_mm}, ${res.r_outer_mm}] mm`, gx + gw / 2, gy + gh + 10);
    else ctx.fillText("极板间电势分布 φ(x,y)", gx + gw / 2, gy + gh + 10);
    ctx.textAlign = "left";
    ctx.fillText(isCoax ? `SOR 迭代 ${res.coax_sor_iterations} 次 · 残差 ${Number(res.coax_residual_v).toExponential(2)} V` : `SOR 迭代 ${res.plate_sor_iterations} 次 · 残差 ${Number(res.plate_residual_v).toExponential(2)} V`, ax, ay + ah + 16);
  } else {
    // Mixed boundary: Monte Carlo random-walk trajectories drawn in the y-x grid domain.
    const nx = res.grid_nx ?? 2, ny = res.grid_ny ?? 2;
    const gx0 = res.grid_x_mm?.[0] ?? 0, gx1 = res.grid_x_mm?.[nx - 1] ?? 1;
    const gy0 = res.grid_y_mm?.[0] ?? 0, gy1 = res.grid_y_mm?.[ny - 1] ?? 1;
    const X = (v: number) => ax + ((v - gx0) / Math.max(1e-9, gx1 - gx0)) * aw;
    const Y = (v: number) => ay + ah - ((v - gy0) / Math.max(1e-9, gy1 - gy0)) * ah;
    // domain shading: upper / lower dielectric
    const yInt = res.interface_y_mm ?? (gy0 + gy1) / 2;
    ctx.fillStyle = "rgba(147,197,253,0.28)"; ctx.fillRect(ax, Y(yInt), aw, ay + ah - Y(yInt));
    ctx.fillStyle = "rgba(252,165,165,0.26)"; ctx.fillRect(ax, ay, aw, Y(yInt) - ay);
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(ax, Y(yInt)); ctx.lineTo(ax + aw, Y(yInt)); ctx.stroke();
    ctx.strokeStyle = "rgba(71,85,105,0.55)"; ctx.strokeRect(ax, ay, aw, ah);
    // faint FD grid
    ctx.strokeStyle = "rgba(100,116,139,0.18)"; ctx.lineWidth = 0.6;
    for (let i = 0; i <= 10; i++) { const xx = ax + (i / 10) * aw; ctx.beginPath(); ctx.moveTo(xx, ay); ctx.lineTo(xx, ay + ah); ctx.stroke(); }
    for (let j = 0; j <= 8; j++) { const yy = ay + (j / 8) * ah; ctx.beginPath(); ctx.moveTo(ax, yy); ctx.lineTo(ax + aw, yy); ctx.stroke(); }
    const offs = res.walk_offsets ?? [], wx = res.walk_x_mm ?? [], wy = res.walk_y_mm ?? [];
    const nW = Math.max(0, offs.length - 1);
    const totalPts = wx.length;
    const shown = Math.max(1, Math.floor(frac * totalPts));
    const cols = ["#1f77b4", "#ea580c", "#16a34a", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
    ctx.save(); ctx.beginPath(); ctx.rect(ax, ay, aw, ah); ctx.clip();
    for (let k = 0; k < Math.min(nW, 60); k++) {
      const a = Math.min(shown, offs[k]), b = Math.min(shown, offs[k + 1]);
      if (b - a < 2) continue;
      const stride = Math.max(1, Math.floor((b - a) / 120));
      ctx.strokeStyle = cols[k % cols.length]; ctx.globalAlpha = 0.62; ctx.lineWidth = 0.85;
      ctx.beginPath();
      let first = true;
      for (let p = a; p < b; p += stride) {
        const xx = X(wx[p]), yy = Y(wy[p]);
        if (first) { ctx.moveTo(xx, yy); first = false; } else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "#0f172a"; ctx.beginPath(); ctx.arc(X((gx0 + gx1) / 2), Y(yInt), 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = T.body; ctx.font = '11.5px "PhysSim Song", "PhysSim Kai", serif'; ctx.textAlign = "center";
    ctx.fillText(`随机游走 ${nW} 条 · 每条最多 ${res.max_steps} 步`, ax + aw / 2, ay + ah + 16);
  }
  ctx.restore();
}

function drawDropletInset(ctx: CanvasRenderingContext2D, W: number, H: number, res: any, state: any, T: any) {
  const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
  const uScan = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac);
  const Unow = (res.voltage_v ?? 0) * (0.35 + 0.9 * uScan);
  const den = (res.voltage_v ?? 0) - (res.neutralizing_voltage_v ?? 0);
  const ratio = Math.abs(den) > 1e-6 ? (Unow - (res.neutralizing_voltage_v ?? 0)) / den : 1;
  const xs: number[] = res.x_mm ?? [0, 1], ys: number[] = res.y_mm ?? [0, 0];
  const xTot = Math.max(1e-6, res.plate_length_mm ?? 60) + Math.max(0, res.drift_mm ?? 40);
  const pw = Math.min(312, Math.max(262, W * 0.25)), ph = 198;
  const x = W - pw - 14, y = H - ph - 14;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = T.ink; ctx.font = '600 13px "PhysSim Song", "PhysSim Kai", serif';
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText("液滴偏转轨迹", x + 12, y + 9);
  ctx.fillStyle = T.muted; ctx.font = '11px "PhysSim Song", "PhysSim Kai", serif';
  ctx.textAlign = "right";
  drawStageMath(ctx, `U=${Unow.toFixed(1)}\\,\\text{V}`, x + pw - 12, y + 11, { size: 11, color: T.muted, align: "right", baseline: "top" });
  const bx = x + 52, by = y + 38, bw = pw - 70, bh = ph - 82;
  const yMax = Math.max(1.2, ...ys.map((v: number) => Math.abs(v * ratio))) * 1.15;
  const px = (v: number) => bx + (v / xTot) * bw;
  const py = (v: number) => by + bh / 2 - (v / yMax) * (bh / 2);
  ctx.strokeStyle = "rgba(148,163,184,0.22)"; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const yy = by + bh * i / 4, vv = yMax * (1 - i / 2);
    ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx + bw, yy); ctx.stroke();
    drawStageMath(ctx, vv.toFixed(1), bx - 7, yy, { size: 10.5, color: T.muted, align: "right", baseline: "middle" });
    const xx = bx + bw * i / 4;
    ctx.beginPath(); ctx.moveTo(xx, by); ctx.lineTo(xx, by + bh); ctx.stroke();
    drawStageMath(ctx, (xTot * i / 4).toFixed(0), xx, by + bh + 6, { size: 10.5, color: T.muted, align: "center", baseline: "top" });
  }
  ctx.strokeStyle = "rgba(100,116,139,0.7)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.stroke();
  ctx.save(); ctx.strokeStyle = "rgba(100,116,139,0.5)"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(bx, py(0)); ctx.lineTo(bx + bw, py(0)); ctx.stroke();
  const xPlate = Math.max(0, Math.min(xTot, res.plate_length_mm ?? 60));
  ctx.beginPath(); ctx.moveTo(px(xPlate), by); ctx.lineTo(px(xPlate), by + bh); ctx.stroke();
  ctx.restore();
  const X = xs.map((v: number) => px(v)), Y = ys.map((v: number) => py((v ?? 0) * ratio));
  ctx.save(); ctx.strokeStyle = T.speed; ctx.globalAlpha = 0.24; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
  ctx.beginPath(); X.forEach((xx, i) => i ? ctx.lineTo(xx, Y[i]) : ctx.moveTo(xx, Y[i])); ctx.stroke(); ctx.restore();
  const u = (frac * 1.25) % 1;
  const fi = u * (xs.length - 1), i1 = Math.min(xs.length - 1, Math.max(1, Math.ceil(fi)));
  ctx.save(); ctx.strokeStyle = T.speed; ctx.lineWidth = 2; ctx.lineJoin = "round";
  ctx.beginPath(); for (let i = 0; i <= i1; i++) { if (i === 0) ctx.moveTo(X[i], Y[i]); else ctx.lineTo(X[i], Y[i]); } ctx.stroke(); ctx.restore();
  const i0 = Math.max(0, Math.min(xs.length - 2, Math.floor(fi))), ff = fi - i0;
  const mx = X[i0] + (X[Math.min(xs.length - 1, i0 + 1)] - X[i0]) * ff;
  const my = Y[i0] + (Y[Math.min(xs.length - 1, i0 + 1)] - Y[i0]) * ff;
  dot(ctx, mx, my, 4, T.accent, "#fff");
  drawStageMath(ctx, "x\\,/\\,\\text{mm}", bx + bw / 2, y + ph - 8, { size: 12, color: T.body, align: "center", baseline: "bottom" });
  ctx.save(); ctx.translate(x + 16, by + bh / 2); ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, "y\\,/\\,\\text{mm}", 0, 0, { size: 12, color: T.body, align: "center", baseline: "middle" });
  ctx.restore(); ctx.restore();
}

/** Compact potential-distribution inset drawn INSIDE the capacitor figure, using the shared chart typography. */
function drawCapacitorInset(ctx: CanvasRenderingContext2D, W: number, H: number, res: any, state: any, T: any) {
  const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
  const isCoax = state?.mode === "coax";
  const F = 11.5; // drawStageMath scales <=17.5 by 1.3 -> ~15 px
  const pw = Math.max(380, Math.round(W * 0.33)), ph = 244;
  const x = W - pw - 14, y = H - ph - 14;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 10); ctx.fill(); ctx.stroke();
  drawStageMath(ctx, isCoax ? "\\text{电势分布 }\\varphi(r,z)" : "\\text{电势分布 }\\varphi(x,y)", x + 14, y + 10, { size: F, color: T.ink, align: "left", baseline: "top" });
  drawStageMath(ctx, isCoax ? `\\text{SOR }${res.coax_sor_iterations ?? 0}\\,\\text{次}` : `\\text{SOR }${res.plate_sor_iterations ?? 0}\\,\\text{次}`, x + pw - 14, y + 11, { size: 10.2, color: T.muted, align: "right", baseline: "top" });
  const nx = isCoax ? (res.coax_nr ?? 2) : (res.plate_nx ?? 2);
  const ny = isCoax ? (res.coax_nz ?? 2) : (res.plate_ny ?? 2);
  const vals: number[] = isCoax ? (res.coax_potential_v ?? []) : (res.plate_potential_v ?? []);
  const maxV = Math.max(1e-9, res.voltage_v ?? 1);
  const axL = x + 56, ayT = y + 34, aw = pw - 112, ah = ph - 66;
  const aspect = isCoax ? Math.max(0.5, Math.min(1.8, (res.coax_length_mm ?? 100) / Math.max(1e-6, (res.r_outer_mm ?? 8) - (res.r_inner_mm ?? 2)) * 0.55)) : Math.max(0.45, Math.min(1.8, (res.plate_width_mm ?? 40) / Math.max(1e-6, res.plate_separation_mm ?? 4)));
  let gw = aw, gh = aw / aspect;
  if (gh > ah) { gh = ah; gw = ah * aspect; }
  const gx = axL + (aw - gw) / 2, gy = ayT + (ah - gh) / 2;
  const cw = gw / nx, ch = gh / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = Math.max(0, Math.min(1, (vals[i + j * nx] ?? 0) / maxV));
    const [r, g, b] = heatColor(v);
    ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    ctx.fillRect(gx + i * cw, gy + (ny - 1 - j) * ch, cw + 0.6, ch + 0.6);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.2)"; ctx.lineWidth = 0.6;
  const stepI = Math.max(1, Math.round(nx / 16)), stepJ = Math.max(1, Math.round(ny / 11));
  for (let i = 0; i <= nx; i += stepI) { ctx.beginPath(); ctx.moveTo(gx + i * cw, gy); ctx.lineTo(gx + i * cw, gy + gh); ctx.stroke(); }
  for (let j = 0; j <= ny; j += stepJ) { ctx.beginPath(); ctx.moveTo(gx, gy + j * ch); ctx.lineTo(gx + gw, gy + j * ch); ctx.stroke(); }
  ctx.strokeStyle = "rgba(71,85,105,0.8)"; ctx.lineWidth = 1.2; ctx.strokeRect(gx, gy, gw, gh);
  const ci = Math.min(Math.max(0, nx - 3), Math.floor(frac * Math.max(1, nx - 2)));
  const cj = Math.min(Math.max(0, ny - 3), Math.floor(((frac * 2.3) % 1) * Math.max(1, ny - 2)));
  const dotX = gx + (ci + 1.5) * cw, dotY = gy + (ny - 1.5 - cj) * ch;
  // Moving probe: a clean round dot with a thin white halo (no square stencil box).
  ctx.save();
  ctx.beginPath(); ctx.arc(dotX, dotY, 5.0, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.fill();
  ctx.beginPath(); ctx.arc(dotX, dotY, 3.4, 0, Math.PI * 2); ctx.fillStyle = "#0f172a"; ctx.fill();
  ctx.restore();
  const xSpan = isCoax ? (res.coax_length_mm ?? 100) : (res.plate_width_mm ?? 40);
  const ySpan = isCoax ? ((res.r_outer_mm ?? 8) - (res.r_inner_mm ?? 2)) : (res.plate_separation_mm ?? 4);
  for (let i = 0; i <= 4; i++) {
    const xx = gx + gw * i / 4;
    drawStageMath(ctx, (xSpan * i / 4).toFixed(0), xx, gy + gh + 5, { size: F, color: T.muted, align: "center", baseline: "top" });
    const yy = gy + gh - gh * i / 4;
    drawStageMath(ctx, (ySpan * i / 4).toFixed(1), gx - 7, yy, { size: F, color: T.muted, align: "right", baseline: "middle" });
  }
  drawStageMath(ctx, isCoax ? "z\\,/\\,\\text{mm}" : "x\\,/\\,\\text{mm}", gx + gw / 2, y + ph - 8, { size: F, color: T.body, align: "center", baseline: "bottom" });
  ctx.save(); ctx.translate(x + 17, gy + gh / 2); ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, isCoax ? "r\\,/\\,\\text{mm}" : "y\\,/\\,\\text{mm}", 0, 0, { size: F, color: T.body, align: "center", baseline: "middle" }); ctx.restore();
  const lgX = gx + gw + 10, lgY = gy, lgW = 8, lgH = Math.min(gh, 90);
  for (let i = 0; i < 24; i++) {
    const [r, g, b] = heatColor(1 - i / 23);
    ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    ctx.fillRect(lgX, lgY + (lgH * i) / 24, lgW, lgH / 24 + 1);
  }
  ctx.strokeStyle = "rgba(71,85,105,0.6)"; ctx.lineWidth = 1; ctx.strokeRect(lgX, lgY, lgW, lgH);
  drawStageMath(ctx, `${(res.voltage_v ?? 0).toFixed(0)}\\,\\text{V}`, lgX + lgW + 4, lgY, { size: F, color: T.muted, align: "left", baseline: "middle" });
  drawStageMath(ctx, "0\\,\\text{V}", lgX + lgW + 4, lgY + lgH, { size: F, color: T.muted, align: "left", baseline: "middle" });
  ctx.restore();
}

export function drawThreeEmAdapter(ctx: CanvasRenderingContext2D, W: number, H: number, id: string, res: any, state: any, T: any): void {
  ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
  if (id === "dipole-field-lines") {
    renderEmPage(ctx, W, H, id, res, state, T);
  } else if (id === "capacitor-field-fd") {
    // Full-width 3-D capacitor; the potential heatmap is an inset inside the same figure.
    renderEmPage(ctx, W, H, id, res, state, T);
    drawCapacitorInset(ctx, W, H, res, state, T);
  } else {
    renderEmPage(ctx, W, H, id, res, state, T);
  }
  if (id === "image-charge-conductor") {
    const F = 11.5;
    const rows: Array<[string, string]> = [
      ["#dc2626", "\\text{实电荷 }+q\\ \\text{(正)}"],
      ["#2563eb", "\\text{镜像电荷 }-q\\ \\text{(负)}"],
      ["#94a3b8", "\\text{接地导体平面 }y=0"],
    ];
    rows.forEach(([c, txt], i) => {
      const ly = 24 + i * 26;
      ctx.save();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(22, ly, i === 2 ? 4.5 : 5.5, 0, Math.PI * 2); ctx.fill();
      if (i === 2) { ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
      drawStageMath(ctx, txt, 34, ly, { size: F, color: T.body, baseline: "middle" });
    });
  }
}

function drawCoilInset(ctx: CanvasRenderingContext2D, W: number, H: number, res: any, state: any, T: any) {
  const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
  const sol = state?.mode === "solenoid";
  const xs: number[] = (sol ? res.solenoid_axis_z_mm : res.loop_axis_z_mm) ?? [];
  const ys: number[] = ((sol ? res.solenoid_axis_bz_t : res.loop_axis_bz_t) ?? []).map((v: number) => v * 1e3);
  if (xs.length < 2) return;
  const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac), pScan = 2 * u - 1;
  const zNow = pScan * xs[xs.length - 1] * 0.92;
  let bNow = ys[0];
  for (let i = 1; i < xs.length; i++) if ((xs[i - 1] - zNow) * (xs[i] - zNow) <= 0) {
    const f = (zNow - xs[i - 1]) / Math.max(1e-12, xs[i] - xs[i - 1]);
    bNow = ys[i - 1] * (1 - f) + ys[i] * f; break;
  }
  const pw = Math.min(304, Math.max(256, W * 0.25)), ph = 192;
  const x = W - pw - 14, y = H - ph - 14;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 10); ctx.fill(); ctx.stroke();
  const bx = x + 52, by = y + 34, bw = pw - 70, bh = ph - 82;
  const zMin = xs[0], zMax = xs[xs.length - 1];
  let vMin = Math.min(0, ...ys), vMax = Math.max(0, ...ys);
  const padV = Math.max(0.05, (vMax - vMin) * 0.12); vMin -= padV; vMax += padV;
  const tx = (v: number) => bx + ((v - zMin) / Math.max(1e-9, zMax - zMin)) * bw;
  const ty = (v: number) => by + bh - ((v - vMin) / Math.max(1e-9, vMax - vMin)) * bh;
  ctx.fillStyle = T.ink; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.font = '600 13px "PhysSim Song", "PhysSim Kai", serif';
  ctx.fillText(sol ? "有限长螺线管轴线磁场" : "圆环轴线磁场", x + 12, y + 9);
  ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const yy = by + bh * i / 4, vv = vMax + (vMin - vMax) * i / 4;
    ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx + bw, yy); ctx.stroke();
    drawStageMath(ctx, vv.toFixed(1), bx - 7, yy, { size: 10.5, color: T.muted, align: "right", baseline: "middle" });
  }
  for (let i = 0; i <= 4; i++) {
    const xx = bx + bw * i / 4, zz = zMin + (zMax - zMin) * i / 4;
    ctx.beginPath(); ctx.moveTo(xx, by); ctx.lineTo(xx, by + bh); ctx.stroke();
    drawStageMath(ctx, zz.toFixed(1), xx, by + bh + 5, { size: 10.5, color: T.muted, align: "center", baseline: "top" });
  }
  ctx.strokeStyle = "rgba(100,116,139,0.7)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.stroke();
  const drawSeries = (arr: number[], color: string, lw: number, dash: number[], alpha: number) => {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.globalAlpha = alpha; ctx.setLineDash(dash);
    ctx.beginPath();
    arr.forEach((v, i) => { const px = tx(xs[i]), py = ty(v); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.stroke(); ctx.restore();
  };
  const cut = Math.max(1, Math.round(frac * (xs.length - 1)));
  if (!sol) {
    const ana = (res.loop_axis_analytic_t ?? []).map((v: number) => v * 1e3);
    drawSeries(ys, T.speed, 1.5, [], 0.24);
    drawSeries(ys.slice(0, cut + 1), T.speed, 2.2, [], 1);
    const px = tx(zNow);
    ctx.save(); ctx.strokeStyle = T.accent; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(px, by); ctx.lineTo(px, by + bh); ctx.stroke(); ctx.restore();
    dot(ctx, px, ty(bNow), 3.5, T.accent, "#fff");
    // compact inline legend
    ctx.font = '11px "PhysSim Song", "PhysSim Kai", serif';
    ctx.fillStyle = T.speed; ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillText("数值解", x + pw - 12, y + 10);
    ctx.fillStyle = T.external; ctx.fillText("解析解", x + pw - 68, y + 10);
    ctx.strokeStyle = T.external; ctx.lineWidth = 1.3; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x + pw - 120, y + 16); ctx.lineTo(x + pw - 103, y + 16); ctx.stroke(); ctx.setLineDash([]);
    if (ana.length === xs.length) drawSeries(ana, T.external, 1.3, [4, 3], 0.9);
  } else {
    drawSeries(ys, T.external, 1.7, [], 0.26);
    drawSeries(ys.slice(0, cut + 1), T.external, 2.1, [], 1);
    const px = tx(zNow);
    ctx.save(); ctx.strokeStyle = T.accent; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(px, by); ctx.lineTo(px, by + bh); ctx.stroke(); ctx.restore();
    dot(ctx, px, ty(bNow), 3.5, T.accent, "#fff");
  }
  drawStageMath(ctx, "z\\,/\\,\\text{mm}", bx + bw / 2, y + ph - 8, { size: 12, color: T.body, align: "center", baseline: "bottom" });
  ctx.save(); ctx.translate(x + 16, by + bh / 2); ctx.rotate(-Math.PI / 2);
  drawStageMath(ctx, "B_z\\,/\\,\\text{mT}", 0, 0, { size: 12, color: T.body, align: "center", baseline: "middle" });
  ctx.restore();
  ctx.restore();
}


