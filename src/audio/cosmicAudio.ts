/**
 * 100% procedural Web Audio synthesizer for cosmic black hole ambience & interaction chimes.
 */
export class CosmicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private enabled = false;

  public toggle(): boolean {
    if (!this.enabled) {
      this.start();
      return true;
    } else {
      this.stop();
      return false;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public start(): void {
    if (this.enabled) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.value = 160;
      this.droneFilter.Q.value = 2.4;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 46.0;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 69.15;

      const droneGain = this.ctx.createGain();
      droneGain.gain.value = 0.18;

      this.osc1.connect(this.droneFilter);
      this.osc2.connect(this.droneFilter);
      this.droneFilter.connect(droneGain);
      droneGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.osc1.start();
      this.osc2.start();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.masterGain?.gain.cancelScheduledValues(now);
    this.masterGain?.gain.setTargetAtTime(0.45, now, 0.35);
    this.enabled = true;
  }

  public stop(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) {
      this.enabled = false;
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    this.enabled = false;
  }

  public modulateByEnergy(peakSpeed: number): void {
    if (!this.enabled || !this.ctx || !this.droneFilter) return;
    const cutoff = 120 + Math.min(peakSpeed, 30) * 11;
    this.droneFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.15);
  }

  public playInteractionTone(kind: 'stars' | 'blackhole' | 'whitehole' | 'pulse'): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === 'stars') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 + Math.random() * 240, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.28);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    } else if (kind === 'blackhole') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.65);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    } else if (kind === 'whitehole') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.45);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.55);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    }

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
