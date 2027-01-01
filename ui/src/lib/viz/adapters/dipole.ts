import { runModel } from "../../models";
import type { DipoleResult } from "../../models/types";
import { sciLabel } from "../sci";
import { drawStageMath } from "../mathText";
import { revealSeries, revealScan } from "../chart";
import { dot, grid, plotBox, polyline, type ViewAdapter } from "../stage";
import { cam3, dot3, groundGrid3, line3 } from "./spin3d";

type DipoleExt = DipoleResult & { __p?: Record<string, number>; __multi?: boolean };
function ticks(lo: number, hi: number, n: number): string[] {
  return Array.from({ length: n + 1 }, (_, i) => niceTick(lo + ((hi - lo) * i) / n));
}
function niceTick(v: number): string {
  if (Math.abs(v) < 1e-12) return "0";
  return Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toPrecision(3)).toString();
}

const cache = new WeakMap<DipoleExt, { lines: Array<Array<[number, number, number]>>; charges: Array<{ x: number; y: number; z: number; q: number }> }>();
function randomCharges(np: number, nn: number) {
  const charges: Array<{ x: number; y: number; z: number; q: number }> = [];
  const total = np + nn;
  for (let k = 0; k < total; k++) {
    const a = k * 2.399963 + 0.4, r = 9 + 7 * Math.abs(Math.sin(k * 1.7 + 0.6));
    charges.push({ x: r * Math.cos(a), y: 7 * Math.sin(k * 2.1 + 0.3), z: r * Math.sin(a), q: k < np ? 1 : -1 });
  }
  return charges;
}
function traceChargeLines(charges: Array<{ x: number; y: number; z: number; q: number }>) {
  const lines: Array<Array<[number, number, number]>> = [];
  const eAt = (x: number, y: number, z: number) => {
    let ex = 0, ey = 0, ez = 0;
    for (const c of charges) {
      const dx = x - c.x, dy = y - c.y, dz = z - c.z;
      const r = Math.max(1e-6, Math.hypot(dx, dy, dz));
      const f = c.q / (r * r * r);
      ex += dx * f; ey += dy * f; ez += dz * f;
    }
    return [ex, ey, ez];
  };
  const seeds = 18;
  for (const c of charges) {
    if (c.q <= 0) continue;
    for (let k = 0; k < seeds; k++) {
      const t = (k + 0.5) / seeds, phi = Math.acos(1 - 2 * t), th = Math.PI * (1 + Math.sqrt(5)) * k;
      let x = c.x + 1.1 * Math.sin(phi) * Math.cos(th), y = c.y + 1.1 * Math.sin(phi) * Math.sin(th), z = c.z + 1.1 * Math.cos(phi);
      const line: Array<[number, number, number]> = [];
      for (let s = 0; s < 90; s++) {
        const [ex, ey, ez] = eAt(x, y, z), m = Math.hypot(ex, ey, ez);
        if (m < 1e-9) break;
        x += 0.75 * ex / m; y += 0.75 * ey / m; z += 0.75 * ez / m;
        if (Math.hypot(x, y, z) > 42) break;
        let hit = false;
        for (const q of charges) if (q.q < 0 && Math.hypot(x - q.x, y - q.y, z - q.z) < 1.1) { hit = true; break; }
        if (hit) break;
        line.push([x, y, z]);
      }
      if (line.length > 3) lines.push(line);
    }
  }
  return lines;
}
function dataFor(res: DipoleExt) {
  let d = cache.get(res);
  if (d) return d;
  const p = res.__p ?? {};
  const np = Math.max(1, Math.round(p.pos_count ?? 2)), nn = Math.max(1, Math.round(p.neg_count ?? 2));
  let lines: Array<Array<[number, number, number]>> = [];
  let charges: Array<{ x: number; y: number; z: number; q: number }> = [];
  if (res.__multi) {
    charges = randomCharges(np, nn);
    lines = traceChargeLines(charges);
  } else {
    const sep = res.separation_mm * 2.2;
    const maxX = 1;
    void maxX;
    charges = [{ x: 0, y: sep / 2, z: 0, q: res.charge_nc }, { x: 0, y: -sep / 2, z: 0, q: -res.charge_nc }];
  }
  d = { lines, charges }; cache.set(res, d); return d;
}
function eAlong(res: DipoleExt, u: [number, number, number], rmm: number): number {
  const qe = 1.602176634e-19;
  let charges: Array<{ x: number; y: number; z: number; q: number }>;
  if (res.__multi) {
    charges = dataFor(res).charges.map((c) => ({ x: c.x * 1e-3, y: c.y * 1e-3, z: c.z * 1e-3, q: c.q * res.charge_nc * qe }));
  } else {
    const a = res.separation_mm * 0.5e-3;
    charges = [{ x: 0, y: a, z: 0, q: res.charge_nc * qe }, { x: 0, y: -a, z: 0, q: -res.charge_nc * qe }];
  }
  const k = 8.9875517923e9;
  const x = rmm * u[0] * 1e-3, y = rmm * u[1] * 1e-3, z = rmm * u[2] * 1e-3;
  let ex = 0, ey = 0, ez = 0;
  for (const c of charges) {
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const rr = Math.max(1e-9, Math.hypot(dx, dy, dz));
    const f = k * c.q / (rr * rr * rr);
    ex += dx * f; ey += dy * f; ez += dz * f;
  }
  return Math.hypot(ex, ey, ez);
}

export const dipoleAdapter: ViewAdapter<DipoleExt> = {
  duration: 2.4, defaultMode: "dipole",
  modes: [{ id: "dipole", label: "电偶极子" }, { id: "multi", label: "多电荷随机" }],
  run: async (p) => {
    const r = await runModel("dipole", { charge_nc: p.charge_nc ?? 5, separation_mm: p.separation_mm ?? 4, n_lines: p.n_lines ?? 24, line_steps: p.line_steps ?? 600, gauss_samples: p.gauss_samples ?? 4096, sphere_r_mm: p.sphere_r_mm ?? 3, pos_count: p.pos_count ?? 2, neg_count: p.neg_count ?? 2 } as any);
    const out = r as DipoleExt;
    out.__p = { ...p };
    out.__multi = false;
    return out;
  },
  draw(ctx, W, H, res, state, T) {
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const p = res.__p ?? {};
    const isMulti = state.mode === "multi";
    const resMulti = isMulti ? ({ ...res, __multi: true, __p: p } as DipoleExt) : res;
    const data = dataFor(resMulti);
    const cam = cam3([20, 25, -95], [0, 0, 0], Math.min(W * 1.08, H * 1.55), W, H);
    groundGrid3(ctx, cam, -22, -40, 40, -25, 25, 8, 5);
    line3(ctx, cam, [-34, 0, 0], [34, 0, 0], "rgba(100,116,139,0.35)", 1.0);
    line3(ctx, cam, [0, -22, 0], [0, 22, 0], "rgba(100,116,139,0.35)", 1.0);

    const cols = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#17becf"];
    if (!isMulti) {
      const extra = [res];
      void extra;
      // Dipole field lines replicated around the dipole axis -> genuinely 3-D lines.
      const xp = Math.max(18, res.separation_mm * 6);
      const wx = (x: number) => (x / xp) * 28, wy = (y: number) => (y / xp) * 28;
      const planes = [0, Math.PI / 5, 2 * Math.PI / 5, 3 * Math.PI / 5, 4 * Math.PI / 5];
      const localLines: Array<Array<[number, number]>> = [];
      for (let k = 0; k < res.n_lines; k++) {
        const a = res.line_offsets[k], b = res.line_offsets[k + 1], pts: Array<[number, number]> = [];
        for (let i = a; i < b; i++) pts.push([res.line_x_mm[i], res.line_y_mm[i]]);
        if (pts.length > 2) localLines.push(pts);
      }
      for (let qz = 0; qz < planes.length; qz++) {
        const az = planes[qz], ca = Math.cos(az), sa = Math.sin(az);
        for (let k = 0; k < localLines.length; k++) {
          const pts = localLines[k].map(([x, y]) => cam([wx(x) * ca, wy(y), wx(x) * sa]) as [number, number]);
          polyline(ctx, pts, cols[(k + qz) % cols.length], qz === 0 ? 1.4 : 1.0, { alpha: qz === 0 ? 0.62 : 0.30 });
          if (qz === 0 && pts.length > 6) {
            const ph = (((state.frac * 1.6 + k / Math.max(1, localLines.length)) % 1) + 1) % 1;
            const head = Math.min(pts.length - 2, Math.floor(ph * (pts.length - 2)));
            dot(ctx, pts[head][0], pts[head][1], 3.0, cols[k % cols.length], T.paper);
          }
        }
      }
      const yq = wy(res.separation_mm / 2);
      dot3(ctx, cam, [0, yq, 0], 7.2, T.error, 15, T.paper);
      dot3(ctx, cam, [0, -yq, 0], 7.2, T.speed, 15, T.paper);
      const qp = cam([0, yq, 0]), qn = cam([0, -yq, 0]);
      drawStageMath(ctx, `+q=${res.charge_nc.toFixed(1)}\\,\\text{nC}`, qp[0] + 12, qp[1] - 6, { size: 13, color: T.error });
      drawStageMath(ctx, `-q=${(-res.charge_nc).toFixed(1)}\,\\text{nC}`, qn[0] + 12, qn[1] + 10, { size: 13, color: T.speed });
    } else {
      // Deterministic random charges with 3-D field lines and translucent Gaussian sphere.
      for (let k = 0; k < data.lines.length; k++) {
        const pts = data.lines[k].map((q) => cam(q));
        polyline(ctx, pts, cols[k % cols.length], 1.15, { alpha: 0.42 });
      }
      for (const c of data.charges) {
        dot3(ctx, cam, [c.x, c.y, c.z], 7.0, c.q > 0 ? T.error : T.speed, 14, T.paper);
      }
    }
    // Translucent Gaussian sphere, animated from small to its configured radius.
    const cx = p.sphere_cx_mm ?? 0, cy = p.sphere_cy_mm ?? 0, cz = p.sphere_cz_mm ?? 0;
    const Rtar = Math.max(0.5, p.sphere_r_mm ?? 3);
    const R = Rtar * (0.12 + 0.88 * Math.max(0, Math.min(1, state.frac)));
    const sc = isMulti ? 1 : Math.max(1, 28 / Math.max(18, res.separation_mm * 6)) * 2.2;
    const scc = isMulti ? 3.4 : sc;
    const spherePts = (lat: number, lon: number): [number, number, number] => [
      (cx + R * Math.cos(lat) * Math.cos(lon)) * scc,
      (cy + R * Math.sin(lat)) * scc,
      (cz + R * Math.cos(lat) * Math.sin(lon)) * scc,
    ];
    for (const lat of [-Math.PI / 3, -Math.PI / 6, 0, Math.PI / 6, Math.PI / 3]) {
      const ring: Array<[number, number]> = [];
      for (let a = 0; a <= 48; a++) ring.push(cam(spherePts(lat, (a / 48) * Math.PI * 2)));
      polyline(ctx, ring, T.energy, 1.0, { alpha: 0.20 });
    }
    for (let lon = 0; lon < Math.PI; lon += Math.PI / 4) {
      const ring: Array<[number, number]> = [];
      for (let a = 0; a <= 48; a++) ring.push(cam(spherePts(-Math.PI / 2 + (a / 48) * Math.PI * 2, lon)));
      polyline(ctx, ring, T.energy, 1.0, { alpha: 0.20 });
    }
    const cfg = cam([cx * scc, cy * scc + R * scc, cz * scc]);
    drawStageMath(ctx, `R=${RtoFixed(R)}\\,\\text{mm}`, cfg[0] + 6, cfg[1] - 8, { size: 12.5, color: T.energy });
    drawStageMath(ctx, isMulti ? "\\text{随机多电荷场线与高斯面}" : "\\text{电偶极子场线与高斯面}", 16, 18, { size: 13.5, color: T.body });

    // Mini flux chart at the right side of the 3D stage.
    const fb = { l: W - 258, t: H - 178, w: 234, h: 136 };
    const qe = Math.max(1e-12, res.expected_single_plus_vm);
    const rmax = res.scan_radii_mm[res.scan_radii_mm.length - 1];
    const fmax = Math.max(1.08, ...res.flux_plus_centered_vm.map((v) => v / qe), ...res.flux_origin_centered_vm.map((v) => v / qe));
    grid(ctx, { l: fb.l, t: fb.t, r: 0, b: 0, w: fb.w, h: fb.h }, T, 4, 3, ticks(0, rmax, 4), ticks(0, fmax, 3));
    const cut = Math.max(2, Math.floor(Math.max(0, Math.min(1, state.frac)) * (res.scan_radii_mm.length - 1)) + 1);
    const fpx = (r: number) => fb.l + (r / rmax) * fb.w, fpy = (v: number) => fb.t + (1 - (v / qe) / fmax) * fb.h;
    polyline(ctx, res.scan_radii_mm.slice(0, cut).map((r, i) => [fpx(r), fpy(res.flux_plus_centered_vm[i])]), T.speed, 1.8);
    polyline(ctx, res.scan_radii_mm.slice(0, cut).map((r, i) => [fpx(r), fpy(res.flux_origin_centered_vm[i])]), T.energy, 1.6);
    drawStageMath(ctx, "\\Phi_E/(q/\\epsilon_0)", fb.l + fb.w / 2, fb.t - 12, { size: 12, color: T.body, align: "center" });
    drawStageMath(ctx, "R\\,/\\,\\text{mm}", fb.l + fb.w / 2, fb.t + fb.h + 20, { size: 12, color: T.body, align: "center" });
  },
  charts(res, state, T) {
    const p = res.__p ?? {};
    const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
    const isMulti = state?.mode === "multi";
    const Rlist: number[] = res.scan_radii_mm ?? [];
    const half = Math.max(0.5, Number(res.separation_mm ?? p.separation_mm ?? 4)) / 2;
    const cx = Number(p.sphere_cx_mm ?? 0), cy = Number(p.sphere_cy_mm ?? 0), cz = Number(p.sphere_cz_mm ?? 0);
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
    const flux = Rlist.map(netAt);
    const qUnit = Math.max(1e-12, res.expected_single_plus_vm);
    const ref: number[] = (!isMulti && Array.isArray(res.flux_plus_centered_vm) && res.flux_plus_centered_vm.length === Rlist.length)
      ? res.flux_plus_centered_vm.map((v: number) => v / qUnit) : [];
    const targetR = Math.max(0.5, Number(p.sphere_r_mm ?? 3));
    const Rnow = targetR * (0.12 + 0.88 * frac);
    const fluxSeries: any[] = [
      { x: Rlist, y: flux, color: T.speed, width: 1.8, label: "当前球心" },
    ];
    if (ref.length) fluxSeries.push({ x: Rlist, y: ref, color: T.energy, width: 1.6, dash: true, label: "球心在 +q" });
    const yLo = Math.min(-0.15, ...flux, ...ref), yHi = Math.max(1.15, ...flux, ...ref);
    const fluxChart = {
      title: "高斯球净通量",
      hint: "随半径扫描",
      series: fluxSeries,
      opts: {
        xLabel: "R\\,/\\,\\text{mm}", yLabel: "\\Phi_E\\,/\\,(q/\\epsilon_0)",
        textSize: 15, pad: { l: 62, r: 12, t: 10, b: 42 },
        legend: true, legendPos: "tr" as const,
        xMin: 0, xMax: Rlist[Rlist.length - 1] ?? 1, yMin: yLo, yMax: yHi, markerX: Rnow,
      },
    };
    const th = (p.theta_deg ?? 35) * Math.PI / 180, ph = (p.phi_deg ?? 40) * Math.PI / 180;
    const dirs: Array<{ title: string; u: [number, number, number] }> = [
      { title: "沿 $x$ 轴 $|E|(r)$", u: [1, 0, 0] },
      { title: "沿 $z$ 轴 $|E|(r)$", u: [0, 0, 1] },
      { title: `任意方向 $\\theta=${(p.theta_deg ?? 35).toFixed(0)}^\\circ,\\varphi=${(p.phi_deg ?? 40).toFixed(0)}^\\circ$`, u: [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)] },
    ];
    const rmax = Rlist[Rlist.length - 1];
    const rs = Array.from({ length: 90 }, (_, i) => 0.4 + (rmax - 0.4) * i / 89);
    const idx = Math.max(1, Math.round(frac * 89) + 1);
    const rNow = rs[idx - 1];
    return [fluxChart, ...dirs.map((d) => ({
      title: d.title,
      hint: "沿极轴 $r$ 自原点向外扫描",
      series: revealSeries([{ x: rs, y: rs.map((r) => eAlong(res, d.u, r)), color: T.speed, width: 1.8 }], idx),
      opts: { xLabel: "r\\,/\\,\\text{mm}", yLabel: "|E|\\,/\\,(\\text{V/m})", textSize: 15, pad: { l: 70, r: 14, t: 10, b: 44 }, legend: false, logY: true, markerX: rNow },
    }))];
  },
  readouts(res, state) {
    const p = res.__p ?? {};
    const qe = res.charge_nc;
    const ESCALE = 1.602176634e-10; // display flux for charges counted in e
    const frac = Math.max(0, Math.min(1, state?.frac ?? 0));
    const Rtar = Math.max(0.5, p.sphere_r_mm ?? 3);
    const R = Rtar * (0.12 + 0.88 * frac);
    const cx = Number(p.sphere_cx_mm ?? 0), cy = Number(p.sphere_cy_mm ?? 0), cz = Number(p.sphere_cz_mm ?? 0);
    const isMulti = state?.mode === "multi";
    let net = 0;
    if (isMulti) {
      const NP = Math.max(1, Math.round(p.pos_count ?? 2)), NN = Math.max(1, Math.round(p.neg_count ?? 2));
      for (let k = 0; k < NP + NN; k++) {
        const a = k * 2.399963 + 0.4, rr = 4.6 + 3.0 * Math.abs(Math.sin(k * 1.7 + 0.6));
        const qx = rr * Math.cos(a), qy = 3.6 * Math.sin(k * 2.1 + 0.3), qz = rr * Math.sin(a);
        if (Math.hypot(qx - cx, qy - cy, qz - cz) <= R) net += k < NP ? 1 : -1;
      }
    } else {
      const half = Math.max(0.5, Number(res.separation_mm ?? p.separation_mm ?? 4)) / 2;
      if (Math.hypot(cx, cy - half, cz) <= R) net += 1;
      if (Math.hypot(cx, cy + half, cz) <= R) net -= 1;
    }
    return [
      { label: "当前高斯球净通量比", value: `${net >= 0 ? "+" : ""}${net}`, unit: isMulti ? "$e/\\epsilon_0$" : "$q/\\epsilon_0$", accent: true },
      { label: "当前高斯球半径 $R$", value: R.toFixed(2), unit: "mm" },
      { label: "高斯球球心 $(x_0,y_0,z_0)$", value: `(${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cz.toFixed(1)})`, unit: "mm" },
      { label: "理论单电荷通量 $q/\\epsilon_0$", value: sciLabel(res.expected_single_plus_vm * ESCALE, 2), unit: "V m" },
      { label: "电荷数 / 间距", value: `${qe.toFixed(0)} / ${res.separation_mm.toFixed(1)}`, unit: "e / mm" },
      { label: "多电荷正 / 负个数", value: `${p.pos_count ?? 2} / ${p.neg_count ?? 2}`, unit: "个" },
    ];
  },
  cursorLabel: (res, frac) => {
    const p = res.__p ?? {};
    const R = Math.max(0.5, p.sphere_r_mm ?? 3) * (0.12 + 0.88 * Math.max(0, Math.min(1, frac)));
    return `$R=${R.toFixed(2)}\\ \\text{mm}$`;
  },
};
function RtoFixed(v: number): string { return v.toFixed(2); }
