import { describe, it, expect } from 'vitest';
import {
  parseSerialLine,
  parseSerialLineDetailed,
  parseFirmwareDiagLog,
  EXPECTED_HPI_FIRMWARE_VERSION,
} from '../../src/services/serialCommunication/webSerial';

describe('Web Serial Telemetry Parser & Validation', () => {
  it('parses standard HPI CSV packets and preserves calibrated adc_mv', () => {
    const res = parseSerialLineDetailed('HPI,42318,2048,1650.25,1,0');
    expect(res.kind).toBe('valid');
    expect(res.packet).not.toBeNull();
    expect(res.packet?.timestampMs).toBe(42318);
    expect(res.packet?.rawAdc).toBe(2048);
    expect(res.packet?.adcVoltageMv).toBeCloseTo(1650.25, 2);
    expect(res.packet?.rawVoltageMv).toBeCloseTo(1650.25, 2);
    expect(res.packet?.isEvent).toBe(true);
    expect(res.packet?.leadsOff).toBe(false);
    expect(res.packet?.isClipped).toBe(false);
  });

  it('flags ADC clipping at 4095 and 0 without altering rawAdc', () => {
    const high = parseSerialLine('HPI,1000,4095,3142.00,0,0');
    expect(high).not.toBeNull();
    expect(high?.rawAdc).toBe(4095);
    expect(high?.adcVoltageMv).toBeCloseTo(3142.0, 2);
    expect(high?.isClipped).toBe(true);

    const low = parseSerialLine('HPI,1005,0,0.00,0,0');
    expect(low).not.toBeNull();
    expect(low?.rawAdc).toBe(0);
    expect(low?.isClipped).toBe(true);
  });

  it('rejects invalid packets, missing fields, NaN values, and out-of-range ADC readings', () => {
    const missing = parseSerialLineDetailed('HPI,1000,2048,1650.00');
    expect(missing.kind).toBe('invalid');
    expect(missing.packet).toBeNull();

    const nanVal = parseSerialLineDetailed('HPI,1000,2048,NaN,0,0');
    expect(nanVal.kind).toBe('invalid');
    expect(nanVal.packet).toBeNull();

    const outOfRangeAdc = parseSerialLineDetailed('HPI,1000,4096,3300.00,0,0');
    expect(outOfRangeAdc.kind).toBe('invalid');
    expect(outOfRangeAdc.packet).toBeNull();

    const negTimestamp = parseSerialLineDetailed('HPI,-5,2048,1650.00,0,0');
    expect(negTimestamp.kind).toBe('invalid');
    expect(negTimestamp.packet).toBeNull();

    const badFlags = parseSerialLineDetailed('HPI,1000,2048,1650.00,2,0');
    expect(badFlags.kind).toBe('invalid');
    expect(badFlags.packet).toBeNull();

    const garbledBaud = parseSerialLineDetailed('HPI,\uFFFD\uFFFD,2048');
    expect(garbledBaud.kind).toBe('invalid');
    expect(garbledBaud.reason).toMatch(/baud/i);
  });

  it('parses JSON telemetry fallback packets', () => {
    const packet = parseSerialLine('{"adc":2048,"mv":1650,"isEvent":false,"leadsOff":true}');
    expect(packet).not.toBeNull();
    expect(packet?.rawAdc).toBe(2048);
    expect(packet?.rawVoltageMv).toBe(1650);
    expect(packet?.leadsOff).toBe(true);
  });

  it('parses single numeric ADC and voltage fallback lines', () => {
    const adcOnly = parseSerialLine('2048');
    expect(adcOnly).not.toBeNull();
    expect(adcOnly?.rawAdc).toBe(2048);
    expect(adcOnly?.rawVoltageMv).toBeCloseTo((2048 / 4095) * 3300, 2);

    const mvFloat = parseSerialLine('1725.5');
    expect(mvFloat).not.toBeNull();
    expect(mvFloat?.rawVoltageMv).toBeCloseTo(1725.5, 2);
  });

  it('treats diagnostic and boot banners as non-telemetry logs', () => {
    const banner = parseSerialLineDetailed('[ADC DIAG] samples=1000 min=2010 max=2095');
    expect(banner.kind).toBe('log');
    expect(banner.packet).toBeNull();
    expect(parseSerialLine('')).toBeNull();
  });

  it('preserves rawAdc=0 with 142.00mV while flagging bottom-rail ADC/mV inconsistency', () => {
    const packet = parseSerialLine('HPI,2000,0,142.00,0,1');
    expect(packet).not.toBeNull();
    expect(packet?.rawAdc).toBe(0);
    expect(packet?.adcVoltageMv).toBeCloseTo(142.0, 2);
    expect(packet?.rawVoltageMv).toBeCloseTo(142.0, 2);
    expect(packet?.leadsOff).toBe(true);
    expect(packet?.isClipped).toBe(true);
    expect(packet?.isBottomRailZero).toBe(true);
    expect(packet?.isSaturated4095).toBe(false);
    expect(packet?.isAdcVoltageInconsistent).toBe(true);
  });

  it('verifies updated firmware version logs and flags legacy logs without version tag', () => {
    const okFw = parseFirmwareDiagLog(
      `[FW] VERSION=${EXPECTED_HPI_FIRMWARE_VERSION} MODE=TWO-ELECTRODE-EXPERIMENTAL SINGLE_SAMPLE_ADC=1`
    );
    expect(okFw?.isVerified).toBe(true);
    expect(okFw?.firmwareVersion).toBe(EXPECTED_HPI_FIRMWARE_VERSION);

    const legacyDiag = parseFirmwareDiagLog('[ADC DIAG] mode=TWO-ELECTRODE-EXPERIMENTAL samples=1000 min=0 max=0');
    expect(legacyDiag?.isVerified).toBe(false);
    expect(legacyDiag?.isLegacyOrMismatch).toBe(true);
  });
});
