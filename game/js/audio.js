// Procedural sound for THERMAL POST: no audio files, only oscillators and
// filtered noise. The engine putters with the throttle, wind rises with
// airspeed, the vario beeps faster in lift, and a delivered letter chimes
// like a shop bell over a village counter.

export class FlightAudio {
  constructor() {
    this.context = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.varioTimer = 0;
    this.muted = false;
  }

  start() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    const ctx = this.context;

    // Engine: a low sawtooth through a muffling filter, puttering.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();

    // Wind: looping noise, band-passed, swelling with speed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSource.connect(windFilter).connect(this.windGain).connect(ctx.destination);
    windSource.start();
  }

  update(flight, dt) {
    if (!this.context || this.muted) return;
    const t = this.context.currentTime;
    const engineOn = flight.fuel > 0 && !flight.crashed;
    this.engineOsc.frequency.setTargetAtTime(48 + flight.throttle * 88, t, 0.08);
    this.engineGain.gain.setTargetAtTime(engineOn ? 0.018 + flight.throttle * 0.075 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, flight.speed * 0.0021), t, 0.18);

    // Vario: the glider pilot's ear. Beeps quicken and rise with the lift.
    this.varioTimer -= dt;
    if (flight.lift > 0.8 && this.varioTimer <= 0) {
      this.beep(620 + flight.lift * 130, 0.07, 0.05);
      this.varioTimer = Math.max(0.16, 0.62 - flight.lift * 0.075);
    }
  }

  beep(frequency, seconds, gain = 0.06, type = 'sine') {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.02);
  }

  deliveryChime() {
    this.beep(880, 0.34, 0.07, 'triangle');
    setTimeout(() => this.beep(1318, 0.42, 0.06, 'triangle'), 110);
  }

  stampThump() {
    this.beep(96, 0.22, 0.14, 'sine');
    this.beep(1244, 0.3, 0.045, 'triangle');
  }

  scrape() {
    this.beep(140, 0.3, 0.12, 'sawtooth');
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.context && this.muted) {
      this.engineGain.gain.value = 0;
      this.windGain.gain.value = 0;
    }
    return this.muted;
  }
}
