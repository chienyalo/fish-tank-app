// SI conversions: a 60 cm tank spans 10 world units.
export const METRES_PER_UNIT = 0.06;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const sigmoid=x=>1/(1+Math.exp(-x));
// Saadat et al. (2017): St=f A_pp/U. A_pp is peak-to-peak, not half amplitude.
export function swimmingFrequency(speed,length){return clamp(.3*speed/(.2*length),.65,7);}
// Travelling body wave, inspired by carangiform kinematics (Macías et al. 2024).
// s=0 at snout, s=1 at tail. Chosen envelope is a normalized quadratic.
export function bodyWave(s,phase,length){const a=(.02-.08*s+.16*s*s);return length*a*Math.sin(2*Math.PI*s/.95-phase);}
// Drag/buoyancy equilibrium for a spherical hydrated granule, Schiller-Naumann Cd.
// Density is a chosen illustrative feed property, not measured from a food brand.
export function terminalSpeed(diameterM,density){const rho=997,mu=.00089,g=9.81;const delta=density-rho;if(Math.abs(delta)<.001)return 0;let lo=0,hi=.1;for(let i=0;i<40;i++){const u=(lo+hi)/2,Re=Math.max(1e-9,rho*u*diameterM/mu),Cd=Re<1000?24/Re*(1+.15*Math.pow(Re,.687)):.44;const drag=.5*Cd*rho*Math.PI*diameterM**2/4*u*u,weight=Math.abs(delta)*g*Math.PI*diameterM**3/6;if(drag>weight)hi=u;else lo=u;}return Math.sign(delta)*(lo+hi)/2;}
// Chosen logistic decision model informed by individual foraging differences.
// Coefficients are design parameters; the fish studies did not estimate these values.
export function feedingProbability(hunger,boldness,distance,stress,crowding){return sigmoid(4.5*(hunger-.45)+1.4*(boldness-.5)-.85*distance-2.1*stress-.5*crowding);}
export function approachChance(probability,dt,rate=1){return 1-Math.exp(-rate*probability*dt);}
