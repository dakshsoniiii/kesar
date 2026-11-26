// ==========================================
// HPI - Plant Signal Simulation Engine
// Generates mathematically modeled synthetic bio-potentials
// matching the ESP32 + AD8232 front-end specifications.
// Educational synthetic models: clearly distinguished from
// actual biological measurements.
// ==========================================

import { SignalScenario, SignalSample } from '../../types';
import { HPISignalProcessor } from '../signalProcessing/dspEngine';

export interface StimulusParams {
  scenario: SignalScenario;
  amplitudeMv: number;      // Peak deviation from baseline in mV
  riseTimeMs: number;       // Time to peak
  decayTimeMs: number;      // Half-life recovery time
  durationMs: number;       // Total stimulus active duration
  noiseLevelMv: number;     // Background Gaussian noise RMS in mV
  isBiphasic?: boolean;
}

export class PlantSignalSimulator {
  private samplingRate: number = 200; // 200 Hz = 5 ms step
  private samplePeriodMs: number = 5; // 1000 / 200

  // Signal parameters (tuned for ZZ Plant / Zamioculcas zamiifolia on AD8232)
  private baselineMv: number = 1650;  // Quiescent AD8232 mid-rail virtual reference
  private noiseFloorRmsMv: number = 12.5; // ZZ Plant succulent petiole quiescent noise RMS
  private currentScenario: SignalScenario = 'resting';

  // Active transient stimulus tracking
  private activeStimulus: {
    params: StimulusParams;
    startSampleIndex: number;
    startTimestamp: number;
    elapsedMs: number;
  } | null = null;

  // Environmental interference state
  private mains50HzPhase: number = 0;
  private mainsHumAmplitudeMv: number = 0;
  private driftPhase: number = 0;
  private driftAmplitudeMv: number = 0;
  private isLeadsOff: boolean = false;

  // Monotonic tracking
  private sampleCounter: number = 0;

  constructor(samplingRate: number = 200) {
    this.samplingRate = samplingRate;
    this.samplePeriodMs = 1000 / samplingRate;
  }

  public setSamplingRate(rate: number): void {
    this.samplingRate = rate;
    this.samplePeriodMs = 1000 / rate;
  }

  public setBaseline(baselineMv: number): void {
    this.baselineMv = baselineMv;
  }

  public setNoiseFloor(rmsMv: number): void {
    this.noiseFloorRmsMv = Math.max(0, rmsMv);
  }

  public getScenario(): SignalScenario {
    return this.currentScenario;
  }

  public isDisconnected(): boolean {
    return this.isLeadsOff;
  }

  // Inject a named stimulus
  public triggerStimulus(scenario: SignalScenario, customParams?: Partial<StimulusParams>): void {
    this.currentScenario = scenario;

    if (scenario === 'disconnected') {
      this.isLeadsOff = true;
      this.activeStimulus = null;
      return;
    }

    if (scenario === 'resting') {
      this.isLeadsOff = false;
      this.mainsHumAmplitudeMv = 0;
      this.driftAmplitudeMv = 0;
      this.activeStimulus = null;
      return;
    }

    if (scenario === 'environmental') {
      this.isLeadsOff = false;
      this.mainsHumAmplitudeMv = 45; // 45 mV 50 Hz interference
      return;
    }

    if (scenario === 'drift') {
      this.isLeadsOff = false;
      this.driftAmplitudeMv = 140; // 140 mV slow electrochemical drift
      return;
    }

    if (scenario === 'noise') {
      this.isLeadsOff = false;
      this.noiseFloorRmsMv = 45; // Elevated noise floor
      return;
    }

    // Interactive physiological transient stimuli
    let params: StimulusParams;
    switch (scenario) {
      case 'touch':
        // Gentle touch response on succulent ZZ leaflet: fast Action Potential-like spike
        params = {
          scenario: 'touch',
          amplitudeMv: 240,
          riseTimeMs: 110,
          decayTimeMs: 550,
          durationMs: 1600,
          noiseLevelMv: this.noiseFloorRmsMv,
          isBiphasic: true,
          ...customParams,
        };
        break;

      case 'mechanical':
        // Strong mechanical petiole stimulation: sharper, higher amplitude AP
        params = {
          scenario: 'mechanical',
          amplitudeMv: 380,
          riseTimeMs: 140,
          decayTimeMs: 750,
          durationMs: 2400,
          noiseLevelMv: this.noiseFloorRmsMv,
          isBiphasic: true,
          ...customParams,
        };
        break;

      case 'temperature':
        // Temperature shock: biphasic thermal response
        params = {
          scenario: 'temperature',
          amplitudeMv: 320,
          riseTimeMs: 350,
          decayTimeMs: 1800,
          durationMs: 4500,
          noiseLevelMv: this.noiseFloorRmsMv,
          isBiphasic: true,
          ...customParams,
        };
        break;

      case 'wounding':
        // Wounding response: broad Variation Potential (VP) wave
        params = {
          scenario: 'wounding',
          amplitudeMv: 480,
          riseTimeMs: 600,
          decayTimeMs: 3800,
          durationMs: 9000,
          noiseLevelMv: this.noiseFloorRmsMv,
          isBiphasic: false,
          ...customParams,
        };
        break;

      case 'custom':
      default:
        params = {
          scenario: 'custom',
          amplitudeMv: 280,
          riseTimeMs: 100,
          decayTimeMs: 500,
          durationMs: 1800,
          noiseLevelMv: this.noiseFloorRmsMv,
          isBiphasic: false,
          ...customParams,
        };
        break;
    }

    this.isLeadsOff = false;
    this.activeStimulus = {
      params,
      startSampleIndex: this.sampleCounter,
      startTimestamp: Date.now(),
      elapsedMs: 0,
    };
  }

  public resetPlant(): void {
    this.currentScenario = 'resting';
    this.isLeadsOff = false;
    this.mainsHumAmplitudeMv = 0;
    this.driftAmplitudeMv = 0;
    this.noiseFloorRmsMv = 12.5;
    this.activeStimulus = null;
  }

  // Generates pseudorandom Gaussian noise using Box-Muller transform
  private generateGaussianNoise(rms: number): number {
    if (rms <= 0) return 0;
    const u1 = Math.max(1e-9, Math.random());
    const u2 = Math.random();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return z0 * rms;
  }

  // Calculates synthetic transient response at elapsed time t (ms)
  private calculateTransientVoltage(tMs: number, params: StimulusParams): number {
    if (tMs < 0 || tMs > params.durationMs) return 0;

    const t = tMs;
    const tr = Math.max(10, params.riseTimeMs);
    const td = Math.max(20, params.decayTimeMs);
    const amp = params.amplitudeMv;

    let v = 0;
    if (t <= tr) {
      // Rapid depolarization rise phase (sinusoidal quarter wave)
      const fraction = t / tr;
      v = amp * Math.sin((Math.PI / 2) * fraction);
    } else {
      // Repolarization exponential decay phase
      const decayT = t - tr;
      const decayFraction = Math.exp(-decayT / td);
      
      if (params.isBiphasic) {
        // Includes brief hyperpolarizing undershoot
        const undershoot = 0.22 * amp * Math.sin(Math.PI * Math.min(1, decayT / (td * 1.5))) * Math.exp(-decayT / td);
        v = amp * decayFraction - undershoot;
      } else {
        v = amp * decayFraction;
      }
    }

    return v;
  }

  // Generates a single new sample at 200 Hz
  public nextSample(timestamp: number): {
    rawVoltage: number;
    rawAdc: number;
    leadsOff: boolean;
    sampleIndex: number;
  } {
    this.sampleCounter++;
    const sampleIdx = this.sampleCounter;

    // If leads are disconnected (LO+ or LO- active on AD8232)
    if (this.isLeadsOff) {
      // Rail saturation near 3.3V with floating pickup
      const disconnectedVoltage = 3280 + this.generateGaussianNoise(15);
      const { adc, quantizedMv } = HPISignalProcessor.quantizeTo12Bit(disconnectedVoltage);
      return {
        rawVoltage: quantizedMv,
        rawAdc: adc,
        leadsOff: true,
        sampleIndex: sampleIdx,
      };
    }

    // 1. Quiescent baseline
    let instantaneousMv = this.baselineMv;

    // 2. Slow baseline electrochemical drift (0.015 Hz)
    if (this.driftAmplitudeMv > 0) {
      this.driftPhase += (2 * Math.PI * 0.015) / this.samplingRate;
      instantaneousMv += this.driftAmplitudeMv * Math.sin(this.driftPhase);
    }

    // 3. Environmental 50 Hz mains interference
    if (this.mainsHumAmplitudeMv > 0) {
      this.mains50HzPhase += (2 * Math.PI * 50) / this.samplingRate;
      instantaneousMv += this.mainsHumAmplitudeMv * Math.sin(this.mains50HzPhase);
    }

    // 4. Active physiological transient stimulus
    if (this.activeStimulus) {
      this.activeStimulus.elapsedMs += this.samplePeriodMs;
      const transientMv = this.calculateTransientVoltage(
        this.activeStimulus.elapsedMs,
        this.activeStimulus.params
      );
      instantaneousMv += transientMv;

      // Check if transient is completed
      if (this.activeStimulus.elapsedMs >= this.activeStimulus.params.durationMs) {
        this.activeStimulus = null;
        if (this.currentScenario !== 'resting' && this.currentScenario !== 'environmental' && this.currentScenario !== 'drift') {
          this.currentScenario = 'resting';
        }
      }
    }

    // 5. Thermal, biological, and Johnson-Nyquist background noise
    instantaneousMv += this.generateGaussianNoise(this.noiseFloorRmsMv);

    // 6. 12-bit ADC quantization (ESP32 ADC1_CH6 / GPIO34)
    const { adc, quantizedMv } = HPISignalProcessor.quantizeTo12Bit(instantaneousMv);

    return {
      rawVoltage: quantizedMv,
      rawAdc: adc,
      leadsOff: false,
      sampleIndex: sampleIdx,
    };
  }
}
