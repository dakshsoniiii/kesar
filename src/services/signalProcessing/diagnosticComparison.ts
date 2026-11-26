// ==========================================
// HPI - Diagnostic Experiment Comparison Engine
// Implements the 5-stage timed protocol:
//   1. Untouched Baseline (30s)
//   2. Hand-Touch Stimulus (10s) — labeled Possible Electrical Artifact
//   3. Recovery 1 (60s)
//   4. Controlled Mechanical Pen Contact (10s)
//   5. Recovery 2 (60s)
// Preserves all real measurements without amplifying readings,
// lowering thresholds, changing hardware baseline, or fabricating events.
// ==========================================

import { OperatingMode } from '../../types';
import {
  assessAdcSampleIntegrity,
  MAX_ALLOWED_CALIBRATION_CLIPPED_RATIO,
  MAX_ALLOWED_CALIBRATION_INCONSISTENT_RATIO,
  MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO,
} from './adcIntegrity';

export type DiagnosticStageId =
  | 'baseline'
  | 'hand_touch'
  | 'recovery_1'
  | 'mechanical_pen'
  | 'recovery_2';

export interface DiagnosticStageConfig {
  id: DiagnosticStageId;
  order: number;
  label: string;
  durationSeconds: number;
  instruction: string;
  isStimulus: boolean;
  artifactNotice: string | null;
}

export const DIAGNOSTIC_PROTOCOL_STAGES: DiagnosticStageConfig[] = [
  {
    id: 'baseline',
    order: 1,
    label: 'Untouched Baseline',
    durationSeconds: 30,
    instruction: 'Leave the ZZ Plant completely untouched and undisturbed for 30 seconds.',
    isStimulus: false,
    artifactNotice: null,
  },
  {
    id: 'hand_touch',
    order: 2,
    label: 'Hand-Touch Stimulus',
    durationSeconds: 10,
    instruction:
      'Gently touch the leaflet with a bare hand for 10 seconds (recorded as POSSIBLE ELECTRICAL ARTIFACT until independently validated).',
    isStimulus: true,
    artifactNotice: 'POSSIBLE ELECTRICAL ARTIFACT (Unvalidated human capacitive / 50-60 Hz coupling)',
  },
  {
    id: 'recovery_1',
    order: 3,
    label: 'Recovery 1 (Post Hand-Touch)',
    durationSeconds: 60,
    instruction: 'Remove hand completely and leave plant undisturbed for 60 seconds to observe recovery.',
    isStimulus: false,
    artifactNotice: null,
  },
  {
    id: 'mechanical_pen',
    order: 4,
    label: 'Controlled Mechanical Pen Contact',
    durationSeconds: 10,
    instruction:
      'Apply controlled, gentle mechanical contact with an insulating plastic pen for 10 seconds (no flame or direct heating).',
    isStimulus: true,
    artifactNotice: null,
  },
  {
    id: 'recovery_2',
    order: 5,
    label: 'Recovery 2 (Post Mechanical Pen)',
    durationSeconds: 60,
    instruction: 'Remove pen and leave plant undisturbed for 60 seconds to observe post-mechanical recovery.',
    isStimulus: false,
    artifactNotice: null,
  },
];

export const DIAGNOSTIC_TOTAL_DURATION_SEC = DIAGNOSTIC_PROTOCOL_STAGES.reduce(
  (sum, s) => sum + s.durationSeconds,
  0
); // 170 seconds

export interface DiagnosticStageSample {
  timestampMs: number;
  elapsedMs: number;
  stageElapsedMs: number;
  stage: DiagnosticStageId;
  rawAdc: number;
  rawVoltageMv: number;
  filteredVoltageMv: number;
  leadsOff: boolean;
}

export interface DiagnosticStageMetrics {
  stage: DiagnosticStageId;
  label: string;
  durationTargetSec: number;
  sampleCount: number;
  validSampleCount: number;
  leadsOffCount: number;
  leadsOffPct: number;
  clippedCount: number;
  zeroAdcCount: number;
  saturated4095Count: number;
  inconsistentAdcCount: number;
  stageValid: boolean;
  invalidReason: string | null;
  rawAdcMin: number | null;
  rawAdcMax: number | null;
  rawPeakToPeakMv: number;
  peakToPeakMv: number;
  meanVoltageMv: number;
  meanShiftMv: number;
  maxDeviationMv: number;
  stdDevMv: number;
  hum50HzMv: number;
  hum60HzMv: number;
  dominantMainsHumMv: number;
  recoveryTimeMs: number | null;
  recovered: boolean | null;
  commonModeShiftDetected: boolean;
  electricalInterferenceDetected: boolean;
  artifactClassification: string;
}

export interface HandVsPenComparison {
  handPeakToPeakMv: number;
  penPeakToPeakMv: number;
  handMaxDeviationMv: number;
  penMaxDeviationMv: number;
  handMeanShiftMv: number;
  penMeanShiftMv: number;
  handStdDevMv: number;
  penStdDevMv: number;
  handMainsHumMv: number;
  penMainsHumMv: number;
  handRecoveryTimeMs: number | null;
  penRecoveryTimeMs: number | null;
  likelyElectricalArtifact: boolean;
  summaryFinding: string;
}

export interface DiagnosticComparisonReport {
  id: string;
  createdAt: number;
  operatingMode: OperatingMode;
  plantId: string;
  plantName: string;
  baselineValid: boolean;
  baselineInvalidReason: string | null;
  twoElectrodeValidated: boolean;
  baselineMeanMv: number | null;
  baselineStdDevMv: number | null;
  stages: DiagnosticStageMetrics[];
  handVsPenComparison: HandVsPenComparison;
  findings: string[];
  totalSamples: number;
}

// Goertzel algorithm for single-frequency amplitude (peak mV) in raw signal at sampleRateHz
export function measureFrequencyAmplitudeMv(
  values: number[],
  targetHz: number,
  sampleRateHz: number = 200
): number {
  const n = values.length;
  if (n < 10 || targetHz <= 0 || targetHz >= sampleRateHz / 2) return 0;

  let mean = 0;
  for (let i = 0; i < n; i++) mean += values[i];
  mean /= n;

  const omega = (2 * Math.PI * targetHz) / sampleRateHz;
  const coeff = 2 * Math.cos(omega);
  let q0 = 0;
  let q1 = 0;
  let q2 = 0;

  for (let i = 0; i < n; i++) {
    q0 = coeff * q1 - q2 + (values[i] - mean);
    q2 = q1;
    q1 = q0;
  }

  const real = q1 - q2 * Math.cos(omega);
  const imag = q2 * Math.sin(omega);
  const magnitude = Math.sqrt(real * real + imag * imag);
  // Peak sine amplitude in mV
  return Number(((2 * magnitude) / n).toFixed(2));
}

function estimateRecoveryTime(
  samples: DiagnosticStageSample[],
  baselineMeanMv: number,
  baselineStdDevMv: number,
  priorMaxDeviationMv: number
): { recoveryTimeMs: number | null; recovered: boolean | null } {
  if (samples.length === 0) {
    return { recoveryTimeMs: null, recovered: null };
  }

  const toleranceMv = Math.max(3.0, 2.5 * baselineStdDevMv);
  if (priorMaxDeviationMv <= toleranceMv) {
    return { recoveryTimeMs: 0, recovered: true };
  }

  const windowSize = Math.min(40, Math.max(5, Math.floor(samples.length * 0.05)));
  const settleHoldSamples = Math.min(100, Math.max(10, Math.floor(samples.length * 0.1)));
  let consecutiveWithinBand = 0;

  for (let i = windowSize - 1; i < samples.length; i++) {
    let sum = 0;
    for (let j = i - windowSize + 1; j <= i; j++) {
      sum += samples[j].filteredVoltageMv;
    }
    const localMean = sum / windowSize;
    if (Math.abs(localMean - baselineMeanMv) <= toleranceMv) {
      consecutiveWithinBand++;
      if (consecutiveWithinBand >= settleHoldSamples) {
        const settleStartIdx = Math.max(0, i - settleHoldSamples + 1);
        const startTs = samples[0].stageElapsedMs;
        const settledTs = samples[settleStartIdx].stageElapsedMs;
        return {
          recoveryTimeMs: Math.max(0, Math.round(settledTs - startTs)),
          recovered: true,
        };
      }
    } else {
      consecutiveWithinBand = 0;
    }
  }

  return { recoveryTimeMs: null, recovered: false };
}

export function computeStageMetrics(
  config: DiagnosticStageConfig,
  allStageSamples: DiagnosticStageSample[],
  baselineMeanMv: number | null,
  baselineStdDevMv: number | null,
  baselineHumMv: number,
  priorStimulusMaxDeviationMv: number = 0
): DiagnosticStageMetrics {
  const totalCount = allStageSamples.length;
  let leadsOffCount = 0;
  let zeroAdcCount = 0;
  let saturated4095Count = 0;
  let clippedCount = 0;
  let inconsistentAdcCount = 0;
  let allAdcMin = Infinity;
  let allAdcMax = -Infinity;
  let allRawMvMin = Infinity;
  let allRawMvMax = -Infinity;
  const validSamples: DiagnosticStageSample[] = [];

  for (let i = 0; i < totalCount; i++) {
    const s = allStageSamples[i];
    if (Number.isFinite(s.rawAdc)) {
      if (s.rawAdc < allAdcMin) allAdcMin = s.rawAdc;
      if (s.rawAdc > allAdcMax) allAdcMax = s.rawAdc;
    }
    if (Number.isFinite(s.rawVoltageMv)) {
      if (s.rawVoltageMv < allRawMvMin) allRawMvMin = s.rawVoltageMv;
      if (s.rawVoltageMv > allRawMvMax) allRawMvMax = s.rawVoltageMv;
    }

    if (s.leadsOff) leadsOffCount++;

    const integrity = assessAdcSampleIntegrity(s.rawVoltageMv, s.rawAdc, s.leadsOff);
    if (!integrity.invalidFormat) {
      if (integrity.isBottomRailZero) zeroAdcCount++;
      if (integrity.isSaturated4095) saturated4095Count++;
      if (integrity.isAdcClipped) clippedCount++;
      if (integrity.isAdcVoltageInconsistent) inconsistentAdcCount++;
    }

    if (integrity.isValidBiological && Number.isFinite(s.filteredVoltageMv)) {
      validSamples.push(s);
    }
  }

  const leadsOffRatio = totalCount > 0 ? leadsOffCount / totalCount : 0;
  const clippedRatio = totalCount > 0 ? clippedCount / totalCount : 0;
  const inconsistentRatio = totalCount > 0 ? inconsistentAdcCount / totalCount : 0;
  const leadsOffPct = Number((leadsOffRatio * 100).toFixed(1));
  const rawAdcMin = allAdcMin !== Infinity ? Math.round(allAdcMin) : null;
  const rawAdcMax = allAdcMax !== -Infinity ? Math.round(allAdcMax) : null;
  const rawPeakToPeakMv =
    allRawMvMin !== Infinity && allRawMvMax !== -Infinity ? allRawMvMax - allRawMvMin : 0;

  const invalidReasons: string[] = [];
  if (totalCount === 0) {
    invalidReasons.push('No samples recorded');
  } else {
    if (inconsistentRatio > MAX_ALLOWED_CALIBRATION_INCONSISTENT_RATIO) {
      invalidReasons.push(
        `Raw ADC/voltage mismatch (${inconsistentAdcCount}/${totalCount}, e.g. ADC=0 with non-zero mV)`
      );
    }
    if (clippedRatio > MAX_ALLOWED_CALIBRATION_CLIPPED_RATIO) {
      invalidReasons.push(
        `ADC rail clipping/saturation (0 count=${zeroAdcCount}, 4095 count=${saturated4095Count})`
      );
    }
    if (leadsOffRatio > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO) {
      invalidReasons.push(
        `Excessive leads-off (${leadsOffCount}/${totalCount} = ${leadsOffPct}% > 20% limit)`
      );
    }
    if (validSamples.length === 0 || (totalCount >= 20 && validSamples.length < 10)) {
      invalidReasons.push(
        `Insufficient valid non-clipped samples (${validSamples.length}/${totalCount})`
      );
    }
  }

  const stageValid = invalidReasons.length === 0;
  const invalidReason = invalidReasons.length > 0 ? invalidReasons.join('; ') : null;

  if (validSamples.length === 0) {
    let label = 'INVALID SIGNAL (No Valid Non-Clipped Samples)';
    if (totalCount === 0) {
      label = 'NO SAMPLES RECORDED';
    } else if (saturated4095Count > 0 && saturated4095Count >= zeroAdcCount) {
      label = 'INVALID / SATURATED (ADC 4095 Rail Clipping)';
    } else if (inconsistentAdcCount > 0 && zeroAdcCount > 0) {
      label = 'INVALID SIGNAL (ADC=0 / Voltage Mismatch)';
    } else if (leadsOffRatio > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO) {
      label = `INVALID SIGNAL (${leadsOffPct}% Leads-Off)`;
    }

    return {
      stage: config.id,
      label: config.label,
      durationTargetSec: config.durationSeconds,
      sampleCount: totalCount,
      validSampleCount: 0,
      leadsOffCount,
      leadsOffPct,
      clippedCount,
      zeroAdcCount,
      saturated4095Count,
      inconsistentAdcCount,
      stageValid: false,
      invalidReason,
      rawAdcMin,
      rawAdcMax,
      rawPeakToPeakMv: Number(rawPeakToPeakMv.toFixed(2)),
      peakToPeakMv: 0,
      meanVoltageMv: 0,
      meanShiftMv: 0,
      maxDeviationMv: 0,
      stdDevMv: 0,
      hum50HzMv: 0,
      hum60HzMv: 0,
      dominantMainsHumMv: 0,
      recoveryTimeMs: null,
      recovered: null,
      commonModeShiftDetected: false,
      electricalInterferenceDetected: false,
      artifactClassification: label,
    };
  }

  let filtMin = Infinity;
  let filtMax = -Infinity;
  let sumFilt = 0;
  const rawMvSeries: number[] = new Array(validSamples.length);

  for (let i = 0; i < validSamples.length; i++) {
    const s = validSamples[i];
    if (s.filteredVoltageMv < filtMin) filtMin = s.filteredVoltageMv;
    if (s.filteredVoltageMv > filtMax) filtMax = s.filteredVoltageMv;
    sumFilt += s.filteredVoltageMv;
    rawMvSeries[i] = s.rawVoltageMv;
  }

  const meanVoltageMv = sumFilt / validSamples.length;
  const refMean = baselineMeanMv !== null ? baselineMeanMv : meanVoltageMv;
  const refStd = baselineStdDevMv !== null ? baselineStdDevMv : 1;

  let sumSq = 0;
  let maxDeviationMv = 0;
  for (let i = 0; i < validSamples.length; i++) {
    const v = validSamples[i].filteredVoltageMv;
    const diffFromStageMean = v - meanVoltageMv;
    sumSq += diffFromStageMean * diffFromStageMean;
    const devFromBaseline = Math.abs(v - refMean);
    if (devFromBaseline > maxDeviationMv) maxDeviationMv = devFromBaseline;
  }

  const stdDevMv = Math.sqrt(sumSq / validSamples.length);
  const meanShiftMv = baselineMeanMv !== null ? meanVoltageMv - baselineMeanMv : 0;
  const peakToPeakMv = filtMax - filtMin;

  // Estimate actual sample rate from timestamps (fallback 200 Hz)
  let estSampleRate = 200;
  if (validSamples.length >= 20) {
    const spanMs = validSamples[validSamples.length - 1].elapsedMs - validSamples[0].elapsedMs;
    if (spanMs > 100) {
      const rate = ((validSamples.length - 1) * 1000) / spanMs;
      if (rate >= 50 && rate <= 500) estSampleRate = rate;
    }
  }

  const hum50HzMv = measureFrequencyAmplitudeMv(rawMvSeries, 50, estSampleRate);
  const hum60HzMv = measureFrequencyAmplitudeMv(rawMvSeries, 60, estSampleRate);
  const dominantMainsHumMv = Math.max(hum50HzMv, hum60HzMv);

  const commonModeShiftDetected =
    baselineMeanMv !== null && Math.abs(meanShiftMv) > Math.max(10, 3 * refStd);

  const electricalInterferenceDetected =
    dominantMainsHumMv >= 8.0 ||
    (baselineHumMv > 0 && dominantMainsHumMv >= Math.max(5.0, baselineHumMv * 2.5));

  let recoveryTimeMs: number | null = null;
  let recovered: boolean | null = null;
  if ((config.id === 'recovery_1' || config.id === 'recovery_2') && baselineMeanMv !== null) {
    const rec = estimateRecoveryTime(
      validSamples,
      refMean,
      refStd,
      priorStimulusMaxDeviationMv
    );
    recoveryTimeMs = rec.recoveryTimeMs;
    recovered = rec.recovered;
  }

  let artifactClassification: string;
  if (!stageValid) {
    if (config.id === 'baseline') {
      artifactClassification = `INVALID BASELINE (${invalidReasons[0]})`;
    } else if (saturated4095Count > 0 && saturated4095Count >= zeroAdcCount) {
      artifactClassification = `INVALID / SATURATED (4095 Saturation, ${saturated4095Count} clipped)`;
    } else {
      artifactClassification = `INVALID STAGE (${invalidReasons[0]})`;
    }
  } else if (config.id === 'baseline') {
    artifactClassification = electricalInterferenceDetected
      ? 'BASELINE INTERFERENCE (50/60 Hz Hum)'
      : 'Normal / Undisturbed';
  } else if (config.id === 'hand_touch') {
    if (saturated4095Count > 0) {
      artifactClassification = 'POSSIBLE ELECTRICAL ARTIFACT (4095 Saturation Rejected)';
    } else if (electricalInterferenceDetected || commonModeShiftDetected) {
      artifactClassification = 'POSSIBLE ELECTRICAL ARTIFACT (Mains Hum / Common-Mode Shift)';
    } else if (baselineMeanMv !== null && maxDeviationMv > Math.max(10, 3 * refStd)) {
      artifactClassification = 'POSSIBLE ELECTRICAL ARTIFACT (Unvalidated Hand Contact)';
    } else {
      artifactClassification = 'POSSIBLE ELECTRICAL ARTIFACT (Minimal Change Observed)';
    }
  } else if (config.id === 'mechanical_pen') {
    if (baselineMeanMv === null) {
      artifactClassification = 'UNEVALUATED (Invalid Baseline)';
    } else if (electricalInterferenceDetected) {
      artifactClassification = 'ELECTRICAL INTERFERENCE PRESENT';
    } else if (commonModeShiftDetected) {
      artifactClassification = 'POSSIBLE COMMON-MODE SHIFT';
    } else if (maxDeviationMv > Math.max(10, 5 * refStd)) {
      artifactClassification = 'MEASURED MECHANICAL RESPONSE (>5σ)';
    } else {
      artifactClassification = 'NO SIGNIFICANT RESPONSE';
    }
  } else {
    if (baselineMeanMv === null) {
      artifactClassification = 'UNEVALUATED (Invalid Baseline)';
    } else if (commonModeShiftDetected) {
      artifactClassification = 'PERSISTENT DC / COMMON-MODE OFFSET';
    } else if (recovered === false) {
      artifactClassification = 'DID NOT RECOVER WITHIN 60s';
    } else {
      artifactClassification = 'RECOVERED TO BASELINE BAND';
    }
  }

  return {
    stage: config.id,
    label: config.label,
    durationTargetSec: config.durationSeconds,
    sampleCount: totalCount,
    validSampleCount: validSamples.length,
    leadsOffCount,
    leadsOffPct,
    clippedCount,
    zeroAdcCount,
    saturated4095Count,
    inconsistentAdcCount,
    stageValid,
    invalidReason,
    rawAdcMin,
    rawAdcMax,
    rawPeakToPeakMv: Number(rawPeakToPeakMv.toFixed(2)),
    peakToPeakMv: Number(peakToPeakMv.toFixed(2)),
    meanVoltageMv: Number(meanVoltageMv.toFixed(2)),
    meanShiftMv: Number(meanShiftMv.toFixed(2)),
    maxDeviationMv: Number(maxDeviationMv.toFixed(2)),
    stdDevMv: Number(stdDevMv.toFixed(2)),
    hum50HzMv,
    hum60HzMv,
    dominantMainsHumMv,
    recoveryTimeMs,
    recovered,
    commonModeShiftDetected,
    electricalInterferenceDetected,
    artifactClassification,
  };
}

export function analyzeDiagnosticComparison(
  samples: DiagnosticStageSample[],
  meta: {
    operatingMode: OperatingMode;
    plantId: string;
    plantName: string;
  }
): DiagnosticComparisonReport {
  const byStage = new Map<DiagnosticStageId, DiagnosticStageSample[]>();
  for (const cfg of DIAGNOSTIC_PROTOCOL_STAGES) {
    byStage.set(cfg.id, []);
  }
  for (const s of samples) {
    const list = byStage.get(s.stage);
    if (list) list.push(s);
  }

  const baselineCfg = DIAGNOSTIC_PROTOCOL_STAGES[0];
  const baselineMetrics = computeStageMetrics(
    baselineCfg,
    byStage.get('baseline') || [],
    null,
    null,
    0,
    0
  );

  const baselineValid = baselineMetrics.stageValid;
  const baselineInvalidReason = baselineValid ? null : baselineMetrics.invalidReason;

  // Never pass an invalid baseline as reference to comparison stages
  const baseMean = baselineValid ? baselineMetrics.meanVoltageMv : null;
  const baseStd = baselineValid ? baselineMetrics.stdDevMv : null;
  const baseHum = baselineValid ? baselineMetrics.dominantMainsHumMv : 0;

  const handMetrics = computeStageMetrics(
    DIAGNOSTIC_PROTOCOL_STAGES[1],
    byStage.get('hand_touch') || [],
    baseMean,
    baseStd,
    baseHum,
    0
  );

  const rec1Metrics = computeStageMetrics(
    DIAGNOSTIC_PROTOCOL_STAGES[2],
    byStage.get('recovery_1') || [],
    baseMean,
    baseStd,
    baseHum,
    handMetrics.maxDeviationMv
  );

  const penMetrics = computeStageMetrics(
    DIAGNOSTIC_PROTOCOL_STAGES[3],
    byStage.get('mechanical_pen') || [],
    baseMean,
    baseStd,
    baseHum,
    0
  );

  const rec2Metrics = computeStageMetrics(
    DIAGNOSTIC_PROTOCOL_STAGES[4],
    byStage.get('recovery_2') || [],
    baseMean,
    baseStd,
    baseHum,
    penMetrics.maxDeviationMv
  );

  const stages = [baselineMetrics, handMetrics, rec1Metrics, penMetrics, rec2Metrics];

  const refStdForCompare = baseStd ?? 1;
  const handVsPenRatio =
    penMetrics.maxDeviationMv > 0.5
      ? handMetrics.maxDeviationMv / penMetrics.maxDeviationMv
      : handMetrics.maxDeviationMv > 5
      ? Infinity
      : 1;

  const totalSat4095 = stages.reduce((acc, s) => acc + s.saturated4095Count, 0);
  const totalZero = stages.reduce((acc, s) => acc + s.zeroAdcCount, 0);
  const totalInconsistent = stages.reduce((acc, s) => acc + s.inconsistentAdcCount, 0);

  const likelyElectricalArtifact =
    handMetrics.saturated4095Count > 0 ||
    handMetrics.electricalInterferenceDetected ||
    handMetrics.commonModeShiftDetected ||
    (baselineValid &&
      handMetrics.maxDeviationMv > Math.max(10, 3 * refStdForCompare) &&
      penMetrics.maxDeviationMv <= Math.max(10, 3 * refStdForCompare) &&
      handVsPenRatio >= 2.5);

  let summaryFinding: string;
  if (!baselineValid) {
    summaryFinding =
      `INVALID BASELINE & HARDWARE DIAGNOSTIC FAULT: Untouched baseline failed validation (${baselineInvalidReason || 'insufficient valid samples'}). Real plant calibration cannot proceed until AD8232 mid-rail biasing (~1650 mV) and ADC/lead-off integrity are restored; stimulus responses cannot be biologically interpreted.`;
  } else if (handMetrics.validSampleCount === 0 || penMetrics.validSampleCount === 0) {
    summaryFinding =
      'Incomplete valid non-clipped stage samples recorded (saturated/0/4095/leads-off samples excluded); cannot validate hand touch vs controlled mechanical pen comparison.';
  } else if (likelyElectricalArtifact) {
    summaryFinding =
      `Hand-touch response (${handMetrics.maxDeviationMv.toFixed(1)} mV max dev, ${handMetrics.dominantMainsHumMv.toFixed(1)} mV 50/60Hz hum) exceeds insulating pen contact (${penMetrics.maxDeviationMv.toFixed(1)} mV). Labeled POSSIBLE ELECTRICAL ARTIFACT (human capacitive / common-mode coupling) until independently validated.`;
  } else if (
    handMetrics.maxDeviationMv <= Math.max(10, 3 * refStdForCompare) &&
    penMetrics.maxDeviationMv <= Math.max(10, 3 * refStdForCompare)
  ) {
    summaryFinding =
      'Neither hand touch nor insulating pen contact produced a significant >3σ deviation above the untouched baseline.';
  } else {
    summaryFinding =
      `Both hand touch (${handMetrics.maxDeviationMv.toFixed(1)} mV) and mechanical pen contact (${penMetrics.maxDeviationMv.toFixed(1)} mV) produced measurable changes; verify independently with shielded electrodes before classifying biological response.`;
  }

  const findings: string[] = [];
  if (!baselineValid) {
    findings.push(
      `BASELINE REJECTED: ${baselineInvalidReason || 'Invalid baseline readings'}. Cannot classify baseline as Normal / Undisturbed.`
    );
  }
  if (totalInconsistent > 0 || totalZero > 0) {
    findings.push(
      `Raw ADC = 0 / inconsistent ADC-mV readings detected (ADC=0 count: ${totalZero}, ADC/mV mismatch count: ${totalInconsistent}) — consistent with AD8232 OUTPUT below ESP32 ~142 mV ADC1 dead-zone floor; rejected from biological calculations.`
    );
  }
  if (totalSat4095 > 0) {
    findings.push(
      `ADC 4095 upper-rail saturation detected (${totalSat4095} samples across stages); saturated 4095 readings were rejected from valid biological signal analysis.`
    );
  }
  if (stages.some(s => s.leadsOffPct > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO * 100)) {
    const worst = Math.max(...stages.map(s => s.leadsOffPct));
    findings.push(
      `Excessive AD8232 LO+/LO- leads-off condition observed (peak ${worst.toFixed(1)}% > 20% limit). Two-electrode mode does NOT support standard 3-electrode lead-off validation without proper RA/LA REFOUT bias.`
    );
  }
  if (meta.operatingMode === 'hardware' && baseMean !== null && baseMean > 0 && (baseMean < 500 || baseMean > 2800)) {
    findings.push(
      `Baseline DC level (${baseMean.toFixed(1)} mV) is far from AD8232 1650 mV mid-rail virtual reference — indicates asymmetric biasing or missing two-electrode DC bias resistors to REFOUT.`
    );
  }
  if (handMetrics.electricalInterferenceDetected) {
    findings.push(
      `50/60 Hz electrical interference jumped to ${handMetrics.dominantMainsHumMv.toFixed(1)} mV during hand touch (baseline: ${baseHum.toFixed(1)} mV).`
    );
  }
  if (handMetrics.commonModeShiftDetected || rec1Metrics.commonModeShiftDetected) {
    findings.push(
      `Common-mode / DC mean shift detected (Hand Touch: ${handMetrics.meanShiftMv >= 0 ? '+' : ''}${handMetrics.meanShiftMv.toFixed(1)} mV, Recovery 1: ${rec1Metrics.meanShiftMv >= 0 ? '+' : ''}${rec1Metrics.meanShiftMv.toFixed(1)} mV).`
    );
  }
  findings.push(
    'Two-electrode hardware mode (RA & LA only; RL disconnected) is NOT electrically validated — treat LO+/LO- LOW readings with caution until 10 MOhm REFOUT bias hardware verification passes.'
  );

  return {
    id: `diag-${Date.now()}`,
    createdAt: Date.now(),
    operatingMode: meta.operatingMode,
    plantId: meta.plantId,
    plantName: meta.plantName,
    baselineValid,
    baselineInvalidReason,
    twoElectrodeValidated: false,
    baselineMeanMv: baseMean !== null ? Number(baseMean.toFixed(2)) : null,
    baselineStdDevMv: baseStd !== null ? Number(baseStd.toFixed(2)) : null,
    stages,
    handVsPenComparison: {
      handPeakToPeakMv: handMetrics.peakToPeakMv,
      penPeakToPeakMv: penMetrics.peakToPeakMv,
      handMaxDeviationMv: handMetrics.maxDeviationMv,
      penMaxDeviationMv: penMetrics.maxDeviationMv,
      handMeanShiftMv: handMetrics.meanShiftMv,
      penMeanShiftMv: penMetrics.meanShiftMv,
      handStdDevMv: handMetrics.stdDevMv,
      penStdDevMv: penMetrics.stdDevMv,
      handMainsHumMv: handMetrics.dominantMainsHumMv,
      penMainsHumMv: penMetrics.dominantMainsHumMv,
      handRecoveryTimeMs: rec1Metrics.recoveryTimeMs,
      penRecoveryTimeMs: rec2Metrics.recoveryTimeMs,
      likelyElectricalArtifact,
      summaryFinding,
    },
    findings,
    totalSamples: samples.length,
  };
}

function escapeCsv(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildComparisonSummaryCsv(report: DiagnosticComparisonReport): string {
  const headers = [
    'Report ID',
    'Timestamp ISO',
    'Mode',
    'Plant Name',
    'Stage',
    'Target Duration (s)',
    'Total Samples',
    'Valid Samples',
    'Leads Off Samples',
    'Leads Off (%)',
    'Clipped Samples (0/4095)',
    'Zero ADC Count',
    'Saturated 4095 Count',
    'Inconsistent ADC/mV Count',
    'Stage Valid',
    'Raw ADC Min',
    'Raw ADC Max',
    'Raw Peak-to-Peak (mV)',
    'Filtered Peak-to-Peak (mV)',
    'Mean Voltage (mV)',
    'Mean Shift vs Baseline (mV)',
    'Max Deviation vs Baseline (mV)',
    'Std Dev (mV)',
    '50Hz Hum (mV)',
    '60Hz Hum (mV)',
    'Recovery Time (ms)',
    'Recovered',
    'Common-Mode Shift Detected',
    'Electrical Interference Detected',
    'Classification / Artifact Label',
  ];

  const rows = report.stages.map(st => [
    report.id,
    new Date(report.createdAt).toISOString(),
    report.operatingMode,
    report.plantName,
    st.label,
    st.durationTargetSec,
    st.sampleCount,
    st.validSampleCount,
    st.leadsOffCount,
    st.leadsOffPct.toFixed(1),
    st.clippedCount,
    st.zeroAdcCount,
    st.saturated4095Count,
    st.inconsistentAdcCount,
    String(st.stageValid),
    st.rawAdcMin ?? '',
    st.rawAdcMax ?? '',
    st.rawPeakToPeakMv.toFixed(2),
    st.peakToPeakMv.toFixed(2),
    st.meanVoltageMv.toFixed(2),
    st.meanShiftMv.toFixed(2),
    st.maxDeviationMv.toFixed(2),
    st.stdDevMv.toFixed(2),
    st.hum50HzMv.toFixed(2),
    st.hum60HzMv.toFixed(2),
    st.recoveryTimeMs !== null ? st.recoveryTimeMs : '',
    st.recovered !== null ? String(st.recovered) : '',
    String(st.commonModeShiftDetected),
    String(st.electricalInterferenceDetected),
    st.artifactClassification,
  ]);

  return [headers.map(escapeCsv).join(','), ...rows.map(r => r.map(escapeCsv).join(','))].join('\n');
}

export function buildDiagnosticSamplesCsv(
  report: DiagnosticComparisonReport,
  samples: DiagnosticStageSample[]
): string {
  const headers = [
    'Report ID',
    'Mode',
    'Stage',
    'Timestamp ISO',
    'Elapsed (ms)',
    'Stage Elapsed (ms)',
    'Raw ADC (0-4095)',
    'Raw ADC Voltage (mV)',
    'Filtered Voltage (mV)',
    'Leads Off',
  ];

  const rows = samples.map(s => [
    report.id,
    report.operatingMode,
    s.stage,
    new Date(s.timestampMs).toISOString(),
    Math.round(s.elapsedMs),
    Math.round(s.stageElapsedMs),
    s.rawAdc,
    s.rawVoltageMv.toFixed(2),
    s.filteredVoltageMv.toFixed(2),
    s.leadsOff ? '1' : '0',
  ]);

  return [headers.map(escapeCsv).join(','), ...rows.map(r => r.map(escapeCsv).join(','))].join('\n');
}
