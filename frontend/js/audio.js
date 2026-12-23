// Procedural Web Audio API sound engine for Fresnel Theodolite.
// Generates atmospheric ocean noise, brass clicks, laser beams, chimes, and foghorns
// without requiring external audio files.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.65;
    this.oceanNode = null;
    this.oceanGain = null;
    this.lastTickTime = 0;

    try {
      const saved = JSON.parse(localStorage.getItem('fresnel_sound') || 'null');
      if (saved) {
        this.enabled = saved.enabled !== false;
        if (typeof saved.volume === 'number') this.volume = Math.min(1, Math.max(0, saved.volume));
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.oceanNode && this.ctx) {
      this.startOceanAmbience();
    }
  }

  saveSettings() {
    try {
      localStorage.setItem('fresnel_sound', JSON.stringify({
        enabled: this.enabled,
        volume: this.volume,
      }));
    } catch (_) {
      // Ignore storage errors
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.updateOceanGain();
    this.saveSettings();
  }

  setVolume(vol) {
    this.volume = Math.min(1, Math.max(0, Number(vol) || 0));
    this.updateOceanGain();
    this.saveSettings();
  }

  updateOceanGain() {
    if (!this.oceanGain || !this.ctx) return;
    const target = this.enabled ? this.volume * 0.055 : 0;
    this.oceanGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  startOceanAmbience() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const gain = this.ctx.createGain();
    gain.gain.value = this.enabled ? this.volume * 0.055 : 0;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();

    this.oceanNode = noise;
    this.oceanGain = gain;
  }

  playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.2, delay = 0 } = {}) {
    if (!this.enabled || this.volume <= 0) return;
    this.unlock();
    if (!this.ctx) return;

    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    }

    const peak = Math.max(0.0001, gain * this.volume);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playClick() {
    this.playTone({ freq: 620, endFreq: 380, duration: 0.05, type: 'triangle', gain: 0.14 });
  }

  playDialTick() {
    const now = performance.now();
    if (now - this.lastTickTime < 75) return;
    this.lastTickTime = now;
    this.playTone({ freq: 260, endFreq: 190, duration: 0.03, type: 'square', gain: 0.03 });
  }

  playSelectBeacon() {
    this.playTone({ freq: 520, endFreq: 780, duration: 0.09, type: 'sine', gain: 0.16 });
  }

  playMoveStation() {
    this.playTone({ freq: 180, endFreq: 320, duration: 0.16, type: 'triangle', gain: 0.14 });
    this.playTone({ freq: 360, endFreq: 540, duration: 0.12, type: 'sine', gain: 0.09, delay: 0.07 });
  }

  playLaserFire() {
    this.playTone({ freq: 920, endFreq: 260, duration: 0.22, type: 'sawtooth', gain: 0.12 });
    this.playTone({ freq: 1480, endFreq: 680, duration: 0.16, type: 'sine', gain: 0.1 });
  }

  playLaserLock() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone({ freq, duration: 0.42, type: 'sine', gain: 0.14, delay: i * 0.06 });
    });
    this.playTone({ freq: 261.63, duration: 0.55, type: 'triangle', gain: 0.11 });
  }

  playMiss() {
    this.playTone({ freq: 210, endFreq: 125, duration: 0.22, type: 'sawtooth', gain: 0.12 });
    this.playTone({ freq: 165, endFreq: 110, duration: 0.24, type: 'square', gain: 0.06, delay: 0.06 });
  }

  playFogHorn() {
    this.playTone({ freq: 98, endFreq: 86, duration: 0.9, type: 'sawtooth', gain: 0.08 });
    this.playTone({ freq: 147, endFreq: 130, duration: 0.85, type: 'triangle', gain: 0.05, delay: 0.05 });
  }

  playLevelComplete() {
    const chord = [440, 554.37, 659.25, 880, 1108.73];
    chord.forEach((freq, i) => {
      this.playTone({ freq, duration: 0.7, type: 'triangle', gain: 0.13, delay: i * 0.09 });
    });
  }

  playGameOver() {
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((freq, i) => {
      this.playTone({ freq, duration: 0.45, type: 'sawtooth', gain: 0.09, delay: i * 0.14 });
    });
  }
}
