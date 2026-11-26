import { describe, it, expect, beforeEach } from 'vitest';
import { HPISignalProcessor, MovingAverageFilter } from '../../src/services/signalProcessing/dspEngine';

describe('HPISignalProcessor - Mathematical Core', () => {
  let dsp: HPISignalProcessor;

  beforeEach(() => {
    dsp = new HPISignalProcessor({
      samplingFrequency: 200,
      hpfCornerHz: 0.05,
      lpfCornerHz: 10.0,
      movingAverageWindow: 5,
      sigmaMultiplier: 5.0,
      minTransientDurationMs: 40,
    });
  });

  it('correctly quantizes voltage into 12-bit ADC integers (0 - 4095)', () => {
    expect(HPISignalProcessor.quantizeTo12Bit(0).adc).toBe(0);
    expect(HPISignalProcessor.quantizeTo12Bit(3300).adc).toBe(4095);
    expect(HPISignalProcessor.quantizeTo12Bit(1650).adc).toBe(2048);
    expect(HPISignalProcessor.quantizeTo12Bit(4000).adc).toBe(4095); // Clamping upper
    expect(HPISignalProcessor.quantizeTo12Bit(-100).adc).toBe(0); // Clamping lower
  });

  it('smooths values through MovingAverageFilter', () => {
    const ma = new MovingAverageFilter(5);
    ma.process(100);
    ma.process(100);
    ma.process(100);
    ma.process(100);
    const result = ma.process(100);
    expect(result).toBeCloseTo(100, 1);

    // Step change
    ma.process(200);
    const smoothed = ma.process(200);
    expect(smoothed).toBeLessThan(200);
    expect(smoothed).toBeGreaterThan(100);
  });

  it('performs baseline calibration and establishes dynamic 5-sigma thresholds', () => {
    dsp.startCalibration(0.5); // 0.5s = 100 samples
    const baseVoltage = 1650;

    for (let i = 0; i < 100; i++) {
      // Feed slight gaussian jitter around 1650 mV
      const jitter = (i % 2 === 0 ? 1 : -1) * 10;
      dsp.processSample(baseVoltage + jitter, i * 5, i, false);
    }

    const baseline = dsp.getBaseline();
    expect(baseline.mean).toBeCloseTo(1650, 0);
    expect(baseline.stdDev).toBeGreaterThan(0);
    expect(baseline.upperThreshold).toBe(baseline.mean + 5 * baseline.stdDev);
    expect(baseline.lowerThreshold).toBe(baseline.mean - 5 * baseline.stdDev);
  });

  it('rejects short noise glitches shorter than minTransientDurationMs (40 ms = 8 samples)', () => {
    dsp.startCalibration(0.25);
    for (let i = 0; i < 50; i++) {
      dsp.processSample(1650, i * 5, i, false);
    }

    // Single sample spike (5 ms only)
    const res1 = dsp.processSample(2200, 300, 60, false);
    // Back to normal immediately
    const res2 = dsp.processSample(1650, 305, 61, false);

    expect(res2.detectedEvent).toBeNull(); // Rejected: was only 1 sample duration
  });

  it('validates and detects authentic sustained transient spike (> 40 ms)', () => {
    dsp.startCalibration(0.25);
    for (let i = 0; i < 50; i++) {
      dsp.processSample(1650, i * 5, i, false);
    }

    let detected: any = null;
    // Deliver sustained spike over 30 samples
    for (let i = 0; i < 30; i++) {
      const res = dsp.processSample(1950, 300 + i * 5, 60 + i, false);
      if (res.detectedEvent) detected = res.detectedEvent;
    }

    expect(detected).not.toBeNull();
    expect(detected.isValidated).toBe(true);
    expect(detected.maxAbsoluteDeviation).toBeGreaterThan(100);
  });

  it('suppresses event detection when electrodes are disconnected (leads-off)', () => {
    dsp.startCalibration(0.25);
    for (let i = 0; i < 50; i++) {
      dsp.processSample(1650, i * 5, i, false);
    }

    // Deliver massive voltage spike but with leadsOff=true
    for (let i = 0; i < 15; i++) {
      const res = dsp.processSample(3280, 400 + i * 5, 100 + i, true);
      expect(res.isEventSample).toBe(false);
      expect(res.detectedEvent).toBeNull();
    }
  });

  it('blocks event detection before calibration succeeds', () => {
    for (let i = 0; i < 20; i++) {
      const res = dsp.processSample(2200, i * 5, i, false);
      expect(res.isEventSample).toBe(false);
      expect(res.detectedEvent).toBeNull();
    }
  });

  it('calculates real measured baseline mean (not hardcoded 1650) and prevents zero stdDev', () => {
    dsp.startCalibration(0.5, true);
    for (let i = 0; i < 100; i++) {
      dsp.processSample(1520, i * 5, i, false);
    }
    const profile = dsp.completeCalibration(false, { minValidSamples: 50, strict: true });
    expect(profile.meanVoltage).toBeCloseTo(1520, 0);
    expect(profile.stdDev).toBeGreaterThanOrEqual(1.0);
    expect(profile.upperThreshold).toBeCloseTo(profile.meanVoltage + 5 * profile.stdDev, 1);
    expect(profile.lowerThreshold).toBeCloseTo(profile.meanVoltage - 5 * profile.stdDev, 1);
  });

  it('ignores NaN/leads-off samples and rejects clipped or insufficient calibrations', () => {
    dsp.startCalibration(0.5, true);
    for (let i = 0; i < 100; i++) {
      // Feed saturated 4095 readings + NaN
      dsp.processSample(i % 10 === 0 ? Number.NaN : 3150, i * 5, i, false, 4095);
    }
    expect(() =>
      dsp.completeCalibration(false, { minValidSamples: 50, strict: true })
    ).toThrow(/clipping|saturation/i);
  });

  it('rejects calibration when sample timestamps do not span the required duration', () => {
    dsp.startCalibration(0.5, true);
    for (let i = 0; i < 100; i++) {
      // All samples arrive with stagnant timestamp 1000ms
      dsp.processSample(1650, 1000, i, false, 2048);
    }
    expect(() =>
      dsp.completeCalibration(false, {
        minValidSamples: 50,
        minTimestampSpanMs: 1000,
        strict: true,
      })
    ).toThrow(/timestamp/i);
  });

  it('resets baseline state cleanly for mode isolation (Real Hardware vs Simulation)', () => {
    dsp.startCalibration(0.5, true);
    for (let i = 0; i < 100; i++) {
      dsp.processSample(1650, i * 5, i, false, 2048);
    }
    dsp.completeCalibration(false, { minValidSamples: 50, strict: true });
    expect(dsp.isBaselineCalibrated()).toBe(true);

    // Switching mode clears previous calibration & baseline lock
    dsp.resetBaselineState();
    expect(dsp.isBaselineCalibrated()).toBe(false);
    expect(dsp.isBaselineLocked()).toBe(false);
    expect(dsp.getBaseline().mean).toBe(0);
  });

  it('rejects baseline calibration when raw ADC = 0 is paired with non-zero ~142 mV voltage', () => {
    dsp.startCalibration(0.5, true);
    for (let i = 0; i < 100; i++) {
      dsp.processSample(142.0, i * 5, i, false, 0);
    }
    expect(() => dsp.completeCalibration(false, { minValidSamples: 50, strict: true })).toThrow(
      /inconsistent|mismatch|clipping|saturation/i
    );
    expect(dsp.isBaselineCalibrated()).toBe(false);
    expect(dsp.getCalibrationProgress().inconsistentAdcCount).toBe(100);
  });

  it('rejects baseline calibration when leads-off ratio exceeds allowed 20% limit (e.g. 61%)', () => {
    dsp.startCalibration(0.5, true);
    for (let i = 0; i < 100; i++) {
      // 61% leads-off even with mid-rail 1650 mV readings
      const isLeadsOff = i < 61;
      dsp.processSample(1650.0, i * 5, i, isLeadsOff, 2048);
    }
    expect(() => dsp.completeCalibration(false, { minValidSamples: 20 })).toThrow(
      /leads-off|disconnected/i
    );
    expect(dsp.isBaselineCalibrated()).toBe(false);
  });

  it('rejects saturated 4095 readings from triggering biological events after valid calibration', () => {
    dsp.startCalibration(0.25);
    for (let i = 0; i < 50; i++) {
      dsp.processSample(1650.0, i * 5, i, false, 2048);
    }
    expect(dsp.isBaselineCalibrated()).toBe(true);

    // Sustained saturated 4095 rail input must NOT validate as a plant event
    for (let i = 0; i < 25; i++) {
      const res = dsp.processSample(3142.0, 300 + i * 5, 60 + i, false, 4095);
      expect(res.isEventSample).toBe(false);
      expect(res.detectedEvent).toBeNull();
    }
  });
});
