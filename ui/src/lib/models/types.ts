export interface BrownianResult {
  d_theory: number;
  d_fit: number;
  r2: number;
  dt: number;
  msd_times: number[];
  msd_m2: number[];
  trace_um: number[];
  trace_particles: number;
  trace_points: number;
  hist_centers_um: number[];
  hist_pdf_per_um: number[];
  gauss_pdf_per_um: number[];
  sigma_axis_um: number;
  scan_radius_um: number[];
  scan_d_um2_s: number[];
}

export interface TunnelingResult {
  t_at_e0: number;
  t_weighted: number;
  t_cn: number;
  norm_error: number;
  x_min: number;
  x_max: number;
  grid_n: number;
  barrier_half_nm: number;
  frame_times_fs: number[];
  frames: number[];
  p_left: number[];
  p_barrier: number[];
  p_right: number[];
  te_energy_ev: number[];
  te_log10: number[];
}

export interface PhaseShiftResult {
  n: number;
  fringe_frames: number[];
  wrapped: number[];
  unwrapped: number[];
  truth_aligned: number[];
  profile_truth: number[];
  profile_retrieved: number[];
  error_rms: number;
  error_max: number;
  scan_noise: number[];
  scan_rmse: number[];
}

export interface SolitonResult {
  l_d_km: number;
  z_end_km: number;
  p_soliton_w: number;
  peak_init_w: number;
  peak_final_w: number;
  energy_init: number;
  energy_final: number;
  energy_rel_err: number;
  map_z_ld: number[];
  map_t_ps: number[];
  map_power: number[];
  profile_t_ps: number[];
  profile_init: number[];
  profile_final: number[];
  peak_z_ld: number[];
  peak_power: number[];
}


// ---- Chapter 1 (M1.3) result shapes; field names mirror the Rust Tauri DTOs ----

export interface RotationResult {
  t: number[];
  omega: number[];
  theta: number[];
  alpha: number[];
  ek: number[];
  p_drive: number[];
  t_stop: number;
  omega_max: number;
  theta_total: number;
  work_drive: number;
  work_friction: number;
  energy_final: number;
  dt: number;
  t_drive: number;
}

export interface BounceResult {
  t: number[];
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  bounce_t: number[];
  bounce_x: number[];
  bounce_vy_in: number[];
  bounce_vy_out: number[];
  bounce_heights: number[];
  n_bounces: number;
  flight_time: number;
  range: number;
  energy0: number;
  energy_end: number;
  dt: number;
  k: number;
}

export interface DoublePendulumResult {
  t: number[];
  theta1: number[];
  theta2: number[];
  omega1: number[];
  omega2: number[];
  lambda: number;
  lambda_t: number[];
  lambda_series: number[];
  divergence_log10: number[];
  divergence_t: number[];
  energy0: number;
  energy_rel_max: number;
  energy_rel_end: number;
  dt: number;
  t_end: number;
  l1: number;
  l2: number;
  /** True neighbouring trajectory used only for the visual twin overlay. */
  twin_theta1?: number[];
  twin_theta2?: number[];
  twin_delta_rad?: number;
}

export interface DrivenPendulumResult {
  t: number[];
  theta: number[];
  t_end: number;
  lambda: number;
  poincare_theta: number[];
  poincare_omega: number[];
  poincare_periods: number;
  bif_f: number[];
  bif_theta: number[];
  bif_samples: number;
  lyap_f: number[];
  lyap_lambda: number[];
  spec_freq: number[];
  spec_db: number[];
  period: number;
  max_theta: number;
}

export interface InertialResult {
  t: number[];
  cart_x: number[];
  cart_theta: number[];
  theta_eq: number;
  turntable_ax: number[];
  turntable_ay: number[];
  rot_x: number[];
  rot_y: number[];
  t_end: number;
  pend_len: number;
  puck_r0: number;
  omega: number;
  a_cart: number;
  v0: number;
  coriolis_drift_deg: number;
}

export interface VariableForceResult {
  t: number[];
  x: number[];
  v: number[];
  force: number[];
  power: number[];
  work: number[];
  ke: number[];
  work_end: number;
  ke_end: number;
  work_residual: number;
  p_max: number;
  p_min: number;
  x_max: number;
  v_max: number;
  dt: number;
}

export interface ParticleSystemResult {
  t: number[];
  x1: number[];
  x2: number[];
  v1: number[];
  v2: number[];
  x_cm: number[];
  v_cm: number[];
  k_cm: number[];
  k_rel: number[];
  k_total: number[];
  pe_spring: number[];
  e_total: number[];
  work_ext: number[];
  stretch: number[];
  k_verlet: number;
  total_energy_change: number;
  work_ext_end: number;
  com_accel: number;
  t_end: number;
}

export interface RocketResult {
  t: number[];
  v: number[];
  h: number[];
  m: number[];
  a: number[];
  t_burn: number;
  t_apogee: number;
  v_burn: number;
  h_burn: number;
  delta_v_ideal: number;
  gravity_loss: number;
  apogee: number;
  max_accel: number;
  mass_ratio: number;
  thrust: number;
  weight_burn_start: number;
}

export interface KeplerResult {
  x: number[];
  y: number[];
  t: number[];
  energy_rel: number[];
  r: number[];
  precession_deg_per_orbit: number;
  precession_rad_per_orbit: number;
  perihelion_theta: number[];
  orbits: number;
  steps_per_orbit: number;
  dt_yr: number;
  energy_rel_max: number;
  r_min: number;
  r_max: number;
  v_p: number;
  period_kepler: number;
  perihelion_count: number;
}

export interface MercuryResult {
  x: number[];
  y: number[];
  perihelion_theta: number[];
  precession_arcsec_per_orbit: number;
  precession_arcsec_per_century: number;
  analytic_arcsec_per_century_gr1: number;
  t_orbit_yr: number;
  orbits_per_century: number;
  orbit_count: number;
  r_p_au: number;
  r_a_au: number;
  boost: number;
  gr_on: boolean;
}

export interface AssistResult {
  t: number[];
  sc_x: number[];
  sc_y: number[];
  planet_x: number[];
  planet_y: number[];
  orbit_radius: number;
  v_inf_in_kms: number;
  v_inf_out_kms: number;
  deflection_deg: number;
  patched_deflection_deg: number;
  v_helio_in_kms: number;
  v_helio_out_kms: number;
  delta_v_helio_kms: number;
  delta_energy_mj_kg: number;
  closest_approach_au: number;
  b_au: number;
  t_end_yr: number;
  v_planet_kms: number;
  escaped: boolean;
}

// ---- Chapter 2 (M2.1) result shapes; field names mirror the Rust DTOs ----

export interface DampedResult {
  t: number[];
  x: number[];
  v: number[];
  energy: number[];
  ediss: number[];
  energy0: number;
  energy_rel_max: number;
  period_undamped: number;
  period_damped: number | null;
  exact_max_err: number;
  dt: number;
  t_end: number;
  omega0: number;
  zeta: number;
}

export interface LissajousResult {
  t: number[];
  x: number[];
  y: number[];
  fx_est: number;
  fy_est: number;
  fx_error: number;
  fy_error: number;
  ratio_x: number;
  ratio_y: number;
  ratio_mismatch: number;
  snr_x_db: number;
  snr_y_db: number;
  spec_freq: number[];
  spec_x: number[];
  spec_y: number[];
  phase_deg: number;
  amp_ratio: number;
  noise: number;
  duration: number;
}

export interface WaveFdtdResult {
  n: number;
  length: number;
  frequency: number;
  period: number;
  c: number;
  mode: number;
  cfl: number;
  rho: number;
  t_end: number;
  dt: number;
  frame_times: number[];
  frames: number[];
  probe_t: number[];
  probe_u: number[];
  energy_t: number[];
  energy_density: number[];
  traveling_theory_density: number;
  expected_density: number;
  density_ratio: number;
  energy_rel_drift: number;
  max_abs_u: number;
}

export interface BeatsResult {
  t: number[];
  wave: number[];
  envelope: number[];
  spec_freq: number[];
  spec_mag: number[];
  beat_hz: number;
  beat_period: number;
  peak1_hz: number;
  peak2_hz: number;
  beat_measured_hz: number;
  beat_error_hz: number;
  rms: number;
  peak_amplitude: number;
  spectral_centroid_hz: number;
  parseval_rel_error: number;
  harmonics: number;
  rolloff: number;
  even_gain: number;
  duration: number;
  sample_rate: number;
  nfft: number;
  resolved: boolean;
}

export interface CoupledResult {
  t: number[];
  theta1: number[];
  theta2: number[];
  omega1: number[];
  omega2: number[];
  e1: number[];
  e2: number[];
  e_spring: number[];
  e_total: number[];
  e_diss: number[];
  omega_sym: number;
  omega_anti: number;
  beat_period: number;
  e0: number;
  energy_rel_max: number;
  max_e2_fraction: number;
  theta1_0: number;
  theta2_0: number;
  m: number;
  l: number;
  k: number;
  damping: number;
  t_end: number;
  dt: number;
}

export interface GuitarResult {
  frame_times: number[];
  frames: number[];
  initial_profile: number[];
  probe_t: number[];
  probe_u: number[];
  energy_t: number[];
  energy: number[];
  f_target: number;
  f_fund_num: number;
  f_est: number;
  pitch_theory_cents: number;
  pitch_error_cents: number;
  energy_rel_max: number;
  courant: number;
  c: number;
  dt: number;
  t_end: number;
  n_cells: number;
  disp_n: number[];
  disp_cents: number[];
  spectrum_freq: number[];
  spectrum_mag: number[];
}

export interface LargePendulumResult {
  t: number[];
  theta: number[];
  omega: number[];
  energy_norm: number[];
  theta0: number;
  length: number;
  g: number;
  period_small: number;
  period_elliptic: number;
  period_series: number;
  period_num: number;
  ratio_num: number;
  ratio_elliptic: number;
  energy0: number;
  energy_rel_max: number;
  theta_max: number;
  dt: number;
  t_end: number;
}

export interface ThermalResult {
  frame_times: number[]; frames: number[]; x_mm: number[]; layer_bounds_mm: number[];
  front_temp_k: number[]; back_temp_k: number[]; heat_flux_hot: number[];
  steady_resistance_m2k_w: number; steady_heat_flux_w_m2: number; back_rise_time_s: number | null;
  max_back_k: number; dt: number; n_cells: number; t_end: number;
}
export interface GasDiffusionResult {
  d_theory: number; d_fit: number; rel_error: number; r2: number; lambda_m: number; vbar_m_s: number; tau_s: number; t_end_s: number;
  msd_times_s: number[]; msd_m2: number[]; theory_msd_m2: number[]; hist_centers_um: number[];
  hist_pdf_per_um: number[]; gauss_pdf_per_um: number[]; traj_x_um: number[]; traj_y_um: number[];
  traj_particles: number; traj_points: number; particles: number; steps: number;
}
export interface HardSphereResult {
  temperature_k: number; packing_fraction: number; particles: number; collisions: number;
  box_length_m: number; disk_diameter_m: number; mass_kg: number; temp_measured_k: number; temp_rel_error: number;
  pressure_measured_pa: number; pressure_ideal_pa: number; pressure_ratio: number; elapsed_s: number;
  frame_times: number[]; frames: number[]; frame_temperature_k: number[]; speed_bins_m_s: number[];
  speed_hist_pdf: number[]; speed_theory_pdf: number[]; mean_speed_mc_m_s: number; mean_speed_theory_m_s: number;
}
export interface OttoResult {
  state_v: number[]; state_p: number[]; state_t: number[]; pv_v: number[]; pv_p: number[]; ts_s: number[]; ts_t: number[];
  stroke_len: number; samples: number; work_compression: number; work_expansion: number; net_work_numeric: number;
  net_work_analytic: number; work_rel_error: number; q_in: number; q_out: number; efficiency_numeric: number;
  efficiency_analytic: number; entropy_cycle_sum: number; cv_molar: number; p1_kpa: number; t1_k: number;
  t3_k: number; compression_ratio: number; gamma: number;
}
export interface DsmcResult {
  kn: number; mach: number; particles: number; steps: number; temp_inf_k: number; dt_s: number; lambda_m: number;
  vbar_m_s: number; sound_speed_m_s: number; inflow_speed_m_s: number; collision_rate_s: number;
  realized_collision_rate_s: number; collisions: number;
  domain_lx_m: number; domain_ly_m: number; obstacle_center_x_m: number; obstacle_radius_m: number;
  frame_times_s: number[]; frames_pos: number[]; frames_speed: number[]; frame_temp_k: number[]; sample_times_s: number[];
  sample_temp_k: number[]; speed_bins_m_s: number[]; speed_hist_pdf: number[]; temp_measured_k: number;
  temp_rel_error: number; mean_vx_m_s: number; mean_vy_m_s: number;
}
export interface CarnotResult {
  pv_v: number[]; pv_p: number[]; ts_s: number[]; ts_t: number[]; state_v: number[]; state_p: number[]; state_t: number[];
  stroke_len: number; samples: number; t_hot_k: number; t_cold_k: number; volume_ratio: number; gamma: number;
  loss_fraction: number; q_hot_j: number; q_cold_j: number; work_j: number;
  work_input_refrigerator_j: number; q_cold_refrigerator_j: number; q_hot_refrigerator_j: number;
  entropy_generation_refrigerator_j_k: number; work_reversible_j: number;
  work_numeric_reversible_j: number; work_rel_error: number; efficiency: number; efficiency_carnot: number;
  cop_cooling_rev: number; cop_heating_rev: number; cop_cooling: number; cop_heating: number; entropy_generation_j_k: number;
}
export interface EquipartitionResult {
  temp_k: number; dof: number; molecules: number; moles: number; mean_energy_kt_theory: number; mean_energy_kt_mc: number;
  mean_rel_error: number; variance_kt_theory: number; variance_kt_mc: number; energy_bins_kt: number[]; pdf_mc: number[];
  pdf_theory: number[]; running_n: number[]; running_mean_kt: number[]; cv_molar: number; cp_molar: number; gamma: number;
  cv_mc_molar: number; u_molar_j: number; u_total_j: number;
}
export interface MeanFreePathResult {
  diameter_nm: number; pressure_kpa: number; temp_k: number; molar_mass_g: number; samples: number; number_density_m3: number;
  sigma_m2: number; vbar_m_s: number; gbar_m_s: number; collision_frequency_s: number; mean_free_path_m: number;
  mean_free_time_s: number; gbar_mc_m_s: number; g_rel_error: number; lambda_mc_m: number; lambda_rel_error: number;
  bins_m_s: number[]; rel_pdf_mc: number[]; rel_pdf_theory: number[]; scan_p_kpa: number[]; scan_lambda_m: number[];
}

export interface CapacitorResult {
  voltage_v: number; plate_separation_mm: number; plate_width_mm: number; r_inner_mm: number; r_outer_mm: number; coax_length_mm: number;
  plate_nx: number; plate_ny: number; plate_x_mm: number[]; plate_y_mm: number[]; plate_potential_v: number[];
  plate_cap_pf_per_m: number; plate_cap_analytic_pf_per_m: number; plate_rel_error: number; plate_energy_j_per_m: number;
  plate_sor_iterations: number; plate_residual_v: number;
  coax_nr: number; coax_nz: number; coax_r_mm: number[]; coax_z_mm: number[]; coax_potential_v: number[];
  coax_cap_pf_per_m: number; coax_cap_analytic_pf_per_m: number; coax_rel_error: number; coax_energy_j_per_m: number;
  coax_sor_iterations: number; coax_residual_v: number; coax_mid_r_mm: number[]; coax_mid_e_r_v_m: number[]; coax_mid_e_analytic_v_m: number[];
}
export interface DipoleResult {
  charge_nc: number; separation_mm: number; n_lines: number; line_steps: number; gauss_samples: number;
  line_x_mm: number[]; line_y_mm: number[]; line_offsets: number[];
  scan_radii_mm: number[]; flux_plus_centered_vm: number[]; flux_origin_centered_vm: number[]; expected_plus_centered_vm: number[];
  expected_origin_centered_vm: number[]; single_plus_flux_vm: number; single_origin_flux_vm: number; expected_single_plus_vm: number;
}
export interface DropletResult {
  voltage_v: number; gap_mm: number; plate_length_mm: number; drift_mm: number; speed_m_s: number; radius_um: number; charge_fc: number;
  mass_kg: number; field_v_m: number; electric_force_n: number; gravity_n: number; accel_m_s2: number; neutralizing_voltage_v: number;
  time_s: number[]; x_mm: number[]; y_mm: number[]; hits_plate: boolean; hit_side: number; hit_x_mm: number | null;
  exit_time_s: number; exit_y_mm: number; exit_vy_m_s: number; screen_y_mm: number | null; total_time_s: number;
}
export interface ImageChargeResult {
  charge_nc: number; height_mm: number; domain_mm: number; n_lines: number; line_steps: number; surface_points: number;
  line_x_mm: number[]; line_y_mm: number[]; line_offsets: number[]; surface_x_mm: number[]; surface_sigma_nc_m2: number[];
  axis_y_mm: number[]; axis_potential_v: number[]; image_force_n: number; induced_charge_disk_nc: number;
  expected_total_image_charge_nc: number; boundary_plane_max_abs_v: number;
}
export interface MixedBoundaryResult {
  voltage_v: number; eps_lower: number; eps_upper: number; interface_fraction: number; interface_y_mm: number;
  walkers: number; max_steps: number; probe_y_mm: number[]; probe_phi_mc_v: number[]; probe_phi_analytic_v: number[];
  probe_phi_fd_v: number[]; probe_std_error_v: number[]; interface_phi_mc_v: number; interface_phi_analytic_v: number;
  interface_phi_fd_v: number; rmse_mc_v: number; max_abs_error_mc_v: number; truncated_walkers: number;
  grid_nx: number; grid_ny: number; grid_x_mm: number[]; grid_y_mm: number[]; phi_grid_v: number[];
  fd_iterations: number; fd_residual_v: number; walk_x_mm: number[]; walk_y_mm: number[]; walk_offsets: number[];
  capacitance_area_nf_m2: number; e_lower_v_m: number; e_upper_v_m: number;
}
export interface CoilResult {
  current_a: number; loop_radius_mm: number; solenoid_length_mm: number; turns: number; axis_samples: number; grid_n: number;
  loop_center_bz_t: number; loop_center_analytic_t: number; loop_center_quadrature_rel_error: number;
  loop_axis_z_mm: number[]; loop_axis_bz_t: number[]; loop_axis_analytic_t: number[]; solenoid_center_bz_t: number;
  solenoid_ideal_bz_t: number; solenoid_axis_z_mm: number[]; solenoid_axis_bz_t: number[]; grid_x_mm: number[]; grid_z_mm: number[];
  loop_bmag_t: number[]; solenoid_bmag_t: number[]; solenoid_bz_t: number[];
}
export interface CyclotronResult {
  field_t: number; v_perp_m_s: number; v_parallel_m_s: number; turns: number; steps_per_turn: number; mass_kg: number; charge_c: number;
  omega_rad_s: number; period_s: number; period_ns: number; radius_mm: number; pitch_mm: number; energy_ev: number; energy_drift_rel: number;
  time_ns: number[]; x_mm: number[]; y_mm: number[]; z_mm: number[]; scan_v_perp_m_s: number[]; scan_radius_mm: number[]; scan_period_ns: number[];
}
export interface MirrorResult {
  b0_t: number; mirror_ratio: number; length_mm: number; pitch_angle_deg: number; speed_m_s: number; duration_us: number; steps_per_gyro: number; steps: number;
  loss_cone_angle_deg: number; trapped: boolean; mirror_z_analytic_mm: number; mirror_z_mm: number; mirror_field_actual_t: number;
  mu_initial_j_t: number; mu_drift_rel: number; energy_drift_rel: number; gyro_radius_center_mm: number;
  time_us: number[]; x_mm: number[]; y_mm: number[]; z_mm: number[];
}
export interface FrameResult {
  field_t: number; side_mm: number; mass_kg: number; resistance_ohm: number; inductance_h: number; field_length_mm: number; speed_m_s: number;
  initial_offset_mm: number; duration_s: number; steps: number; time_s: number[]; x_mm: number[]; velocity_m_s: number[]; current_a: number[];
  force_n: number[]; flux_wb: number[]; exited_field: boolean; stopped: boolean; final_x_mm: number; final_v_m_s: number; max_force_n: number;
  peak_current_a: number; kinetic_initial_j: number; kinetic_final_j: number; magnetic_final_j: number; dissipated_j: number; energy_balance_rel_error: number;
}
export interface EddyResult {
  voltage_v: number; turns: number; resistance_ohm: number; inductance_h: number; gap_mm: number; sigma_s_m: number; thickness_mm: number; frequency_hz: number;
  current_ss_a: number; time_constant_s: number; b_gap_ss_t: number; rl_time_ms: number[]; current_a: number[]; field_t: number[];
  rl_final_current_rel_error: number; z_mm: number[]; field_amp_t: number[]; field_ratio: number[]; current_density_amp_a_m2: number[];
  phase_lag_deg: number[]; skin_depth_mm: number; center_field_t: number; shielding_factor: number; phase_lag_center_deg: number; power_per_area_w_m2: number;
}
export interface MultiSlitResult { wavelength_nm:number;separation_um:number;slit_width_um:number;slits:number;angle_span_deg:number;samples:number;angle_deg:number[];amplitude_real:number[];amplitude_imag:number[];intensity:number[];fringe_spacing_rad:number;central_intensity:number;max_intensity:number;min_intensity:number }
export interface JonesResult { input_angle_deg:number;waveplate_retardance_deg:number;fast_axis_deg:number;analyzer_angle_deg:number;input_amplitude:number;ex_real:number;ex_imag:number;ey_real:number;ey_imag:number;intensity_after_analyzer:number;total_output_intensity:number;stokes_in:number[];stokes_out:number[];ellipse_orientation_deg:number;ellipticity_deg:number;degree_polarization:number;malus_intensity:number }
export interface DiffractionResult { wavelength_nm:number;slit_width_um:number;aperture_radius_um:number;polygon_sides:number;polygon_edge_um:number;angle_span_deg:number;samples:number;theta_deg:number[];slit_intensity:number[];airy_intensity:number[];polygon_intensity:number[];slit_first_zero_deg:number;airy_first_zero_deg:number;airy_center_fwhm_deg:number;polygon_first_zero_deg:number }
export interface FresnelResult { wavelength_nm:number;aperture_radius_mm:number;distance_m:number;scan_points:number;fresnel_number:number;zone_count_floor:number;on_axis_intensity_ratio:number;zone_vector_real:number[];zone_vector_imag:number[];cumulative_real:number[];cumulative_imag:number[];z_scan_m:number[];fresnel_scan:number[];intensity_scan:number[];peak_intensity:number|null;min_intensity:number|null }
export interface WhiteLightResult { film_thickness_nm:number;refractive_index:number;incidence_deg:number;grating_spacing_um:number;orders:number;samples:number;wavelength_nm:number[];reflectance:number[];grating_order:number[];grating_wavelength_nm:number[];grating_theta_deg:number[];max_grating_angle_deg:number;grating_samples:number }
export interface ThinFilmResult { wavelength_nm:number;n_substrate:number;n_high:number;n_low:number;high_thickness_nm:number;low_thickness_nm:number;pairs:number;incidence_deg:number;reflectance:number;transmittance:number;absorptance:number;scan_wavelength_nm:number[];scan_reflectance:number[];scan_transmittance:number[] }
export interface NewtonResult { wavelength_nm:number;curvature_radius_mm:number;max_order:number;aperture_radius_mm:number;samples:number;dark_order:number[];dark_radius_mm:number[];bright_order:number[];bright_radius_mm:number[];radius_scan_mm:number[];reflected_intensity:number[];dark_slope_mm2_per_order:number;fitted_curvature_radius_mm:number;curvature_rel_error:number }
export interface GratingResult { wavelength_nm:number;period_um:number;slit_width_um:number;n_slits:number;order_max:number;angle_span_deg:number;samples:number;theta_deg:number[];intensity:number[];principal_orders:number[];principal_theta_deg:number[];missing_orders:number[];resolving_power:number[];max_intensity:number }
export interface FdtdResult { eps_r:number;refractive_index:number;n_cells:number;steps:number;pulse_width_cells:number;courant:number;interface_cell:number;probe_left:number;probe_right:number;time_steps:number[];left_total:number[];left_reference:number[];right_total:number[];right_reference:number[];snapshot_stride:number;snapshot_steps:number[];x_cells:number[];snapshots:number[];r_numeric:number;t_numeric:number;r_fresnel:number;t_fresnel:number;r_abs_error:number;t_abs_error:number }
export interface Sech2Result { energy_ev:number;barrier_ev:number;barrier_width_nm:number;duration_fs:number;steps:number;grid_points:number;x_nm:number[];potential_ev:number[];probability_initial:number[];probability_final:number[];transmission:number;reflection:number;norm_error:number;mean_x_final_nm:number }
export interface LensingResult { impact_b:number;critical_b:number;captured:boolean;escape:boolean;deflection_deg:number|null;total_phi_deg:number;min_r:number;windings:number;trace_phi_deg:number[];trace_x:number[];trace_y:number[];scan_b:number[];scan_deflection_deg:number[];scan_captured:boolean[] }
export interface OpenQuantumResult { t2_us:number;cycle_us:number;code_distance:number;physical_error:number;rounds:number;coherence_decay_rate_us_inv:number;coherence_at_cycle:number;logical_error_per_round:number;logical_error_per_round_no_qec:number;logical_improvement:number;logical_failure_over_rounds:number;time_us:number[];coherence:number[];purity:number[];scan_p:number[];scan_logical_error_d3:number[];scan_logical_error_d5:number[];scan_logical_error_d9:number[];threshold_d3:number;threshold_d5:number }
export interface LorentzResult { beta:number;gamma:number;dilated_lifetime_us:number;mean_decay_length_m:number;lab_distance_m:number;survival_probability:number;contracted_length_m:number;scan_beta:number[];scan_gamma:number[];scan_contracted_length_m:number[] }
export interface RelDynamicsResult { rest_energy_mev:number;potential_kv:number;initial_kinetic_mev:number;length_m:number;steps:number;final_kinetic_mev:number;energy_gain_mev:number;final_momentum_mev_c:number;gamma_initial:number;gamma_final:number;beta_initial:number;beta_final:number;analytic_final_kinetic_mev:number;energy_balance_rel_error:number;exceeded_c_before:boolean;time_m_c:number[];x_m:number[];kinetic_mev:number[];momentum_mev_c:number[];beta:number[] }
export interface BlackbodyResult { temperature_k:number;wavelength_max_nm:number;samples:number;wavelength_nm:number[];spectral_exitance_w_m2_per_nm:number[];peak_wavelength_nm:number;peak_wavelength_numeric_nm:number;peak_exitance_w_m2_per_nm:number;total_exitance_w_m2:number;integrated_exitance_w_m2:number;stefan_relative_error:number;rayleigh_jeans_w_m2_per_nm:number[] }
export interface PhotoelectricResult { wavelength_nm:number;work_function_ev:number;voltage_v:number;intensity:number;photon_energy_ev:number;max_kinetic_ev:number;stopping_potential_v:number;cutoff_wavelength_nm:number;cutoff_frequency_thz:number;emits:boolean;saturation_current_na:number;current_na:number;voltage_scan_v:number[];current_scan_na:number[] }
export interface ComptonResult { energy_kev:number;angle_deg:number;lambda_initial_pm:number;lambda_scattered_pm:number;lambda_shift_pm:number;scattered_energy_kev:number;electron_kinetic_kev:number;electron_recoil_angle_deg:number;electron_momentum_kev_c:number;max_shift_pm:number;angle_scan_deg:number[];scattered_energy_scan_kev:number[];shift_scan_pm:number[];recoil_angle_scan_deg:number[] }
export interface BohrResult { n_low:number;n_max:number;rydberg_constant_m_inv:number;rydberg_frequency_hz:number;ground_energy_ev:number;series_name:string;level_n:number[];level_energy_ev:number[];transition_from:number[];transition_to:number[];wavelength_nm:number[];photon_energy_ev:number[];frequency_thz:number[];series_limit_nm:number }
export interface DeBroglieResult { accelerating_voltage_v:number;crystal_spacing_nm:number;order_max:number;angle_span_deg:number;samples:number;wavelength_nm:number;electron_momentum_kg_m_s:number;kinetic_energy_ev:number;bragg_theta_deg:number;scattering_angle_deg:number;peak_sigma_deg:number;scattering_angle_scan_deg:number[];intensity_scan:number[];bragg_orders:number[];bragg_theta_scan_deg:number[];scattering_angle_orders_deg:number[] }
export interface UncertaintyResult { sigma_x_nm:number;lifetime_fs:number;samples:number;x_nm:number[];probability_x:number[];k_nm_inv:number[];probability_k:number[];delta_x_nm:number;delta_p_kg_m_s:number;product_j_s:number;product_over_hbar:number;energy_width_ev:number;energy_time_product_over_hbar:number }
export interface WellTunnelResult { well_width_nm:number;quantum_number:number;barrier_height_ev:number;barrier_width_nm:number;particle_energy_ev:number;level_n:number[];level_energy_ev:number[];ground_energy_ev:number;zero_point_energy_ev:number;selected_level_energy_ev:number;barrier_transmission:number;barrier_reflection:number;decay_constant_nm_inv:number;energy_scan_ev:number[];transmission_scan:number[] }
export interface SpinResult { analyzer_angle_deg:number;gradient_t_per_m:number;flight_length_m:number;speed_m_s:number;principal_n:number;orbital_l:number;magnetic_m:number;spin_s:number;probability_up:number;probability_down:number;deflection_up_mm:number;deflection_down_mm:number;splitting_mm:number;acceleration_m_s2:number;flight_time_s:number;subshell_capacity:number;shell_capacity:number;allowed_m:number[];spin_deg_freedom:number }
