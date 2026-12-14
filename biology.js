// SI conversions: a 60 cm tank spans 10 world units.
export const METRES_PER_UNIT = 0.06;

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const sigmoid = x => 1 / (1 + Math.exp(-x));

// Saadat et al. (2017): St = f * A_pp / U. A_pp is peak-to-peak, not half amplitude.
export function swimmingFrequency(speed, length) {
  return clamp((0.3 * speed) / (0.2 * length), 0.65, 7);
}

// Travelling body wave, inspired by carangiform kinematics (Macías et al. 2024).
// s = 0 at snout, s = 1 at tail. Chosen envelope is a normalized quadratic.
export function bodyWave(s, phase, length) {
  const a = 0.02 - 0.08 * s + 0.16 * s * s;
  return length * a * Math.sin((2 * Math.PI * s) / 0.95 - phase);
}

// Drag/buoyancy equilibrium for a spherical hydrated granule, Schiller-Naumann Cd.
// Density is a chosen illustrative feed property, not measured from a food brand.
export function terminalSpeed(diameterM, density) {
  const rho = 997;
  const mu = 0.00089;
  const g = 9.81;
  const delta = density - rho;
  if (Math.abs(delta) < 0.001) return 0;

  let lo = 0;
  let hi = 0.1;
  for (let i = 0; i < 40; i++) {
    const u = (lo + hi) / 2;
    const Re = Math.max(1e-9, (rho * u * diameterM) / mu);
    const Cd = Re < 1000 ? (24 / Re) * (1 + 0.15 * Math.pow(Re, 0.687)) : 0.44;
    const drag = ((0.5 * Cd * rho * Math.PI * diameterM ** 2) / 4) * u * u;
    const weight = (Math.abs(delta) * g * Math.PI * diameterM ** 3) / 6;
    if (drag > weight) hi = u;
    else lo = u;
  }
  return Math.sign(delta) * (lo + hi) / 2;
}

// Chosen logistic decision model informed by individual foraging differences.
// Coefficients are design parameters; the fish studies did not estimate these values.
export function feedingProbability(hunger, boldness, distance, stress, crowding) {
  return sigmoid(
    4.5 * (hunger - 0.45) +
      1.4 * (boldness - 0.5) -
      0.85 * distance -
      2.1 * stress -
      0.5 * crowding
  );
}
