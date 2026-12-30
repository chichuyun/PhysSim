import * as THREE from "three";
import { renderThree } from "./threeStage";
import { spectralColor } from "./adapters/opticsVisuals";

export interface BohrThreeOpts {
  nmax: number;
  nFrom: number;
  nTo: number;
  wavelength_nm: number;
  tilt_deg: number;
  frac: number;
}

function labelSprite(text: string, color: string): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 160; c.height = 96;
  const g = c.getContext("2d")!;
  g.font = '700 58px "PhysSim Song", "PhysSim Kai", serif';
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "rgba(255,255,255,0.94)"; g.lineJoin = "round";
  g.strokeText(text, 80, 52); g.fillStyle = color; g.fillText(text, 80, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  sp.scale.set(3.6, 2.16, 1);
  sp.renderOrder = 30;
  return sp;
}

/** Genuine Three.js hydrogen atom: nucleus, tilted 3-D Bohr orbit planes, electron and emitted photon wave train. */
export function renderBohrThree(ctx: CanvasRenderingContext2D, W: number, H: number, o: BohrThreeOpts): void {
  const dist = 66;
  const tilt = Math.max(0, Math.min(80, o.tilt_deg));
  const az = 21 * Math.PI / 180;
  const el = (tilt * 0.7) * Math.PI / 180;
  const tgt: [number, number, number] = [2.6, 0, 0];
  const camPos: [number, number, number] = [
    tgt[0] + dist * Math.cos(el) * Math.sin(az),
    tgt[1] + dist * Math.sin(el),
    tgt[2] + dist * Math.cos(el) * Math.cos(az),
  ];
  const [cr, cg, cb] = spectralColor(o.wavelength_nm);
  const photonColor = new THREE.Color(cr / 255, cg / 255, cb / 255);
  renderThree(ctx, { w: W, h: H, pos: camPos, target: tgt, fov: 30, orbitKey: "bohr-hydrogen" }, (scene) => {
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.PointLight(0xffffff, 90, 120); key.position.set(18, 26, 34); scene.add(key);
    const fill = new THREE.PointLight(0x7dd3fc, 45, 120); fill.position.set(-24, -12, 22); scene.add(fill);
    const root = new THREE.Group();
    scene.add(root);
    const nmax = Math.max(1, Math.min(20, Math.round(o.nmax)));
    const nFrom = Math.max(1, Math.min(nmax, Math.round(o.nFrom)));
    const nTo = Math.max(1, Math.min(nmax, Math.round(o.nTo)));
    const rOf = (n: number) => 2.25 + 0.98 * n;
    // Nucleus: glowing red proton cluster.
    const nucMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.75, roughness: 0.28, metalness: 0.15 });
    const nucleus = new THREE.Mesh(new THREE.SphereGeometry(1.18, 26, 18), nucMat);
    root.add(nucleus);
    const nucGlow = new THREE.Mesh(new THREE.SphereGeometry(2.45, 22, 16), new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    root.add(nucGlow);
    const protons = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshStandardMaterial({ color: 0xfecaca, emissive: 0xfca5a5, emissiveIntensity: 0.6 }));
    protons.position.set(0.45, 0.5, 0.35); root.add(protons);

    // Orbit groups: tilted planes give the atom clear 3-D volume.
    const groups: THREE.Group[] = [];
    for (let n = 1; n <= nmax; n++) {
      const grp = new THREE.Group();
      grp.rotation.set(Math.PI / 2 + 0.30 * Math.sin(n * 1.37 + 0.4), n * 0.41, 0.22 * Math.sin(n * 0.83));
      const selected = n === nFrom || n === nTo;
      const color = n === nFrom ? 0x0284c7 : n === nTo ? 0xf97316 : 0x94a3b8;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: selected ? 0.95 : 0.22 });
      const rOrb = rOf(n);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rOrb, selected ? 0.085 : 0.045, 6, 84), mat);
      grp.add(ring);
      if (selected) {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(rOrb, 0.19, 6, 84), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
        grp.add(halo);
        const lab = labelSprite(n === nFrom ? `n=${n}` : `n=${n}`, n === nFrom ? "#0369a1" : "#c2410c");
        lab.position.set(rOrb + 1.5, 0.2, 0);
        grp.add(lab);
      }
      groups.push(grp);
      root.add(grp);
    }

    // Electron on the selected upper orbit.
    const gUp = groups[nFrom - 1];
    const rUp = rOf(nFrom);
    const ang = o.frac * Math.PI * 2 * 1.8 + 0.6;
    const eMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2, roughness: 0.2 });
    const electron = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 14), eMat);
    electron.position.set(rUp * Math.cos(ang), rUp * Math.sin(ang), 0);
    gUp.add(electron);
    const eGlow = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }));
    eGlow.position.copy(electron.position); gUp.add(eGlow);

    // Transition arrow: electron drops from upper orbit onto lower orbit.
    const gDn = groups[nTo - 1];
    const rDn = rOf(nTo);
    const aTrans = ang + 0.55;
    const pUp = new THREE.Vector3(rUp * Math.cos(aTrans), rUp * Math.sin(aTrans), 0).applyEuler(gUp.rotation);
    const pDn = new THREE.Vector3(rDn * Math.cos(aTrans), rDn * Math.sin(aTrans), 0).applyEuler(gDn.rotation);
    const dirT = pDn.clone().sub(pUp);
    const lenT = Math.max(0.2, dirT.length());
    dirT.normalize();
    const transMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const coneH = 0.85, shaftLen = Math.max(0.05, lenT - coneH);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, shaftLen, 10), transMat);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirT);
    shaft.position.copy(pUp).addScaledVector(dirT, shaftLen / 2);
    root.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.30, coneH, 12), transMat);
    tip.quaternion.copy(shaft.quaternion);
    tip.position.copy(pDn).addScaledVector(dirT, -coneH / 2);
    root.add(tip);

    // Emitted photon: a coloured 3-D wave train leaving the atom toward the right.
    const wavePts: THREE.Vector3[] = [];
    const x0 = Math.max(rUp, rDn) + 3.2;
    const midY = (pDn.y + pUp.y) * 0.5 + 0.8;
    for (let i = 0; i <= 56; i++) {
      const u = i / 56;
      // Taper the oscillation to zero at the train end so the arrow head joins the wave on-axis.
      const q = Math.max(0, Math.min(1, (u - 0.80) / 0.20));
      const taper = 1 - q * q;
      wavePts.push(new THREE.Vector3(x0 + u * 15, midY + Math.sin(u * Math.PI * 9 - o.frac * Math.PI * 8) * 1.25 * taper, Math.cos(u * Math.PI * 9 - o.frac * Math.PI * 8) * 0.5 * taper));
    }
    const curve = new THREE.CatmullRomCurve3(wavePts);
    const wave = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.15, 6, false), new THREE.MeshBasicMaterial({ color: photonColor, transparent: true, opacity: 0.95 }));
    root.add(wave);
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 12), new THREE.MeshBasicMaterial({ color: photonColor }));
    arrowTip.rotation.z = -Math.PI / 2;
    arrowTip.position.set(x0 + 15.55, midY, 0);
    root.add(arrowTip);
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 10), new THREE.MeshBasicMaterial({ color: photonColor, toneMapped: false }));
    const uP = (o.frac % 1 + 1) % 1;
    pulse.position.copy(curve.getPoint(uP));
    root.add(pulse);
  });
}
