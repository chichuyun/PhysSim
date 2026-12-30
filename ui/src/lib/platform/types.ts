/**
 * Platform adapter contract.
 *
 * The shared interaction layer (components, routes, state) must only depend on
 * this interface. Direct use of Tauri APIs or browser-only globals outside
 * ui/src/lib/platform is forbidden and checked by scripts/ci.py.
 */

export type PlatformKind = "tauri" | "web";

export interface AirdropRequest {
  h0: number;
  vx0: number;
  vy0: number;
  k: number;
}

export interface Frame {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
}

export interface AirdropResult {
  dt: number;
  frames: Frame[];
  impact_time: number;
  impact_x: number;
  impact_speed: number;
  landing_angle_deg: number;
  max_speed: number;
  terminal_speed: number | null;
  vacuum_flight_time: number;
  vacuum_range: number;
  vacuum_path: [number, number][];
}

export class PlatformError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "PlatformError";
    this.code = code;
  }
}

export type ModelKind =
  | "airdrop"
  | "launch"
  | "rotation"
  | "assist"
  | "bounce"
  | "double_pendulum"
  | "driven_pendulum"
  | "inertial"
  | "variable_force"
  | "particle_system"
  | "rocket"
  | "kepler"
  | "mercury"
  | "brownian"
  | "tunneling"
  | "phase_shift"
  | "soliton"
  | "damped"
  | "lissajous"
  | "wave_fdtd"
  | "beats"
  | "coupled"
  | "guitar"
  | "large_pendulum"
  | "thermal"
  | "gas_diffusion"
  | "hard_sphere"
  | "otto"
  | "dsmc"
  | "carnot"
  | "equipartition"
  | "mfp"
  | "capacitor"
  | "dipole"
  | "droplet"
  | "image"
  | "mixed"
  | "coil"
  | "cyclotron"
  | "mirror"
  | "frame"
  | "eddy"
  | "multi"
  | "jones"
  | "diffraction"
  | "fresnel"
  | "white"
  | "thinfilm"
  | "newton"
  | "grating"
  | "fdtd"
  | "sech2"
  | "lensing"
  | "openq"
  | "lorentz"
  | "reldyn"
  | "blackbody"
  | "photoelectric"
  | "compton"
  | "bohr"
  | "debroglie"
  | "uncertainty"
  | "well"
  | "spin";

export interface PlatformAdapter {
  readonly kind: PlatformKind;
  /** Physics kernel entry point. Desktop uses the native Rust core; web uses WASM once shipped. */
  simulateAirdrop(req: AirdropRequest): Promise<AirdropResult>;
  /** Generic model dispatch used by the M1.2 instance views. */
  simulate(kind: ModelKind, params: Record<string, number>): Promise<unknown>;
  copyText(text: string): Promise<void>;
  setFullscreen(on: boolean): Promise<void>;
  /** Queries the current shell fullscreen state (used to toggle and to exit with Esc). */
  isFullscreen(): Promise<boolean>;
  log(level: "info" | "warn" | "error", message: string, data?: unknown): void;
  /** Benchmark hooks, implemented only by the desktop shell (no-op in browsers). */
  benchReady?(firstFrameMs: number): void;
  benchStats?(frames: number, elapsedMs: number): void;
  /** Physical window size in device pixels; unaffected by WebView zoom. */
  getWindowPhysicalSize?(): Promise<{ width: number; height: number }>;
  /** Native WebView2 zoom factor, so text and canvas stay vector-sharp. */
  setUiZoom?(scale: number): Promise<void>;
}
