// Tiny WebAudio synth: no audio files, sounds start after first interaction.
let audioContext = null;
let masterGain = null;

export function ensureAudioStarted() {
  if (audioContext) {
    if (audioContext.state === "suspended") audioContext.resume();
    return true;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return false;
  audioContext = new AudioCtor();
  masterGain = audioContext.createGain();
  masterGain.gain.value = 0.16;
  masterGain.connect(audioContext.destination);
  return true;
}

function playTone(frequency, duration, type, volume, slideTo) {
  if (!audioContext || !masterGain) return;
  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain).connect(masterGain);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

export function playFootstepSound() {
  playTone(150 + Math.random() * 40, 0.07, "triangle", 0.25, 90);
}

export function playSealSound() {
  playTone(880, 0.16, "sine", 0.7);
  setTimeout(() => playTone(1318, 0.22, "sine", 0.6), 90);
}

export function playWispHitSound() {
  playTone(420, 0.32, "sawtooth", 0.5, 110);
}

export function playThornSound() {
  playTone(240, 0.14, "square", 0.35, 140);
}

export function playFlareSound() {
  playTone(520, 0.4, "sine", 0.5, 1560);
}

export function playChalkSound() {
  playTone(1100, 0.06, "triangle", 0.3, 800);
}

export function playLockedExitSound() {
  playTone(196, 0.18, "square", 0.4);
  setTimeout(() => playTone(147, 0.22, "square", 0.4), 130);
}

export function playWinSound() {
  [523, 659, 784, 1046].forEach((note, i) => {
    setTimeout(() => playTone(note, 0.34, "sine", 0.65), i * 140);
  });
}
