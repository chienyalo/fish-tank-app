// Original synthesized soundscape: soft marimba phrases over filtered aquarium water.
const SOUNDSCAPE_SECONDS = 48;

// Four-bar A phrase, its answer, then a gentle return. Beat = 0.75 s (80 BPM).
const MELODY = [
  [0, 67, 1],
  [1, 72, 0.5],
  [1.5, 74, 0.5],
  [2, 76, 1],
  [3, 74, 1],
  [4, 72, 1.5],
  [5.5, 69, 0.5],
  [6, 67, 2],
  [8, 69, 1],
  [9, 72, 0.5],
  [9.5, 74, 0.5],
  [10, 76, 1],
  [11, 79, 1],
  [12, 76, 2],
  [14, 74, 1],
  [15, 72, 1],
  [16, 67, 1],
  [17, 72, 0.5],
  [17.5, 74, 0.5],
  [18, 76, 1],
  [19, 74, 1],
  [20, 72, 1.5],
  [21.5, 69, 0.5],
  [22, 67, 2],
  [24, 65, 1],
  [25, 69, 1],
  [26, 72, 1],
  [27, 74, 1],
  [28, 71, 2],
  [30, 72, 2],
];

const CHORDS = [
  [48, 55, 60, 64],
  [45, 52, 57, 60],
  [53, 60, 65, 69],
  [55, 62, 65, 71],
];

function fillWaterBed(left, right, rate, random) {
  let brown = 0;
  for (let i = 0; i < left.length; i++) {
    brown = (brown + (random() * 2 - 1) * 0.015) / 1.018;
    const water = brown * (0.07 + 0.015 * Math.sin((i / rate) * 0.55));
    left[i] = water;
    right[i] = water * 0.95;
  }
}

function addMarimbaStrike(left, right, rate, seconds, midi, onset, duration, volume, pan) {
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const length = Math.min(duration + 0.8, seconds - onset);
  for (let j = 0; j < length * rate; j++) {
    const t = j / rate;
    const attack = 1 - Math.exp(-t * 170);
    const release = Math.exp(-Math.max(0, t - duration) * 7);
    const harmonics =
      Math.sin(2 * Math.PI * frequency * t) * Math.exp(-t * 1.8) +
      0.22 * Math.sin(2 * Math.PI * frequency * 4 * t) * Math.exp(-t * 7) +
      0.055 * Math.sin(2 * Math.PI * frequency * 9.2 * t) * Math.exp(-t * 13);
    const note = attack * release * harmonics * volume;
    const index = Math.floor(onset * rate) + j;
    if (index < left.length) {
      left[index] += note * (1 - pan);
      right[index] += note * (1 + pan);
    }
  }
}

function addMelodyAndChords(left, right, rate, seconds) {
  for (let repeat = 0; repeat < 2; repeat++) {
    for (const [beat, midi, duration] of MELODY) {
      addMarimbaStrike(
        left,
        right,
        rate,
        seconds,
        midi,
        (repeat * 32 + beat) * 0.75 + 0.08,
        duration * 0.75,
        0.14,
        0.12 * Math.sin(beat)
      );
    }
  }

  for (let bar = 0; bar < 16; bar++) {
    const chord = CHORDS[Math.floor(bar / 2) % 4];
    addMarimbaStrike(left, right, rate, seconds, chord[0], bar * 3 + 0.08, 1.5, 0.055, -0.25);
    for (let step = 1; step < 4; step++) {
      addMarimbaStrike(left, right, rate, seconds, chord[step], bar * 3 + step * 0.75 + 0.08, 0.8, 0.035, 0.25);
    }
  }
}

function addBubbles(left, right, rate, seconds, random) {
  // Quiet bubbles, spaced irregularly; no sharp clicks at either end.
  for (let n = 0; n < 85; n++) {
    const onset = random() * (seconds - 0.3);
    const frequency = 500 + random() * 650;
    for (let j = 0; j < rate * 0.14; j++) {
      const t = j / rate;
      const index = Math.floor(onset * rate) + j;
      const value =
        Math.sin(2 * Math.PI * (frequency * t + 650 * t * t)) *
        Math.sin((Math.PI * t) / 0.14) *
        Math.exp(-t * 35) *
        0.002;
      if (index < left.length) {
        left[index] += value;
        right[index] += value * 0.7;
      }
    }
  }
}

function applyEdgeFades(channels, rate) {
  const fade = Math.floor(rate * 0.12);
  for (let i = 0; i < fade; i++) {
    const factor = i / fade;
    for (const channel of channels) {
      channel[i] *= factor;
      channel[channel.length - 1 - i] *= factor;
    }
  }
}

function connectSoundscapeGraph(context, buffer) {
  const source = context.createBufferSource();
  const master = context.createGain();
  const delay = context.createDelay(1);
  const feedback = context.createGain();
  const wet = context.createGain();

  source.buffer = buffer;
  source.loop = true;
  master.gain.value = 0;
  delay.delayTime.value = 0.37;
  feedback.gain.value = 0.22;
  wet.gain.value = 0.2;

  source.connect(master);
  source.connect(delay);
  delay.connect(feedback).connect(delay);
  delay.connect(wet).connect(master);
  master.connect(context.destination);

  source.start();
  return master;
}

export function createAquariumSound(context, { random = Math.random } = {}) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(2, SOUNDSCAPE_SECONDS * rate, rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  fillWaterBed(left, right, rate, random);
  addMelodyAndChords(left, right, rate, SOUNDSCAPE_SECONDS);
  addBubbles(left, right, rate, SOUNDSCAPE_SECONDS, random);
  applyEdgeFades([left, right], rate);

  return connectSoundscapeGraph(context, buffer);
}
