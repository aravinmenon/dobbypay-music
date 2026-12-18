/**
 * Procedural Gapless Web Audio API Soundscape Mixer (up to 3 simultaneous layers)
 * + Gentle Chime for Pomodoro Focus transitions.
 */

export const SOUNDSCAPES = [
  { id: 'rain', name: 'Rain', color: '#38BDF8', filterType: 'bandpass', freq: 900, q: 0.7 },
  { id: 'ocean', name: 'Ocean Waves', color: '#0EA5E9', filterType: 'lowpass', freq: 420, q: 0.5 },
  { id: 'forest', name: 'Forest Breeze', color: '#10B981', filterType: 'bandpass', freq: 650, q: 1.2 },
  { id: 'fireplace', name: 'Fireplace', color: '#F97316', filterType: 'lowpass', freq: 580, q: 0.9 },
  { id: 'whitenoise', name: 'White Noise', color: '#94A3B8', filterType: 'allpass', freq: 1200, q: 0.7 },
  { id: 'brownnoise', name: 'Brown Noise', color: '#A16207', filterType: 'lowpass', freq: 240, q: 0.6 },
  { id: 'templebells', name: 'Temple Bells', color: '#F59E0B', filterType: 'bandpass', freq: 1450, q: 3.5 },
  { id: 'crickets', name: 'Night Crickets', color: '#6366F1', filterType: 'highpass', freq: 2400, q: 1.5 },
];

class SoundscapeEngine {
  constructor() {
    this.ctx = null;
    this.layers = new Map(); // id -> { source, gain, filter }
  }

  ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  createNoiseBuffer(ctx, id) {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4; // 4s seamless loop buffer
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (id === 'brownnoise' || id === 'ocean') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      } else if (id === 'templebells') {
        const t = i / sampleRate;
        const env = Math.exp(-(t % 2) * 2.2);
        data[i] = (Math.sin(2 * Math.PI * 528 * t) * 0.4 + Math.sin(2 * Math.PI * 792 * t) * 0.2) * env;
      } else if (id === 'crickets') {
        const t = i / sampleRate;
        const pulse = Math.sin(2 * Math.PI * 8 * t) > 0.2 ? 1 : 0.05;
        data[i] = Math.sin(2 * Math.PI * 3800 * t) * 0.14 * pulse + white * 0.03;
      } else {
        data[i] = white * 0.45;
      }
    }
    return buffer;
  }

  startLayer(id, volume = 0.5) {
    if (this.layers.has(id)) {
      this.setLayerVolume(id, volume);
      return true;
    }
    if (this.layers.size >= 3) {
      return false;
    }
    const spec = SOUNDSCAPES.find((s) => s.id === id);
    if (!spec) return false;

    const ctx = this.ensureCtx();
    const buffer = this.createNoiseBuffer(ctx, id);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.value = spec.freq;
    filter.Q.value = spec.q;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, Number(volume) || 0.5)) * 0.5;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);

    this.layers.set(id, { source, gain, filter });

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Soundscape: ${spec.name}`,
          artist: 'DobbyPay Focus & Sleep',
          album: 'Ambient Soundscapes',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch (_) {}
    }
    return true;
  }

  setLayerVolume(id, volume) {
    const entry = this.layers.get(id);
    if (!entry) return;
    entry.gain.gain.value = Math.max(0, Math.min(1, Number(volume) || 0)) * 0.5;
  }

  stopLayer(id) {
    const entry = this.layers.get(id);
    if (!entry) return;
    try { entry.source.stop(); } catch {}
    try { entry.source.disconnect(); entry.filter.disconnect(); entry.gain.disconnect(); } catch {}
    this.layers.delete(id);
  }

  stopAll() {
    for (const id of [...this.layers.keys()]) {
      this.stopLayer(id);
    }
  }

  playChime() {
    try {
      const ctx = this.ensureCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.25);
    } catch (_) {}
  }
}

export const soundscapeEngine = new SoundscapeEngine();
