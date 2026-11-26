# HPI SERIAL TELEMETRY & UART PROTOCOL SPECIFICATION

## 1. Acquisition Mode: TWO-ELECTRODE EXPERIMENTAL (RA & LA Only)
- **Active Inputs:** `RA` (`+IN`) and `LA` (`-IN`) only.
- **RL Electrode:** Not connected and **not** used as a measured input in firmware or host software.
- **RLD Circuit Note:** Firmware **does not** disable the AD8232 internal RLD amplifier and **does not** modify the physical RLD circuit via GPIO (`GPIO27` controls only `SDN`).
- **Required AD8232 Hardware Modifications Before Two-Electrode Operation:**
  - Standard CJMCU-8232 modules ship configured for 3-electrode (`RA`, `LA`, `RL`) operation. Removing `RL` without hardware DC common-mode biasing allows the instrumentation amplifier inputs to drift and saturate `OUTPUT` to `4095` or `0`.
  - Per the Analog Devices AD8232 datasheet (*Two-Electrode Configuration*), install symmetric **10 MΩ DC bias resistors** from `RA (+IN)` and `LA (-IN)` to `REFOUT` (~1.65 V mid-rail) on the PCB so the inputs remain within the amplifier's common-mode voltage range, with `RL` disconnected from the plant.
  - `LO+` (`GPIO26`) and `LO-` (`GPIO25`) remain active for RA/LA lead-off diagnostics where the PCB bias resistors support DC lead-off detection.

---

## 2. Physical Layer Configuration
- **Baud Rate:** 115200 bps
- **Data Bits:** 8
- **Parity:** None (N)
- **Stop Bits:** 1
- **Flow Control:** None
- **Interface:** USB UART (CP2102 / CH340 / ESP32 Native USB CDC)

---

## 3. Telemetry Packet Structure

The ESP32 microcontroller continuously transmits one raw ADC telemetry frame every 5 milliseconds (200 Hz). No digital filtering is applied on the ESP32 so the host DSP processes the raw calibrated millivolt signal exactly once.

### Packet Format:
```text
HPI,<timestamp_ms>,<raw_adc>,<adc_mv>,<is_event>,<leads_off>\r\n
```

### Field Definitions:

| Index | Field Name | Data Type | Value Range | Description |
|---|---|---|---|---|
| 0 | `Header` | String | `HPI` | Packet start identifier |
| 1 | `timestamp_ms` | Unsigned 32-bit Integer | $0 \dots 4294967295$ | Milliseconds since MCU boot (`millis()`) |
| 2 | `raw_adc` | Unsigned 16-bit Integer | $0 \dots 4095$ | Raw 12-bit ADC count (`0` or `4095` indicates rail saturation/clipping) |
| 3 | `adc_mv` | Float (2 decimal places) | $0.00 \dots 3300.00$ | ESP32 eFuse-calibrated ADC voltage in millivolts (`analogReadMilliVolts()`) |
| 4 | `is_event` | Boolean Integer | `0` or `1` | `0` from ESP32 (event detection executes once in host DSP) |
| 5 | `leads_off` | Boolean Integer | `0` or `1` | `1` if AD8232 `LO+` or `LO-` pin is HIGH |

---

## 4. Firmware Diagnostics

Every 5 seconds (1000 samples @ 200 Hz), the ESP32 outputs a diagnostic log line:

```text
[ADC DIAG] mode=TWO-ELECTRODE-EXPERIMENTAL samples=1000 min=2010 max=2095 avg=2048.3 zero=0 sat4095=0 clip=0.0% loPlus=0 loMinus=0 leadsOff=0
```
