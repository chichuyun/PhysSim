import { getPlatform } from "../platform";
import type { AirdropRequest, AirdropResult } from "../platform/types";
import type {
  AssistResult,
  CoilResult,
  DiffractionResult,
  CyclotronResult,
  CapacitorResult,
  CarnotResult,
  BeatsResult,
  BounceResult,
  BrownianResult,
  CoupledResult,
  DampedResult,
  DsmcResult,
  DoublePendulumResult,
  DipoleResult,
  DropletResult,
  DrivenPendulumResult,
  EquipartitionResult,
  EddyResult,
  FdtdResult,
  FrameResult,
  GasDiffusionResult,
  GratingResult,
  GuitarResult,
  HardSphereResult,
  ImageChargeResult,
  JonesResult,
  InertialResult,
  KeplerResult,
  LargePendulumResult,
  LissajousResult,
  MeanFreePathResult,
  MirrorResult,
  MixedBoundaryResult,
  MultiSlitResult,
  NewtonResult,
  MercuryResult,
  OttoResult,
  ParticleSystemResult,
  PhaseShiftResult,
  RocketResult,
  RotationResult,
  ThermalResult,
  ThinFilmResult,
  SolitonResult,
  TunnelingResult,
  VariableForceResult,
  WaveFdtdResult,
  WhiteLightResult,
  FresnelResult,
  Sech2Result,
  LensingResult,
  OpenQuantumResult,
  LorentzResult,
  RelDynamicsResult,
  BlackbodyResult,
  PhotoelectricResult,
  ComptonResult,
  BohrResult,
  DeBroglieResult,
  UncertaintyResult,
  WellTunnelResult,
  SpinResult,
} from "./types";

export interface ModelParamsMap {
  airdrop: AirdropRequest;
  launch: { v0: number; angle_deg: number; k: number };
  rotation: { inertia: number; m_drive: number; m_fric: number; t_drive: number; drag_b: number };
  assist: { v_inf_kms: number; b_au: number };
  bounce: { h0: number; vx0: number; restitution: number; k: number; tangential_loss: number };
  double_pendulum: { m1: number; m2: number; l1: number; l2: number; theta1_deg: number; theta2_deg: number; t_end: number };
  driven_pendulum: { f: number; gamma: number; wd: number; theta0_deg: number };
  inertial: { a_cart: number; omega: number; v0: number };
  variable_force: { mass: number; f0: number; k: number; v0: number; t_end: number };
  particle_system: { m1: number; m2: number; k: number; l0: number; v1_0: number; v2_0: number; f_ext: number; t_end: number };
  rocket: { m_dry: number; m_fuel: number; exhaust_speed: number; mass_flow: number };
  kepler: { a_au: number; e: number; power: number; steps_per_orbit: number; integrator?: number };
  mercury: { a_au: number; e: number; gr_on: number; gr_boost: number; orbits: number };
  brownian: { temp_k: number; radius_um: number; eta_mpa_s: number; particles: number; time_s: number; seed: number };
  tunneling: { v0_ev: number; width_nm: number; energy_ev: number; sigma_nm: number };
  phase_shift: { defocus_waves: number; bump_waves: number; bump_width: number; noise: number };
  soliton: { order: number; t0_ps: number; beta2_ps2_km: number; gamma_per_w_km: number; z_ld: number };
  damped: { omega0: number; zeta: number; x0: number; v0: number; t_end: number };
  lissajous: { fx: number; fy: number; phase_deg: number; amp_ratio: number; noise: number; duration: number };
  wave_fdtd: { amplitude: number; c: number; mode: number; traveling: number; cfl: number; rho: number; t_end: number };
  beats: { f1: number; beat_hz: number; harmonics: number; rolloff: number; even_gain: number; duration: number };
  coupled: { m: number; l: number; k: number; theta1_deg: number; theta2_deg: number; damping: number; t_end: number };
  guitar: { tension: number; mu: number; length: number; pluck: number; courant: number; n_cells: number };
  large_pendulum: { length: number; theta0_deg: number; t_end: number };
  coil: { current_a: number; loop_radius_mm: number; solenoid_length_mm: number; turns: number; axis_samples: number; grid_n: number };
  cyclotron: { field_t: number; v_perp_1e6: number; v_parallel_1e6: number; turns: number; steps_per_turn: number };
  mirror: { b0_t: number; mirror_ratio: number; length_mm: number; pitch_angle_deg: number; speed_1e5_m_s: number; duration_us: number; steps_per_gyro: number };
  frame: { field_t: number; side_mm: number; mass_kg: number; resistance_ohm: number; inductance_h: number; field_length_mm: number; speed_m_s: number; initial_offset_mm: number };
  eddy: { voltage_v: number; turns: number; resistance_ohm: number; inductance_h: number; gap_mm: number; sigma_ms_m: number; thickness_mm: number; frequency_hz: number };
  multi: { wavelength_nm:number;separation_um:number;slit_width_um:number;slits:number;angle_span_deg:number;samples:number };
  jones: { input_angle_deg:number;waveplate_retardance_deg:number;fast_axis_deg:number;analyzer_angle_deg:number;input_amplitude:number };
  diffraction: { wavelength_nm:number;slit_width_um:number;aperture_radius_um:number;polygon_sides:number;polygon_edge_um:number;angle_span_deg:number;samples:number };
  fresnel: { wavelength_nm:number;aperture_radius_mm:number;distance_m:number;scan_points:number };
  white: { film_thickness_nm:number;refractive_index:number;incidence_deg:number;grating_spacing_um:number;orders:number;samples:number };
  thinfilm: { wavelength_nm:number;n_substrate:number;n_high:number;n_low:number;high_thickness_nm:number;low_thickness_nm:number;pairs:number;incidence_deg:number };
  newton: { wavelength_nm:number;curvature_radius_mm:number;max_order:number;aperture_radius_mm:number;samples:number };
  grating: { wavelength_nm:number;period_um:number;slit_width_um:number;n_slits:number;order_max:number;angle_span_deg:number;samples:number };
  fdtd: { eps_r:number;n_cells:number;steps:number;pulse_width_cells:number };
  sech2: { energy_ev:number;barrier_ev:number;barrier_width_nm:number;packet_width_nm:number;x_span_nm:number;duration_fs:number };
  lensing: { impact_b:number;max_phi_deg:number;steps:number };
  openq: { t2_us:number;cycle_us:number;code_distance:number;physical_error:number;rounds:number };
  lorentz: { beta:number;proper_lifetime_us:number;lab_distance_m:number;rest_length_m:number;scan_points:number };
  reldyn: { rest_energy_mev:number;potential_kv:number;initial_kinetic_mev:number;length_m:number;steps:number };
  blackbody: { temperature_k:number;wavelength_max_nm:number;samples:number };
  photoelectric: { wavelength_nm:number;work_function_ev:number;voltage_v:number;intensity:number };
  compton: { energy_kev:number;angle_deg:number };
  bohr: { n_low:number;n_max:number };
  debroglie: { accelerating_voltage_v:number;crystal_spacing_nm:number;order_max:number;angle_span_deg:number;samples:number };
  uncertainty: { sigma_x_nm:number;lifetime_fs:number;samples:number };
  well: { well_width_nm:number;quantum_number:number;barrier_height_ev:number;barrier_width_nm:number;particle_energy_ev:number };
  spin: { analyzer_angle_deg:number;gradient_t_per_m:number;flight_length_m:number;speed_m_s:number;principal_n:number;orbital_l:number;magnetic_m:number };
  capacitor: { voltage_v: number; plate_separation_mm: number; plate_width_mm: number; r_inner_mm: number; r_outer_mm: number; coax_length_mm: number };
  dipole: { charge_nc: number; separation_mm: number; n_lines: number; line_steps: number; gauss_samples: number };
  droplet: { voltage_v: number; gap_mm: number; plate_length_mm: number; drift_mm: number; speed_m_s: number; radius_um: number; charge_fc: number };
  image: { charge_nc: number; height_mm: number; domain_mm: number; n_lines: number; line_steps: number; surface_points: number };
  mixed: { voltage_v: number; eps_lower: number; eps_upper: number; interface_fraction: number; walkers: number; max_steps: number; seed: number };
  thermal: { t_hot_k: number; h_hot: number; k_ins: number; ins_mm: number; h_cold: number; t_end: number };
  gas_diffusion: { temp_k: number; pressure_kpa: number; diameter_nm: number; particles: number; steps: number };
  hard_sphere: { temperature_k: number; packing_fraction: number; particles: number; collisions: number };
  otto: { p1_kpa: number; t1_k: number; t3_k: number; compression_ratio: number; gamma: number; samples: number };
  dsmc: { kn: number; mach: number; particles: number; temp_inf_k: number; steps: number };
  carnot: { t_hot_k: number; t_cold_k: number; volume_ratio: number; gamma: number; loss_fraction: number; samples: number };
  equipartition: { temp_k: number; dof: number; molecules: number; moles: number };
  mfp: { diameter_nm: number; pressure_kpa: number; temp_k: number; molar_mass_g: number; samples: number };
}

export interface ModelResultMap {
  airdrop: AirdropResult;
  launch: AirdropResult;
  rotation: RotationResult;
  assist: AssistResult;
  bounce: BounceResult;
  double_pendulum: DoublePendulumResult;
  driven_pendulum: DrivenPendulumResult;
  inertial: InertialResult;
  variable_force: VariableForceResult;
  particle_system: ParticleSystemResult;
  rocket: RocketResult;
  kepler: KeplerResult;
  mercury: MercuryResult;
  brownian: BrownianResult;
  tunneling: TunnelingResult;
  phase_shift: PhaseShiftResult;
  soliton: SolitonResult;
  damped: DampedResult;
  lissajous: LissajousResult;
  wave_fdtd: WaveFdtdResult;
  beats: BeatsResult;
  coupled: CoupledResult;
  guitar: GuitarResult;
  large_pendulum: LargePendulumResult;
  coil: CoilResult;
  cyclotron: CyclotronResult;
  mirror: MirrorResult;
  frame: FrameResult;
  eddy: EddyResult;
  multi: MultiSlitResult;
  jones: JonesResult;
  diffraction: DiffractionResult;
  fresnel: FresnelResult;
  white: WhiteLightResult;
  thinfilm: ThinFilmResult;
  newton: NewtonResult;
  grating: GratingResult;
  fdtd: FdtdResult;
  sech2: Sech2Result;
  lensing: LensingResult;
  openq: OpenQuantumResult;
  lorentz: LorentzResult;
  reldyn: RelDynamicsResult;
  blackbody: BlackbodyResult;
  photoelectric: PhotoelectricResult;
  compton: ComptonResult;
  bohr: BohrResult;
  debroglie: DeBroglieResult;
  uncertainty: UncertaintyResult;
  well: WellTunnelResult;
  spin: SpinResult;
  capacitor: CapacitorResult;
  dipole: DipoleResult;
  droplet: DropletResult;
  image: ImageChargeResult;
  mixed: MixedBoundaryResult;
  thermal: ThermalResult;
  gas_diffusion: GasDiffusionResult;
  hard_sphere: HardSphereResult;
  otto: OttoResult;
  dsmc: DsmcResult;
  carnot: CarnotResult;
  equipartition: EquipartitionResult;
  mfp: MeanFreePathResult;
}

export type ModelKind = keyof ModelParamsMap;

export async function runModel<K extends ModelKind>(
  kind: K,
  params: ModelParamsMap[K],
): Promise<ModelResultMap[K]> {
  const result = await getPlatform().simulate(kind, params as unknown as Record<string, number>);
  return result as ModelResultMap[K];
}
