// ==========================================
// HPI - ADC Integrity & Signal Consistency Diagnostics
// Detects bottom-rail dead-zone clipping (rawAdc = 0 with non-zero mV),
// top-rail saturation (4095), raw ADC vs mV mismatch, and excessive leads-off
// without modifying or fabricating any genuine sensor readings.
// ==========================================

export const ESP32_ADC_MAX_COUNT = 4095;
export const ESP32_ADC_NOMINAL_VREF_MV = 3300;
export const ZERO_ADC_MAX_MV_TOLERANCE = 15.0; // rawAdc = 0 paired with > 15 mV (e.g. 142 mV ESP32 offset) is inconsistent/dead-zone
export const MAX_ADC_MIN_MV_TOLERANCE = 2400.0; // rawAdc = 4095 paired with < 2400 mV is inconsistent
export const MAX_ADC_TO_MV_DEVIATION_MV = 350.0; // Max allowed difference from nominal (rawAdc/4095)*3300

export const MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO = 0.2; // Reject calibration above 20% leads-off
export const MAX_ALLOWED_CALIBRATION_CLIPPED_RATIO = 0.05; // Reject calibration above 5% 0/4095 rail clipping
export const MAX_ALLOWED_CALIBRATION_INCONSISTENT_RATIO = 0.02; // Reject calibration above 2% ADC/mV mismatch

export interface AdcSampleIntegrity {
  invalidFormat: boolean;
  isBottomRailZero: boolean;
  isSaturated4095: boolean;
  isAdcClipped: boolean;
  isAdcVoltageInconsistent: boolean;
  isValidBiological: boolean;
  reason: string | null;
}

export function expectedNominalMvFromAdc(rawAdc: number): number {
  return (rawAdc / ESP32_ADC_MAX_COUNT) * ESP32_ADC_NOMINAL_VREF_MV;
}

export function isAdcVoltagePairInconsistent(rawVoltageMv: number, rawAdc?: number): boolean {
  if (!Number.isFinite(rawVoltageMv) || rawVoltageMv < 0 || rawVoltageMv > 3500) {
    return true;
  }
  if (rawAdc === undefined) {
    return false;
  }
  if (!Number.isInteger(rawAdc) || rawAdc < 0 || rawAdc > ESP32_ADC_MAX_COUNT) {
    return true;
  }
  if (rawAdc === 0 && rawVoltageMv > ZERO_ADC_MAX_MV_TOLERANCE) {
    return true;
  }
  if (rawAdc >= ESP32_ADC_MAX_COUNT && rawVoltageMv < MAX_ADC_MIN_MV_TOLERANCE) {
    return true;
  }
  const nominalMv = expectedNominalMvFromAdc(rawAdc);
  return Math.abs(rawVoltageMv - nominalMv) > MAX_ADC_TO_MV_DEVIATION_MV;
}

export function assessAdcSampleIntegrity(
  rawVoltageMv: number,
  rawAdc?: number,
  leadsOff: boolean = false
): AdcSampleIntegrity {
  const invalidVoltage = !Number.isFinite(rawVoltageMv) || rawVoltageMv < 0 || rawVoltageMv > 3500;
  const invalidAdc =
    rawAdc !== undefined && (!Number.isInteger(rawAdc) || rawAdc < 0 || rawAdc > ESP32_ADC_MAX_COUNT);

  if (invalidVoltage || invalidAdc) {
    return {
      invalidFormat: true,
      isBottomRailZero: false,
      isSaturated4095: false,
      isAdcClipped: false,
      isAdcVoltageInconsistent: true,
      isValidBiological: false,
      reason: 'Non-finite or out-of-range ADC/voltage value',
    };
  }

  const isBottomRailZero = rawAdc !== undefined ? rawAdc <= 0 : rawVoltageMv <= 5;
  const isSaturated4095 = rawAdc !== undefined ? rawAdc >= ESP32_ADC_MAX_COUNT : rawVoltageMv >= 3295;
  const isAdcClipped = isBottomRailZero || isSaturated4095;
  const isAdcVoltageInconsistent = isAdcVoltagePairInconsistent(rawVoltageMv, rawAdc);

  let reason: string | null = null;
  if (leadsOff) {
    reason = 'Electrode leads-off active';
  } else if (isAdcVoltageInconsistent && isBottomRailZero) {
    reason = `Raw ADC = 0 paired with non-zero ${rawVoltageMv.toFixed(1)} mV (ESP32 ADC dead-zone / offset mismatch)`;
  } else if (isAdcVoltageInconsistent) {
    reason = `Raw ADC (${rawAdc}) inconsistent with voltage (${rawVoltageMv.toFixed(1)} mV)`;
  } else if (isSaturated4095) {
    reason = 'ADC saturated at 4095 upper rail';
  } else if (isBottomRailZero) {
    reason = 'ADC clipped at 0 lower rail';
  }

  return {
    invalidFormat: false,
    isBottomRailZero,
    isSaturated4095,
    isAdcClipped,
    isAdcVoltageInconsistent,
    isValidBiological: !leadsOff && !isAdcClipped && !isAdcVoltageInconsistent,
    reason,
  };
}
