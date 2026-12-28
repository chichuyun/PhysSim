import type { ViewAdapter } from "../stage";
import { withReveal } from "../reveal";
import { blackbodyCavityAdapter, photoelectricStreamAdapter, comptonFormationAdapter } from "./photonVisuals";
import { assistAdapter } from "./assist";
import { beatsAdapter } from "./beats";
import { bounceAdapter } from "./bounce";
import { carnotAdapter } from "./carnot";
import { magneticCoilAdapter } from "./magneticCoil";
import { capacitorAdapter } from "./capacitor";
import { coupledAdapter } from "./coupled";
import { dampedAdapter } from "./damped";
import { dsmcAdapter } from "./dsmc";
import { dipoleAdapter } from "./dipole";
import { doublePendulumAdapter } from "./doublePendulum";
import { drivenPendulumAdapter } from "./drivenPendulum";
import { eddyCurrentAdapter } from "./eddyCurrent";
import { dropletAdapter } from "./droplet";
import { equipartitionAdapter } from "./equipartition";
import { gasDiffusionAdapter } from "./gasDiffusion";
import { guitarAdapter } from "./guitar";
import { hardSphereAdapter } from "./hardSphere";
import { inertialAdapter } from "./inertial";
import { imageChargeAdapter } from "./imageCharge";
import { keplerAdapter } from "./kepler";
import { largePendulumAdapter } from "./largePendulum";
import { launchAdapter } from "./launch";
import { lissajousAdapter } from "./lissajous";
import { meanFreePathAdapter } from "./meanFreePath";
import { magneticMirrorAdapter } from "./magneticMirror";
import { mixedBoundaryAdapter } from "./mixedBoundary";
import { mercuryAdapter } from "./mercury";
import { ottoAdapter } from "./otto";
import { particleSystemAdapter } from "./particleSystem";
import { rocketAdapter } from "./rocket";
import { rotationAdapter } from "./rotation";
import { frameBrakingAdapter } from "./frameBraking";
import { cyclotronAdapter } from "./cyclotron";
import { multiSlitAdapter as rawMultiSlitAdapter, jonesAdapter as rawJonesAdapter, diffractionAdapter as rawDiffractionAdapter, fresnelAdapter as rawFresnelAdapter, whiteAdapter as rawWhiteAdapter, thinFilmAdapter as rawThinFilmAdapter, newtonAdapter as rawNewtonAdapter, gratingAdapter as rawGratingAdapter, fdtdAdapter } from "./waveOptics";
import { sech2Adapter, lensingAdapter, openqAdapter, lorentzAdapter, reldynAdapter, blackbodyAdapter, photoelectricAdapter, comptonAdapter, bohrAdapter, debroglieAdapter, uncertaintyAdapter, wellAdapter, spinAdapter } from "./modernPhysics";
import { thermalAdapter } from "./thermal";
import { variableForceAdapter } from "./variableForce";
import { waveFdtdAdapter } from "./waveFdtd";

const MAP: Record<string, ViewAdapter<unknown>> = {
  "projectile-drag": launchAdapter as ViewAdapter<unknown>,
  "flywheel-rotation": rotationAdapter as ViewAdapter<unknown>,
  "gravity-assist-flyby": assistAdapter as ViewAdapter<unknown>,
  "bouncing-ball-events": bounceAdapter as ViewAdapter<unknown>,
  "double-pendulum-chaos": doublePendulumAdapter as ViewAdapter<unknown>,
  "newton-inertial-frame": inertialAdapter as ViewAdapter<unknown>,
  "variable-force-work": variableForceAdapter as ViewAdapter<unknown>,
  "particle-system-theorems": particleSystemAdapter as ViewAdapter<unknown>,
  "rocket-equation": rocketAdapter as ViewAdapter<unknown>,
  "kepler-verlet": keplerAdapter as ViewAdapter<unknown>,
  "central-force-orbit": keplerAdapter as ViewAdapter<unknown>,
  "driven-pendulum-chaos": drivenPendulumAdapter as ViewAdapter<unknown>,
  "mercury-precession": mercuryAdapter as ViewAdapter<unknown>,
  "damped-oscillator-rk4": dampedAdapter as ViewAdapter<unknown>,
  "lissajous-figures": lissajousAdapter as ViewAdapter<unknown>,
  "wave-equation-fdtd": waveFdtdAdapter as ViewAdapter<unknown>,
  "beats-timbre-spectrum": beatsAdapter as ViewAdapter<unknown>,
  "coupled-pendulums": coupledAdapter as ViewAdapter<unknown>,
  "guitar-string-fd": guitarAdapter as ViewAdapter<unknown>,
  "large-angle-pendulum": largePendulumAdapter as ViewAdapter<unknown>,
  "thermal-protection-fd": thermalAdapter as ViewAdapter<unknown>,
  "gas-diffusion-random-walk": gasDiffusionAdapter as ViewAdapter<unknown>,
  "hard-sphere-md": hardSphereAdapter as ViewAdapter<unknown>,
  "otto-cycle-integration": ottoAdapter as ViewAdapter<unknown>,
  "dsmc-rarefied-flow": dsmcAdapter as ViewAdapter<unknown>,
  "carnot-refrigerator": carnotAdapter as ViewAdapter<unknown>,
  "equipartition-heat-capacity": equipartitionAdapter as ViewAdapter<unknown>,
  "mean-free-path-collisions": meanFreePathAdapter as ViewAdapter<unknown>,
  "capacitor-field-fd": capacitorAdapter as ViewAdapter<unknown>,
  "dipole-field-lines": dipoleAdapter as ViewAdapter<unknown>,
  "charged-droplet-deflection": dropletAdapter as ViewAdapter<unknown>,
  "image-charge-conductor": imageChargeAdapter as ViewAdapter<unknown>,
  "mixed-dielectric-mc": mixedBoundaryAdapter as ViewAdapter<unknown>,
  "carrying-loop-solenoid": magneticCoilAdapter as ViewAdapter<unknown>,
  "cyclotron-helix": cyclotronAdapter as ViewAdapter<unknown>,
  "magnetic-mirror": magneticMirrorAdapter as ViewAdapter<unknown>,
  "conductor-frame-braking": frameBrakingAdapter as ViewAdapter<unknown>,
  "eddy-em-electromagnet": eddyCurrentAdapter as ViewAdapter<unknown>,
  "multi-slit-interference": withReveal(rawMultiSlitAdapter) as ViewAdapter<unknown>,
  "jones-polarization": withReveal(rawJonesAdapter) as ViewAdapter<unknown>,
  "diffraction-aperture": withReveal(rawDiffractionAdapter) as ViewAdapter<unknown>,
  "fresnel-zone-aperture": withReveal(rawFresnelAdapter) as ViewAdapter<unknown>,
  "white-light-grating": withReveal(rawWhiteAdapter) as ViewAdapter<unknown>,
  "thin-film-characteristic-matrix": withReveal(rawThinFilmAdapter) as ViewAdapter<unknown>,
  "newton-rings": withReveal(rawNewtonAdapter) as ViewAdapter<unknown>,
  "grating-diffraction": withReveal(rawGratingAdapter) as ViewAdapter<unknown>,
  "fdtd-interface": withReveal(fdtdAdapter) as ViewAdapter<unknown>,
  "sech2-wavepacket-tunneling": sech2Adapter as ViewAdapter<unknown>,
  "schwarzschild-lensing": lensingAdapter as ViewAdapter<unknown>,
  "open-quantum-decoherence": openqAdapter as ViewAdapter<unknown>,
  "lorentz-transforms": lorentzAdapter as ViewAdapter<unknown>,
  "relativistic-accelerator": reldynAdapter as ViewAdapter<unknown>,
  "blackbody-planck": blackbodyCavityAdapter(blackbodyAdapter) as ViewAdapter<unknown>,
  "photoelectric-effect": photoelectricStreamAdapter(photoelectricAdapter) as ViewAdapter<unknown>,
  "compton-scattering": comptonFormationAdapter(comptonAdapter) as ViewAdapter<unknown>,
  "bohr-hydrogen": bohrAdapter as ViewAdapter<unknown>,
  "debroglie-electron": debroglieAdapter as ViewAdapter<unknown>,
  "uncertainty-slit": uncertaintyAdapter as ViewAdapter<unknown>,
  "infinite-well-tunneling": wellAdapter as ViewAdapter<unknown>,
  "spin-stern-gerlach": spinAdapter as ViewAdapter<unknown>,
};

export function getAdapter(manifestId: string): ViewAdapter<unknown> | undefined {
  return MAP[manifestId];
}

export const adapterIds = Object.keys(MAP);
