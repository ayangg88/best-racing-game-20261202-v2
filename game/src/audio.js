// Solar Apex — synthesised sound only: engine hum, skid, rumble and chimes.
// No audio files; everything is built with the Web Audio API at run time.
export class SoundEngine {
  constructor() {
    this.context = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
    this.ready = false;
  }

  /** Must be called from a user gesture at least once; safe to call any time. */
  unlock() {
    if (this.ready) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      const engineGain = this.context.createGain();
      engineGain.gain.value = 0.0;
      engineGain.connect(this.context.destination);
      const osc = this.context.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      osc.connect(engineGain);
      const osc2 = this.context.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 28;
      const gain2 = this.context.createGain();
      gain2.gain.value = 0.5;
      osc2.connect(gain2);
      gain2.connect(engineGain);
      osc.start();
      osc2.start();
      const noise = this.makeNoiseSource();
      const band = this.context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 1.2;
      const skidGain = this.context.createGain();
      skidGain.gain.value = 0.0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(this.context.destination);
      noise.start();
      this.engineOsc = osc;
      this.engineOsc2 = osc2;
      this.engineGain = engineGain;
      this.skidGain = skidGain;
      this.ready = true;
    } catch (error) {
      this.ready = false;
    }
  }

  makeNoiseSource() {
    const length = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  /** Called every frame: pitch follows speed, growl follows load. */
  setEngine(speedPercent, skidding, offRoad, racing) {
    if (!this.ready || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
      return;
    }
    const now = this.context.currentTime;
    const freq = 52 + speedPercent * 210 + (offRoad ? 14 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(freq * 0.5, now, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedPercent * 0.06 : 0.0, now, 0.08);
    const skid = skidding || offRoad ? 0.05 + speedPercent * 0.05 : 0.0;
    this.skidGain.gain.setTargetAtTime(skid, now, 0.06);
  }

  beep(frequency, duration, delay, volume) {
    if (!this.ready || this.muted) return;
    try {
      const when = this.context.currentTime + (delay || 0);
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(volume || 0.16, when + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      osc.connect(gain);
      gain.connect(this.context.destination);
      osc.start(when);
      osc.stop(when + duration + 0.05);
    } catch (error) {
      // Headless or suspended context: sound is cosmetic.
    }
  }

  countdown(final) {
    if (final) this.beep(880, 0.5, 0, 0.22);
    else this.beep(440, 0.16, 0, 0.16);
  }

  lapChime() {
    this.beep(660, 0.14, 0, 0.18);
    this.beep(990, 0.3, 0.12, 0.18);
  }

  bump() {
    this.beep(140, 0.12, 0, 0.2);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.setEngine(0, false, false, false);
    return this.muted;
  }
}
