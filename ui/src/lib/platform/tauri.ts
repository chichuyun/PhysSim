import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AirdropRequest, AirdropResult, ModelKind, PlatformAdapter } from "./types";

const COMMANDS: Record<ModelKind, string> = {
  airdrop: "run_simulation",
  launch: "run_launch",
  rotation: "run_rotation",
  assist: "run_gravity_assist",
  bounce: "run_bounce",
  double_pendulum: "run_double_pendulum",
  driven_pendulum: "run_driven_pendulum",
  inertial: "run_inertial",
  variable_force: "run_variable_force",
  particle_system: "run_particle_system",
  rocket: "run_rocket",
  kepler: "run_kepler",
  mercury: "run_mercury",
  brownian: "run_brownian",
  tunneling: "run_tunneling",
  phase_shift: "run_phase_shift",
  soliton: "run_soliton",
  damped: "run_damped_oscillator",
  lissajous: "run_lissajous",
  wave_fdtd: "run_wave_fdtd",
  beats: "run_beats",
  coupled: "run_coupled_pendulums",
  guitar: "run_guitar_string",
  large_pendulum: "run_large_pendulum",
  thermal: "run_thermal_protection",
  gas_diffusion: "run_gas_diffusion",
  hard_sphere: "run_hard_sphere",
  otto: "run_otto_cycle",
  dsmc: "run_dsmc",
  carnot: "run_carnot_cycle",
  equipartition: "run_equipartition",
  mfp: "run_mean_free_path",
  capacitor: "run_capacitor_field",
  dipole: "run_dipole_field",
  droplet: "run_charged_droplet",
  image: "run_image_charge",
  mixed: "run_mixed_boundary",
  coil: "run_magnetic_coil",
  cyclotron: "run_cyclotron",
  mirror: "run_magnetic_mirror",
  frame: "run_frame_braking",
  eddy: "run_eddy_current",
  multi: "run_multi_slit",
  jones: "run_jones",
  diffraction: "run_diffraction",
  fresnel: "run_fresnel",
  white: "run_white_light",
  thinfilm: "run_thin_film",
  newton: "run_newton_rings",
  grating: "run_grating",
  fdtd: "run_fdtd",
  sech2: "run_sech2_tunneling",
  lensing: "run_lensing",
  openq: "run_open_quantum",
  lorentz: "run_lorentz",
  reldyn: "run_rel_dynamics",
  blackbody: "run_blackbody",
  photoelectric: "run_photoelectric",
  compton: "run_compton",
  bohr: "run_bohr",
  debroglie: "run_debroglie",
  uncertainty: "run_uncertainty",
  well: "run_well_tunneling",
  spin: "run_spin",
};

export function createTauriAdapter(): PlatformAdapter {
  return {
    kind: "tauri",
    simulateAirdrop(req: AirdropRequest): Promise<AirdropResult> {
      return invoke<AirdropResult>("run_simulation", { req });
    },
    simulate(kind: ModelKind, params: Record<string, number>): Promise<unknown> {
      return invoke<unknown>(COMMANDS[kind], { req: params });
    },
    async copyText(text: string): Promise<void> {
      await navigator.clipboard.writeText(text);
    },
    async setFullscreen(on: boolean): Promise<void> {
      await getCurrentWindow().setFullscreen(on);
    },
    async isFullscreen(): Promise<boolean> {
      return await getCurrentWindow().isFullscreen();
    },
    async getWindowPhysicalSize(): Promise<{ width: number; height: number }> {
      const size = await getCurrentWindow().innerSize();
      return { width: size.width, height: size.height };
    },
    async setUiZoom(scale: number): Promise<void> {
      await invoke("set_ui_zoom", { scale });
    },
    log(level, message, data) {
      const line = `[physsim:${level}] ${message}`;
      if (data === undefined) console[level](line);
      else console[level](line, data);
    },
    benchReady(firstFrameMs: number) {
      void invoke("report_ready", { firstFrameMs }).catch(() => undefined);
    },
    benchStats(frames: number, elapsedMs: number) {
      void invoke("report_stats", { frames, elapsedMs }).catch(() => undefined);
    },
  };
}
