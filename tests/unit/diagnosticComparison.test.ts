import { describe, it, expect } from 'vitest';
import {
  DIAGNOSTIC_PROTOCOL_STAGES,
  DIAGNOSTIC_TOTAL_DURATION_SEC,
  DiagnosticStageSample,
  measureFrequencyAmplitudeMv,
  analyzeDiagnosticComparison,
  buildComparisonSummaryCsv,
  buildDiagnosticSamplesCsv,
} from '../../src/services/signalProcessing/diagnosticComparison';

function makeSamples(
  stage: DiagnosticStageSample['stage'],
  count: number,
  startElapsedMs: number,
  fn: (i: number) => { rawMv: number; filtMv: number; adc?: number }
): DiagnosticStageSample[] {
  const out: DiagnosticStageSample[] = [];
  for (let i = 0; i < count; i++) {
    const { rawMv, filtMv, adc } = fn(i);
    const rawAdc = adc ?? Math.round((rawMv / 3300) * 4095);
    out.push({
      timestampMs: 1700000000000 + startElapsedMs + i * 5,
      elapsedMs: startElapsedMs + i * 5,
      stageElapsedMs: i * 5,
      stage,
      rawAdc,
      rawVoltageMv: rawMv,
      filteredVoltageMv: filtMv,
      leadsOff: false,
    });
  }
  return out;
}

describe('Diagnostic Experiment Comparison Engine', () => {
  it('defines exact 5-stage 170-second protocol without flame/heating stimuli', () => {
    expect(DIAGNOSTIC_PROTOCOL_STAGES.map(s => s.durationSeconds)).toEqual([30, 10, 60, 10, 60]);
    expect(DIAGNOSTIC_TOTAL_DURATION_SEC).toBe(170);
    const labels = DIAGNOSTIC_PROTOCOL_STAGES.map(s => s.label.toLowerCase()).join(' ');
    expect(labels).not.toMatch(/flame|heat|lighter|thermal/);
  });

  it('detects 50 Hz mains interference amplitude on raw signal via Goertzel', () => {
    const sampleRate = 200;
    const rawSeries = Array.from({ length: 400 }, (_, i) => {
      const t = i / sampleRate;
      return 142.0 + 35.0 * Math.sin(2 * Math.PI * 50 * t);
    });
    const hum50 = measureFrequencyAmplitudeMv(rawSeries, 50, sampleRate);
    const hum60 = measureFrequencyAmplitudeMv(rawSeries, 60, sampleRate);
    expect(hum50).toBeCloseTo(35.0, 0);
    expect(hum60).toBeLessThan(1.0);
  });

  it('identifies hand-touch 50Hz/common-mode artifact vs quiet pen contact and exports CSV', () => {
    const baseline = makeSamples('baseline', 400, 0, i => ({
      rawMv: 142.0 + (i % 2 === 0 ? 0.5 : -0.5),
      filtMv: 142.0 + (i % 2 === 0 ? 0.2 : -0.2),
    }));

    // Hand touch injects +80mV common-mode shift + 40mV 50Hz hum
    const handTouch = makeSamples('hand_touch', 400, 30000, i => {
      const t = i / 200;
      const hum = 40 * Math.sin(2 * Math.PI * 50 * t);
      return {
        rawMv: 222.0 + hum,
        filtMv: 222.0 + (i % 2 === 0 ? 1.0 : -1.0),
      };
    });

    // Recovery 1 settles back to 142.0 mV after 150 samples (750 ms)
    const recovery1 = makeSamples('recovery_1', 600, 40000, i => {
      const val = i < 150 ? 180.0 : 142.0;
      return { rawMv: val, filtMv: val };
    });

    // Controlled mechanical pen contact shows negligible change (~142.0 mV)
    const pen = makeSamples('mechanical_pen', 400, 100000, i => ({
      rawMv: 142.0 + (i % 2 === 0 ? 0.6 : -0.6),
      filtMv: 142.0 + (i % 2 === 0 ? 0.3 : -0.3),
    }));

    const recovery2 = makeSamples('recovery_2', 600, 110000, () => ({
      rawMv: 142.0,
      filtMv: 142.0,
    }));

    const allSamples = [...baseline, ...handTouch, ...recovery1, ...pen, ...recovery2];
    const report = analyzeDiagnosticComparison(allSamples, {
      operatingMode: 'hardware',
      plantId: 'prof-zz-01',
      plantName: 'ZZ Plant Specimen #1',
    });

    expect(report.baselineMeanMv).toBeCloseTo(142.0, 1);
    expect(report.handVsPenComparison.likelyElectricalArtifact).toBe(true);
    expect(report.handVsPenComparison.handMeanShiftMv).toBeCloseTo(80.0, 0);
    expect(report.handVsPenComparison.penMaxDeviationMv).toBeLessThan(2.0);
    expect(report.handVsPenComparison.handMainsHumMv).toBeGreaterThan(30);
    expect(report.handVsPenComparison.handRecoveryTimeMs).not.toBeNull();
    expect(report.stages[1].artifactClassification).toMatch(/POSSIBLE ELECTRICAL ARTIFACT/);

    const summaryCsv = buildComparisonSummaryCsv(report);
    expect(summaryCsv).toContain('Untouched Baseline');
    expect(summaryCsv).toContain('Hand-Touch Stimulus');
    expect(summaryCsv).toContain('Controlled Mechanical Pen Contact');

    const samplesCsv = buildDiagnosticSamplesCsv(report, allSamples);
    expect(samplesCsv.split('\n').length).toBe(allSamples.length + 1);
  });

  it('rejects invalid baseline (rawAdc=0 @ ~142mV + 61% leads-off) and saturated 4095 readings while preserving genuine raw values', () => {
    // Reproduces diag-1795593542917 root-cause conditions:
    // Baseline: rawAdc=0 paired with ~142mV and 61% leadsOff
    const baseline: DiagnosticStageSample[] = Array.from({ length: 100 }, (_, i) => ({
      timestampMs: 1700000000000 + i * 5,
      elapsedMs: i * 5,
      stageElapsedMs: i * 5,
      stage: 'baseline',
      rawAdc: 0,
      rawVoltageMv: 142.0,
      filteredVoltageMv: 142.0,
      leadsOff: i < 61,
    }));

    // Hand touch: 0 to 4095 saturation (majority saturated at 4095 or 0)
    const handTouch: DiagnosticStageSample[] = Array.from({ length: 100 }, (_, i) => ({
      timestampMs: 1700000030000 + i * 5,
      elapsedMs: 30000 + i * 5,
      stageElapsedMs: i * 5,
      stage: 'hand_touch',
      rawAdc: i % 2 === 0 ? 4095 : 0,
      rawVoltageMv: i % 2 === 0 ? 3142.0 : 142.0,
      filteredVoltageMv: i % 2 === 0 ? 3100.0 : 142.0,
      leadsOff: false,
    }));

    const recovery1: DiagnosticStageSample[] = Array.from({ length: 100 }, (_, i) => ({
      timestampMs: 1700000040000 + i * 5,
      elapsedMs: 40000 + i * 5,
      stageElapsedMs: i * 5,
      stage: 'recovery_1',
      rawAdc: 0,
      rawVoltageMv: 142.0,
      filteredVoltageMv: 142.0,
      leadsOff: false,
    }));

    const pen: DiagnosticStageSample[] = Array.from({ length: 100 }, (_, i) => ({
      timestampMs: 1700000100000 + i * 5,
      elapsedMs: 100000 + i * 5,
      stageElapsedMs: i * 5,
      stage: 'mechanical_pen',
      rawAdc: 0,
      rawVoltageMv: 142.0,
      filteredVoltageMv: 142.0,
      leadsOff: false,
    }));

    const recovery2: DiagnosticStageSample[] = Array.from({ length: 100 }, (_, i) => ({
      timestampMs: 1700000110000 + i * 5,
      elapsedMs: 110000 + i * 5,
      stageElapsedMs: i * 5,
      stage: 'recovery_2',
      rawAdc: 0,
      rawVoltageMv: 142.0,
      filteredVoltageMv: 142.0,
      leadsOff: false,
    }));

    const all = [...baseline, ...handTouch, ...recovery1, ...pen, ...recovery2];
    const report = analyzeDiagnosticComparison(all, {
      operatingMode: 'hardware',
      plantId: 'prof-zz-01',
      plantName: 'ZZ Plant Specimen #1',
    });

    // Invalid baseline must never be labelled Normal / Undisturbed
    expect(report.baselineValid).toBe(false);
    expect(report.baselineMeanMv).toBeNull();
    expect(report.twoElectrodeValidated).toBe(false);
    expect(report.stages[0].stageValid).toBe(false);
    expect(report.stages[0].artifactClassification).not.toMatch(/Normal \/ Undisturbed/i);
    expect(report.stages[0].artifactClassification).toMatch(/INVALID/i);
    expect(report.stages[0].leadsOffPct).toBeCloseTo(61.0, 1);
    expect(report.stages[0].zeroAdcCount).toBe(100);
    expect(report.stages[0].inconsistentAdcCount).toBe(100);

    // Saturated 4095 readings rejected from biological valid samples
    expect(report.stages[1].saturated4095Count).toBe(50);
    expect(report.stages[1].validSampleCount).toBe(0);
    expect(report.stages[1].rawAdcMin).toBe(0);
    expect(report.stages[1].rawAdcMax).toBe(4095);

    // Genuine raw readings (0, 142.00, 4095) remain untouched in CSV export
    const csv = buildDiagnosticSamplesCsv(report, all);
    expect(csv).toContain(',0,142.00,142.00,1');
    expect(csv).toContain(',4095,3142.00,3100.00,0');
  });
});
