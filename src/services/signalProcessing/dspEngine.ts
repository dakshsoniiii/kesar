// ==========================================
// HPI - Digital Signal Processing (DSP) Engine
// Implements mathematical filtering, ADC quantization,
// 5-minute automatic baseline estimation & validation,
// baseline locking, and 5-sigma transient event detection.
// ==========================================

import { DSPConfig, CalibrationProfile, SignalQualityLevel } from '../../types';
import {
  assessAdcSampleIntegrity,
  MAX_ALLOWED_CALIBRATION_CLIPPED_RATIO,
  MAX_ALLOWED_CALIBRATION_INCONSISTENT_RATIO,
  MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO,
} from './adcIntegrity';

export const MIN_STD_DEV_MV = 1.0;

export class BiquadIIRFilter {
  private b0: number = 1;
  private b1: number = 0;
  private b2: number = 0;
  private a1: number = 0;
  private a2: number = 0;

  private x1: number = 0;
  private x2: number = 0;
  private y1: number = 0;
  private y2: number = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
  }

  public prime(steadyValue: number): void {
    this.x1 = steadyValue;
    this.x2 = steadyValue;
    this.y1 = steadyValue;
    this.y2 = steadyValue;
  }

  // 2nd-order Low-Pass Butterworth Filter calculation
  public setLowPass(sampleRate: number, cutoffHz: number, q: number = 0.7071): void {
    const omega = (2 * Math.PI * cutoffHz) / sampleRate;
    const alpha = Math.sin(omega) / (2 * q);
    const cosw = Math.cos(omega);

    const a0 = 1 + alpha;
    this.b0 = ((1 - cosw) / 2) / a0;
    this.b1 = (1 - cosw) / a0;
    this.b2 = ((1 - cosw) / 2) / a0;
    this.a1 = (-2 * cosw) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  // 2nd-order High-Pass Filter calculation
  public setHighPass(sampleRate: number, cutoffHz: number, q: number = 0.7071): void {
    const omega = (2 * Math.PI * cutoffHz) / sampleRate;
    const alpha = Math.sin(omega) / (2 * q);
    const cosw = Math.cos(omega);

    const a0 = 1 + alpha;
    this.b0 = ((1 + cosw) / 2) / a0;
    this.b1 = -(1 + cosw) / a0;
    this.b2 = ((1 + cosw) / 2) / a0;
    this.a1 = (-2 * cosw) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  public process(sample: number): number {
    const y =
      this.b0 * sample +
      this.b1 * this.x1 +
      this.b2 * this.x2 -
      this.a1 * this.y1 -
      this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = sample;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

export class MovingAverageFilter {
  private buffer: number[];
  private size: number;
  private index: number = 0;
  private sum: number = 0;
  private filled: boolean = false;

  constructor(size: number = 5) {
    this.size = Math.max(1, size);
    this.buffer = new Array(this.size).fill(0);
  }

  public setSize(size: number): void {
    this.size = Math.max(1, size);
    this.reset();
  }

  public reset(): void {
    this.buffer = new Array(this.size).fill(0);
    this.index = 0;
    this.sum = 0;
    this.filled = false;
  }

  public prime(steadyValue: number): void {
    this.buffer = new Array(this.size).fill(steadyValue);
    this.index = 0;
    this.sum = steadyValue * this.size;
    this.filled = true;
  }

  public process(value: number): number {
    if (!this.filled) {
      this.buffer[this.index] = value;
      this.sum += value;
      this.index++;
      if (this.index >= this.size) {
        this.index = 0;
        this.filled = true;
        return this.sum / this.size;
      }
      return this.sum / this.index;
    }

    this.sum -= this.buffer[this.index];
    this.buffer[this.index] = value;
    this.sum += value;
    this.index = (this.index + 1) % this.size;
    return this.sum / this.size;
  }
}

export interface CandidateEvent {
  startSampleIndex: number;
  startTimestamp: number;
  peakTimestamp: number;
  peakVoltage: number;
  baselineVoltage: number;
  maxAbsoluteDeviation: number;
  durationSamples: number;
  isValidated: boolean;
}

export interface CalibrationValidationOptions {
  minValidSamples?: number;
  minTimestampSpanMs?: number;
  strict?: boolean;
  durationSeconds?: number;
  plantId?: string;
  plantName?: string;
  species?: string;
  operatingMode?: 'simulation' | 'hardware';
}

export function evaluateSignalQuality(
  stdDev: number,
  clippedRatio: number,
  leadsOffRatio: number
): SignalQualityLevel {
  if (clippedRatio > 0.05 || leadsOffRatio > 0.25 || stdDev > 60) {
    return 'poor';
  }
  if (clippedRatio > 0.01 || leadsOffRatio > 0.05 || stdDev > 30) {
    return 'fair';
  }
  if (stdDev <= 16 && clippedRatio === 0 && leadsOffRatio === 0) {
    return 'excellent';
  }
  return 'good';
}

export class HPISignalProcessor {
  private config: DSPConfig;
  private hpf: BiquadIIRFilter;
  private lpf: BiquadIIRFilter;
  private movingAverage: MovingAverageFilter;

  // Baseline & Lock state (not valid until calibration succeeds)
  private baselineMean: number = 0;
  private baselineStdDev: number = 0;
  private isCalibrated: boolean = false;
  private baselineLocked: boolean = false;
  private lpfPrimeStage: number = 0;

  // Active calibration accumulators (O(1) running stats for 60,000+ samples)
  private calibrationSamples: number[] = [];
  private isCalibrating: boolean = false;
  private timedCalibrationMode: boolean = false;
  private calibrationTargetSamples: number = 60000; // 300s * 200 Hz
  private calibrationDurationSeconds: number = 300;
  private calSum: number = 0;
  private calSumSq: number = 0;
  private totalReadingsDuringCal: number = 0;
  private rejectedInvalidCount: number = 0;
  private inconsistentAdcCount: number = 0;
  private leadsOffCount: number = 0;
  private clippedCount: number = 0;
  private firstValidTimestampMs: number | null = null;
  private lastValidTimestampMs: number | null = null;

  // Transient event tracking
  private candidate: CandidateEvent | null = null;
  private lastValidatedEventTimestamp: number = -Infinity;

  constructor(config?: Partial<DSPConfig>) {
    this.config = {
      samplingFrequency: 200,
      hpfCornerHz: 0.05,
      lpfCornerHz: 10.0,
      movingAverageWindow: 5,
      mainsRejectionHz: 50,
      sigmaMultiplier: 5.0,
      minTransientDurationMs: 40,
      maxTransientDurationMs: 15000,
      refractoryPeriodMs: 1500,
      ...config,
    };

    this.hpf = new BiquadIIRFilter();
    this.lpf = new BiquadIIRFilter();
    this.movingAverage = new MovingAverageFilter(this.config.movingAverageWindow);

    this.updateFilterCoefficients();
  }

  public updateConfig(newConfig: Partial<DSPConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.movingAverage.setSize(this.config.movingAverageWindow);
    this.lpfPrimeStage = 0;
    this.updateFilterCoefficients();
  }

  public getConfig(): DSPConfig {
    return { ...this.config };
  }

  private updateFilterCoefficients(): void {
    this.hpf.setHighPass(this.config.samplingFrequency, this.config.hpfCornerHz);
    this.lpf.setLowPass(this.config.samplingFrequency, this.config.lpfCornerHz);
  }

  public reset(): void {
    this.hpf.reset();
    this.lpf.reset();
    this.movingAverage.reset();
    this.lpfPrimeStage = 0;
    this.candidate = null;
    this.lastValidatedEventTimestamp = -Infinity;
    this.clearCalibrationAccumulators();
    this.isCalibrating = false;
  }

  public resetBaselineState(): void {
    this.reset();
    this.baselineMean = 0;
    this.baselineStdDev = 0;
    this.isCalibrated = false;
    this.baselineLocked = false;
  }

  private clearCalibrationAccumulators(): void {
    this.calibrationSamples = [];
    this.calSum = 0;
    this.calSumSq = 0;
    this.totalReadingsDuringCal = 0;
    this.rejectedInvalidCount = 0;
    this.inconsistentAdcCount = 0;
    this.leadsOffCount = 0;
    this.clippedCount = 0;
    this.firstValidTimestampMs = null;
    this.lastValidTimestampMs = null;
  }

  public isBaselineCalibrated(): boolean {
    return this.isCalibrated;
  }

  public isBaselineLocked(): boolean {
    return this.baselineLocked;
  }

  // Quantizes voltage (0 - 3300 mV) to 12-bit ADC (0 - 4095)
  public static quantizeTo12Bit(voltageMv: number): { adc: number; quantizedMv: number } {
    const clampedMv = Math.max(0, Math.min(3300, voltageMv));
    const adc = Math.round((clampedMv / 3300) * 4095);
    const quantizedMv = (adc / 4095) * 3300;
    return { adc, quantizedMv };
  }

  // Start calibration (default 300s @ 200 Hz = 60,000 samples).
  // Resets all filters and unlocks previous baseline before collecting fresh samples.
  public startCalibration(targetDurationSeconds: number = 300, timedMode: boolean = false): void {
    this.hpf.reset();
    this.lpf.reset();
    this.movingAverage.reset();
    this.lpfPrimeStage = 0;
    this.candidate = null;
    this.lastValidatedEventTimestamp = -Infinity;

    this.isCalibrated = false;
    this.baselineLocked = false;
    this.baselineMean = 0;
    this.baselineStdDev = 0;

    this.isCalibrating = true;
    this.timedCalibrationMode = timedMode;
    this.calibrationDurationSeconds = targetDurationSeconds;
    this.calibrationTargetSamples = Math.max(
      1,
      Math.round(targetDurationSeconds * this.config.samplingFrequency)
    );
    this.clearCalibrationAccumulators();
  }

  public cancelCalibration(): void {
    this.isCalibrating = false;
    this.timedCalibrationMode = false;
    this.clearCalibrationAccumulators();
  }

  public getCalibrationProgress(): {
    isCalibrating: boolean;
    collected: number;
    target: number;
    percent: number;
    mean: number;
    stdDev: number;
    rejectedInvalidCount: number;
    inconsistentAdcCount: number;
    leadsOffCount: number;
    clippedCount: number;
    signalQuality: SignalQualityLevel;
  } {
    const collected = this.calibrationSamples.length;
    const target = this.calibrationTargetSamples;
    const percent = Math.min(100, Math.round((collected / Math.max(1, target)) * 100));

    let mean = this.baselineMean;
    let stdDev = this.baselineStdDev;
    if (collected > 1) {
      mean = this.calSum / collected;
      const variance = Math.max(0, this.calSumSq / collected - mean * mean);
      stdDev = Math.sqrt(variance);
    }

    const clippedRatio =
      this.totalReadingsDuringCal > 0 ? this.clippedCount / this.totalReadingsDuringCal : 0;
    const leadsOffRatio =
      this.totalReadingsDuringCal > 0 ? this.leadsOffCount / this.totalReadingsDuringCal : 0;
    const signalQuality = evaluateSignalQuality(stdDev, clippedRatio, leadsOffRatio);

    return {
      isCalibrating: this.isCalibrating,
      collected,
      target,
      percent,
      mean,
      stdDev,
      rejectedInvalidCount: this.rejectedInvalidCount,
      inconsistentAdcCount: this.inconsistentAdcCount,
      leadsOffCount: this.leadsOffCount,
      clippedCount: this.clippedCount,
      signalQuality,
    };
  }

  public completeCalibration(
    isAccelerated: boolean = false,
    options?: CalibrationValidationOptions
  ): CalibrationProfile {
    const n = this.calibrationSamples.length;
    const minValidSamples = options?.minValidSamples ?? 50;
    const strict = options?.strict ?? false;

    const leadsOffRatio =
      this.totalReadingsDuringCal > 0 ? this.leadsOffCount / this.totalReadingsDuringCal : 0;
    const clippedRatio =
      this.totalReadingsDuringCal > 0 ? this.clippedCount / this.totalReadingsDuringCal : 0;
    const inconsistentRatio =
      this.totalReadingsDuringCal > 0
        ? this.inconsistentAdcCount / this.totalReadingsDuringCal
        : 0;

    if (inconsistentRatio > MAX_ALLOWED_CALIBRATION_INCONSISTENT_RATIO) {
      this.isCalibrating = false;
      this.isCalibrated = false;
      this.baselineLocked = false;
      throw new Error(
        `Raw ADC and voltage measurements are inconsistent (${(inconsistentRatio * 100).toFixed(1)}% mismatched, e.g. rawAdc = 0 paired with non-zero mV). Verify ESP32 firmware and AD8232 bias before recalibrating.`
      );
    }

    if (clippedRatio > MAX_ALLOWED_CALIBRATION_CLIPPED_RATIO) {
      this.isCalibrating = false;
      this.isCalibrated = false;
      this.baselineLocked = false;
      throw new Error(
        `ADC saturation/clipping detected (${(clippedRatio * 100).toFixed(1)}% of readings saturated at 0 or 4095). Verify AD8232 OUTPUT voltage, grounding, and electrode contact before recalibrating.`
      );
    }

    if (leadsOffRatio > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO) {
      this.isCalibrating = false;
      this.isCalibrated = false;
      this.baselineLocked = false;
      throw new Error(
        `Electrode leads-off/disconnected for ${(leadsOffRatio * 100).toFixed(1)}% of calibration (exceeds ${(MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO * 100).toFixed(0)}% limit). Check RA/LA contact and AD8232 biasing before recalibrating.`
      );
    }

    if (n < minValidSamples) {
      this.isCalibrating = false;
      this.isCalibrated = false;
      this.baselineLocked = false;
      throw new Error(
        `Insufficient valid non-clipped samples collected (${n} valid samples; minimum ${minValidSamples} required). Ensure the sensor is connected, within measurable ADC range, and streaming stably.`
      );
    }

    if (
      strict &&
      options?.minTimestampSpanMs !== undefined &&
      (this.firstValidTimestampMs === null ||
        this.lastValidTimestampMs === null ||
        this.lastValidTimestampMs - this.firstValidTimestampMs < options.minTimestampSpanMs)
    ) {
      const spanSec =
        this.firstValidTimestampMs !== null && this.lastValidTimestampMs !== null
          ? Math.max(0, (this.lastValidTimestampMs - this.firstValidTimestampMs) / 1000)
          : 0;
      this.isCalibrating = false;
      this.isCalibrated = false;
      this.baselineLocked = false;
      throw new Error(
        `Sample timestamp coverage too short (${spanSec.toFixed(1)}s vs required ${(options.minTimestampSpanMs / 1000).toFixed(0)}s). Ensure continuous 200 Hz sensor streaming throughout calibration.`
      );
    }

    const mean = this.calSum / n;
    const variance = Math.max(0, this.calSumSq / n - mean * mean);
    const rawStdDev = Math.sqrt(variance);

    // Check first-half vs second-half mean drift to catch unstable baselines
    if (strict && n >= 200) {
      const mid = Math.floor(n / 2);
      let firstSum = 0;
      let secondSum = 0;
      for (let i = 0; i < mid; i++) firstSum += this.calibrationSamples[i];
      for (let i = mid; i < n; i++) secondSum += this.calibrationSamples[i];
      const driftMv = Math.abs(secondSum / (n - mid) - firstSum / mid);
      if (driftMv > 100) {
        this.isCalibrating = false;
        this.isCalibrated = false;
        this.baselineLocked = false;
        throw new Error(
          `Unstable baseline drift detected during calibration (${driftMv.toFixed(1)} mV shift). Wait for electrodes to settle and recalibrate.`
        );
      }
    }

    if (strict && rawStdDev > 80) {
      this.isCalibrating = false;
      this.isCalibrated = false;
      this.baselineLocked = false;
      throw new Error(
        `Excessive noise or stimulus disturbance during calibration (σ = ${rawStdDev.toFixed(2)} mV > 80 mV limit). Keep plant undisturbed and recalibrate.`
      );
    }

    // Prevent zero or extremely small stdDev from producing unreliable thresholds
    const stdDev = Math.max(MIN_STD_DEV_MV, rawStdDev);

    this.baselineMean = mean;
    this.baselineStdDev = stdDev;
    this.isCalibrated = true;
    this.baselineLocked = true;
    this.isCalibrating = false;

    // Reset HPF/LPF to 0 for zero-centered monitoring relative to newly locked baselineMean
    this.hpf.reset();
    this.lpf.reset();
    this.candidate = null;
    this.lastValidatedEventTimestamp = -Infinity;

    const noiseFloorRms = stdDev;
    const estimatedSnr = 20 * Math.log10(250 / noiseFloorRms);
    const signalQuality = evaluateSignalQuality(stdDev, clippedRatio, leadsOffRatio);
    const durationSeconds =
      options?.durationSeconds ?? n / this.config.samplingFrequency;

    return {
      id: `cal-${Date.now()}`,
      plantId: options?.plantId,
      plantName: options?.plantName,
      species: options?.species,
      timestamp: Date.now(),
      isAccelerated,
      sampleCount: n,
      durationSeconds,
      meanVoltage: Number(mean.toFixed(2)),
      stdDev: Number(stdDev.toFixed(2)),
      sigmaMultiplier: this.config.sigmaMultiplier,
      upperThreshold: Number((mean + this.config.sigmaMultiplier * stdDev).toFixed(2)),
      lowerThreshold: Number((mean - this.config.sigmaMultiplier * stdDev).toFixed(2)),
      noiseFloorRms: Number(noiseFloorRms.toFixed(2)),
      snrDb: Number(Math.max(0, estimatedSnr).toFixed(1)),
      operatingMode: options?.operatingMode,
      signalQuality,
      rejectedInvalidCount: this.rejectedInvalidCount,
      inconsistentAdcCount: this.inconsistentAdcCount,
      leadsOffCount: this.leadsOffCount,
      clippedCount: this.clippedCount,
      status: 'valid',
      notes: isAccelerated
        ? 'Accelerated calibration profile.'
        : `${Math.round(durationSeconds)}-second automatic quiescent baseline calibration (${signalQuality} signal quality).`,
    };
  }

  public setCalibrationProfile(profile: CalibrationProfile): void {
    this.baselineMean = profile.meanVoltage;
    this.baselineStdDev = Math.max(MIN_STD_DEV_MV, profile.stdDev);
    this.config.sigmaMultiplier = profile.sigmaMultiplier;
    this.isCalibrated = true;
    this.baselineLocked = true;
    this.isCalibrating = false;
    this.hpf.reset();
    this.lpf.reset();
    this.candidate = null;
  }

  public getBaseline(): {
    mean: number;
    stdDev: number;
    upperThreshold: number;
    lowerThreshold: number;
    isCalibrated: boolean;
    isLocked: boolean;
  } {
    const k = this.config.sigmaMultiplier;
    return {
      mean: this.baselineMean,
      stdDev: this.baselineStdDev,
      upperThreshold: this.isCalibrated ? this.baselineMean + k * this.baselineStdDev : 0,
      lowerThreshold: this.isCalibrated ? this.baselineMean - k * this.baselineStdDev : 0,
      isCalibrated: this.isCalibrated,
      isLocked: this.baselineLocked,
    };
  }

  // Core real-time sample processing step (called at 200 Hz)
  public processSample(
    rawVoltageMv: number,
    timestamp: number,
    sampleIndex: number,
    leadsOff: boolean = false,
    rawAdc?: number
  ): {
    filteredVoltage: number;
    baselineVoltage: number;
    upperThreshold: number;
    lowerThreshold: number;
    isEventSample: boolean;
    detectedEvent: CandidateEvent | null;
  } {
    const invalidTimestamp = !Number.isFinite(timestamp) || timestamp < 0;
    const integrity = assessAdcSampleIntegrity(rawVoltageMv, rawAdc, leadsOff);

    // Reject NaN / Infinity / out-of-range sensor readings before filtering
    if (integrity.invalidFormat || invalidTimestamp) {
      if (this.isCalibrating) {
        this.totalReadingsDuringCal++;
        this.rejectedInvalidCount++;
      }
      return {
        filteredVoltage: this.isCalibrated ? this.baselineMean : 0,
        baselineVoltage: this.baselineMean,
        upperThreshold: this.isCalibrated
          ? this.baselineMean + this.config.sigmaMultiplier * this.baselineStdDev
          : 0,
        lowerThreshold: this.isCalibrated
          ? this.baselineMean - this.config.sigmaMultiplier * this.baselineStdDev
          : 0,
        isEventSample: false,
        detectedEvent: null,
      };
    }

    const clampedMv = Math.max(0, Math.min(3500, rawVoltageMv));

    // 1. Moving average smoothing
    const maVoltage = this.movingAverage.process(clampedMv);

    // 2. Unified low-pass / bandpass signal conditioning
    let filteredVoltage: number;
    if (this.isCalibrated && !this.isCalibrating) {
      const centeredInput = maVoltage - this.baselineMean;
      const hpfOut = this.hpf.process(centeredInput);
      const lpfOut = this.lpf.process(hpfOut);
      filteredVoltage = lpfOut + this.baselineMean;
    } else {
      // Prime LPF after 2-sample MA startup so 0 -> Vref step and single-sample bias are both avoided
      if (this.lpfPrimeStage === 0) {
        this.lpfPrimeStage = 1;
        this.lpf.prime(maVoltage);
        filteredVoltage = maVoltage;
      } else if (this.lpfPrimeStage === 1) {
        this.lpfPrimeStage = 2;
        this.lpf.prime(maVoltage);
        filteredVoltage = maVoltage;
      } else {
        filteredVoltage = this.lpf.process(maVoltage);
      }
    }

    // 3. Record valid non-clipped, consistent filtered sample during active calibration
    if (this.isCalibrating) {
      this.totalReadingsDuringCal++;
      if (leadsOff) this.leadsOffCount++;
      if (integrity.isAdcVoltageInconsistent) this.inconsistentAdcCount++;
      if (integrity.isAdcClipped) this.clippedCount++;

      if (integrity.isValidBiological) {
        if (this.firstValidTimestampMs === null) {
          this.firstValidTimestampMs = timestamp;
        }
        this.lastValidTimestampMs = timestamp;
        this.calibrationSamples.push(filteredVoltage);
        this.calSum += filteredVoltage;
        this.calSumSq += filteredVoltage * filteredVoltage;

        if (
          !this.timedCalibrationMode &&
          this.calibrationSamples.length >= this.calibrationTargetSamples
        ) {
          this.completeCalibration(false);
        }
      }
    }

    const upperThreshold = this.isCalibrated
      ? this.baselineMean + this.config.sigmaMultiplier * this.baselineStdDev
      : filteredVoltage;
    const lowerThreshold = this.isCalibrated
      ? this.baselineMean - this.config.sigmaMultiplier * this.baselineStdDev
      : filteredVoltage;

    // Do NOT run stimulus/event detection before calibration succeeds or while calibrating/leads-off/clipped/inconsistent
    if (!this.isCalibrated || this.isCalibrating || !integrity.isValidBiological) {
      this.candidate = null;
      return {
        filteredVoltage,
        baselineVoltage: this.isCalibrated ? this.baselineMean : filteredVoltage,
        upperThreshold,
        lowerThreshold,
        isEventSample: false,
        detectedEvent: null,
      };
    }

    // 4. Threshold comparison (Bipolar absolute deviation from locked baseline)
    const deviation = Math.abs(filteredVoltage - this.baselineMean);
    const thresholdDelta = this.config.sigmaMultiplier * this.baselineStdDev;
    const exceedsThreshold = deviation >= thresholdDelta;

    let detectedEvent: CandidateEvent | null = null;
    let isEventSample = false;

    const inRefractory =
      timestamp - this.lastValidatedEventTimestamp < this.config.refractoryPeriodMs;

    if (exceedsThreshold && !inRefractory) {
      isEventSample = true;

      if (!this.candidate) {
        this.candidate = {
          startSampleIndex: sampleIndex,
          startTimestamp: timestamp,
          peakTimestamp: timestamp,
          peakVoltage: filteredVoltage,
          baselineVoltage: this.baselineMean,
          maxAbsoluteDeviation: deviation,
          durationSamples: 1,
          isValidated: false,
        };
      } else {
        this.candidate.durationSamples++;
        if (deviation > this.candidate.maxAbsoluteDeviation) {
          this.candidate.maxAbsoluteDeviation = deviation;
          this.candidate.peakVoltage = filteredVoltage;
          this.candidate.peakTimestamp = timestamp;
        }

        const currentDurationMs =
          (this.candidate.durationSamples / this.config.samplingFrequency) * 1000;

        if (
          !this.candidate.isValidated &&
          currentDurationMs >= this.config.minTransientDurationMs
        ) {
          this.candidate.isValidated = true;
          this.lastValidatedEventTimestamp = timestamp;
          detectedEvent = { ...this.candidate };
        }
      }
    } else {
      if (this.candidate) {
        this.candidate = null;
      }
    }

    return {
      filteredVoltage,
      baselineVoltage: this.baselineMean,
      upperThreshold,
      lowerThreshold,
      isEventSample,
      detectedEvent,
    };
  }
}
