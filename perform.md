# URGENT HPI HARDWARE DATA DIAGNOSTIC – CSV-BASED ROOT CAUSE FIX

Inspect the two uploaded diagnostic CSV files from Report ID `diag-1795593542917`.

The actual results show:

- Untouched baseline: 6002 samples, all raw ADC = 0, voltage approximately 142 mV.
- Leads-off samples: 3671 out of 6002 (approximately 61%).
- Hand touch: raw ADC ranges from 0 to 4095, with 4095 saturation.
- Recovery: mostly raw ADC = 0.
- Plastic pen: 1999 out of 2000 raw ADC readings = 0.
- Recovery 2: all 12000 raw ADC readings = 0.

## Required fixes

1. Trace GPIO34 from physical ADC input through firmware, serial packet, parser and diagnostic recorder.
2. Verify that `analogRead()` and `analogReadMilliVolts()` represent the same ADC sample. Do not independently sample different readings and pair them.
3. Investigate why raw ADC = 0 is paired with approximately 142 mV.
4. Verify ADC pin definitions, ADC attenuation, GPIO34 configuration and actual packet field ordering.
5. Verify that the firmware is actually running the newly uploaded version.
6. Audit LO+ and LO- interpretation for the experimental two-electrode configuration. Do not assume standard three-electrode lead-off logic remains valid.
7. Ensure disconnected or unsupported lead-off detection is reported as UNKNOWN, not GOOD.
8. Reject baseline calibration when raw ADC and voltage measurements are inconsistent or leads-off ratio exceeds the allowed limit.
9. Fix diagnostic comparison so an invalid baseline cannot be labelled Normal / Undisturbed.
10. Reject saturated 4095 readings from valid biological signal analysis.
11. Preserve all genuine raw readings. Never replace zeros, fabricate voltage values or force signal changes.
12. Add tests for raw ADC = 0 with nonzero voltage, excessive leads-off, ADC saturation and invalid baseline rejection.

## Hardware restrictions

- Preserve existing RA/LA electrode positions.
- Keep RL marked as disconnected.
- Do not automatically claim two-electrode hardware mode is electrically validated.
- Do not bypass required AD8232 bias circuitry.
- Report any hardware changes needed separately.

## Final deliverable

Run production build and tests. Report the exact root cause, files changed, firmware changes required and physical verification steps.

Do not declare the system ready for real plant calibration until the ADC and electrode diagnostics are valid.