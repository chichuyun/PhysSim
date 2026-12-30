import type { ViewAdapter } from "../stage";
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
import { guitarAdapter } from "./guitar";
import { hardSphereAdapter } from "./hardSphere";
import { inertialAdapter } from "./inertial";
import { imageChargeAdapter } from "./imageCharge";
import { keplerAdapter } from "./kepler";
import { largePendulumAdapter } from "./largePendulum";
import { launchAdapter } from "./launch";
import { lissajousAdapter } from "./lissajous";
import { magneticMirrorAdapter } from "./magneticMirror";
import { drawThreeEmAdapter } from "../threeEm";
import { mixedBoundaryAdapter } from "./mixedBoundary";
import { mercuryAdapter } from "./mercury";
import { particleSystemAdapter } from "./particleSystem";
import { rocketAdapter } from "./rocket";
import { rotationAdapter } from "./rotation";
import { frameBrakingAdapter } from "./frameBraking";
import { cyclotronAdapter } from "./cyclotron";
import { multiSlitAdapter, diffractionAdapter, gratingAdapter, newtonAdapter, jonesAdapter, thinFilmAdapter, wedgeAdapter } from "./opticsVisuals";
import { blackbodyAdapter, photoelectricAdapter, comptonAdapter } from "./modernPhysics";
import { bohrAdapter, lorentzAdapter, debroglieAdapter, reldynAdapter, lensingAdapter, equipartitionAdapter } from "./modernVisuals";
import { thermalAdapter } from "./thermal";
import { variableForceAdapter } from "./variableForce";
import { waveFdtdAdapter } from "./waveFdtd";

function wrapThreeEm(id: string, base: ViewAdapter<unknown>): ViewAdapter<unknown> {
  return {
    ...base,
    draw(ctx, W, H, res, state, T) {
      drawThreeEmAdapter(ctx, W, H, id, res as any, state, T);
    },
  };
}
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
  "central-force-orbit": keplerAdapter as ViewAdapter<unknown>,
  "driven-pendulum-chaos": drivenPendulumAdapter as ViewAdapter<unknown>,
  "mercury-precession": mercuryAdapter as ViewAdapter<unknown>,
  "damped-oscillator-rk4": dampedAdapter as ViewAdapter<unknown>,
  "lissajous-figures": lissajousAdapter as ViewAdapter<unknown>,
  "beats-timbre-spectrum": beatsAdapter as ViewAdapter<unknown>,
  "coupled-pendulums": coupledAdapter as ViewAdapter<unknown>,
  "guitar-string-fd": guitarAdapter as ViewAdapter<unknown>,
  "large-angle-pendulum": largePendulumAdapter as ViewAdapter<unknown>,
  "thermal-protection-fd": thermalAdapter as ViewAdapter<unknown>,
  "hard-sphere-md": hardSphereAdapter as ViewAdapter<unknown>,
  "dsmc-rarefied-flow": dsmcAdapter as ViewAdapter<unknown>,
  "carnot-refrigerator": carnotAdapter as ViewAdapter<unknown>,
  "equipartition-heat-capacity": equipartitionAdapter as ViewAdapter<unknown>,
  "capacitor-field-fd": wrapThreeEm("capacitor-field-fd", capacitorAdapter as any) as ViewAdapter<unknown>,
  "dipole-field-lines": wrapThreeEm("dipole-field-lines", dipoleAdapter as any) as ViewAdapter<unknown>,
  "charged-droplet-deflection": wrapThreeEm("charged-droplet-deflection", dropletAdapter as any) as ViewAdapter<unknown>,
  "image-charge-conductor": wrapThreeEm("image-charge-conductor", imageChargeAdapter as any) as ViewAdapter<unknown>,
  "mixed-dielectric-mc": mixedBoundaryAdapter as ViewAdapter<unknown>,
  "carrying-loop-solenoid": wrapThreeEm("carrying-loop-solenoid", magneticCoilAdapter as any) as ViewAdapter<unknown>,
  "cyclotron-helix": wrapThreeEm("cyclotron-helix", cyclotronAdapter as any) as ViewAdapter<unknown>,
  "magnetic-mirror": wrapThreeEm("magnetic-mirror", magneticMirrorAdapter as any) as ViewAdapter<unknown>,
  "conductor-frame-braking": wrapThreeEm("conductor-frame-braking", frameBrakingAdapter as any) as ViewAdapter<unknown>,
  "eddy-em-electromagnet": wrapThreeEm("eddy-em-electromagnet", eddyCurrentAdapter as any) as ViewAdapter<unknown>,
  "multi-slit-interference": multiSlitAdapter as ViewAdapter<unknown>,
  "jones-polarization": jonesAdapter as ViewAdapter<unknown>,
  "diffraction-aperture": diffractionAdapter as ViewAdapter<unknown>,
  "thin-film-characteristic-matrix": thinFilmAdapter as ViewAdapter<unknown>,
  "wedge-interference": wedgeAdapter as ViewAdapter<unknown>,
  "newton-rings": newtonAdapter as ViewAdapter<unknown>,
  "grating-diffraction": gratingAdapter as ViewAdapter<unknown>,
  "schwarzschild-lensing": lensingAdapter as ViewAdapter<unknown>,
  "lorentz-transforms": lorentzAdapter as ViewAdapter<unknown>,
  "relativistic-accelerator": reldynAdapter as ViewAdapter<unknown>,
  "blackbody-planck": blackbodyCavityAdapter(blackbodyAdapter) as ViewAdapter<unknown>,
  "photoelectric-effect": photoelectricStreamAdapter(photoelectricAdapter) as ViewAdapter<unknown>,
  "compton-scattering": comptonFormationAdapter(comptonAdapter) as ViewAdapter<unknown>,
  "bohr-hydrogen": bohrAdapter as ViewAdapter<unknown>,
  "debroglie-electron": debroglieAdapter as ViewAdapter<unknown>,
};

export function getAdapter(manifestId: string): ViewAdapter<unknown> | undefined {
  return MAP[manifestId];
}

export const adapterIds = Object.keys(MAP);
