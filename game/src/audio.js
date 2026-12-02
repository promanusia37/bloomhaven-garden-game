// Bloomhaven sounds: everything is synthesised with WebAudio, no audio files.
// A soft plip for planting, a noise splash for watering, a pop for harvest,
// a two-note chime for coins, and a gentle birdsong loop for ambience.

let ctx = null;
let muted = false;
let birdsTimer = null;

function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  if (muted) stopBirdsong();
  else startBirdsong();
}

function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
  if (muted) return;
  try {
    const ac = audio();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const t = ac.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  } catch {
    // Audio is decoration; a blocked context must never break the game.
  }
}

function noise(dur, vol, lowpass) {
  if (muted) return;
  try {
    const ac = audio();
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  } catch {
    // Audio is decoration.
  }
}

export function soundPlant() {
  tone(520, 0.09, 'sine', 0.16, 0, 760);
}

export function soundWater() {
  noise(0.28, 0.22, 1400);
  tone(300, 0.12, 'sine', 0.05, 0, 180);
}

export function soundHarvest() {
  tone(660, 0.08, 'triangle', 0.18, 0, 990);
  tone(880, 0.1, 'triangle', 0.14, 0.06, 1320);
}

export function soundCoin() {
  tone(987, 0.1, 'sine', 0.16);
  tone(1318, 0.16, 'sine', 0.16, 0.09);
}

export function soundWeed() {
  noise(0.14, 0.14, 900);
  tone(220, 0.1, 'sine', 0.08, 0, 140);
}

export function soundError() {
  tone(160, 0.14, 'square', 0.06, 0, 110);
}

export function soundDay() {
  tone(523, 0.12, 'sine', 0.12);
  tone(659, 0.12, 'sine', 0.12, 0.1);
  tone(784, 0.2, 'sine', 0.12, 0.2);
}

export function startBirdsong() {
  if (muted || birdsTimer !== null) return;
  const chirp = () => {
    if (muted) return;
    const base = 2200 + Math.random() * 1400;
    tone(base, 0.07, 'sine', 0.035, 0, base * 1.4);
    tone(base * 1.2, 0.06, 'sine', 0.03, 0.12, base * 1.6);
    if (Math.random() < 0.4) tone(base * 0.9, 0.06, 'sine', 0.025, 0.24, base * 1.3);
  };
  birdsTimer = window.setInterval(() => {
    if (Math.random() < 0.55) chirp();
  }, 2600);
}

export function stopBirdsong() {
  if (birdsTimer !== null) {
    window.clearInterval(birdsTimer);
    birdsTimer = null;
  }
}

export function unlockAudio() {
  try {
    audio();
  } catch {
    // First click may precede a gesture; the next one will unlock it.
  }
}
