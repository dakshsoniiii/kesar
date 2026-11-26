# HUMAN PLANT INTERACTION DEVICE (HPI) — TECHNICAL ARCHITECTURE

## 1. System Overview
The **Human Plant Interaction Device (HPI)** is an advanced, production-quality biomedical and plant electrophysiology instrumentation software platform developed for the final-year B.Tech Capstone Project in Electronics Engineering at **Medi-Caps University, Indore**.

The platform provides a complete digital twin, hardware simulation, real-time signal processing bench, and data management system for detecting microvolt-level plant extracellular action potentials (AP) and variation potentials (VP) using the **ESP32 DevKit V1** and **AD8232 Bio-Signal Conditioning Amplifier**.

---

## 2. Electronics Acquisition Chain

```
LIVING PLANT (Crocus sativus)
         │
  [Differential Electrodes: 316L Stainless Steel Needles]
  - Signal 1 (+): Upper Leaf Lamina
  - Signal 2 (-): Lower Stem / Corm Base
  - Reference: Soil Root Zone Ground Pin
         │
  [AD8232 Analog Front-End Bio-Signal Amplifier]
  - Instrumentation Gain G = 1100
  - High-Pass Filter: 0.05 Hz (DC blocking / Electrochemical polarization rejection)
  - Low-Pass Filter: 10.0 Hz (50/60 Hz mains and muscle artifact suppression)
  - Virtual Reference: 1.65 V (3.3V / 2 mid-rail)
  - Common Mode Rejection Ratio (CMRR) > 80 dB
         │
  [ESP32 DevKit V1 (ESP-WROOM-32 @ 240 MHz)]
  - ADC Input: GPIO 34 (ADC1_CHANNEL_6, 12-bit resolution: 0 - 4095)
  - Quantization Step: ~0.806 mV / LSB (11 dB attenuation, 0 - 3.3V full-scale)
  - Sampling Rate: 200 Hz (5000 µs interval via hardware timer interrupt)
  - Leads-Off Monitoring: GPIO 25 (LO-), GPIO 26 (LO+)
  - Chip Enable / Shutdown: GPIO 27 (SDN)
         │
  [ESP32 Firmware DSP Engine]
  - Digital Moving Average Filter (5-sample circular buffer)
  - Quiescent Baseline Calibration (30 seconds, 6000 samples)
  - Dynamic 5σ Threshold Comparison (|V_filt - μ| ≥ 5.0 * σ)
  - Transient Duration Validation (T_spike ≥ 40 ms)
  - Refractory Lockout Period (1500 ms)
         │
  [Telemetry & Real-Time Visualization]
  - USB UART Serial Stream: 115200 bps
  - HTML5 Canvas Oscilloscope (Dual Trace @ 60 FPS)
  - SQLite / JSON Local Database Persistence
```

---

## 3. Software Architecture Breakdown

### 3.1 Frontend (`/src`)
- **Framework:** React 19 + TypeScript + Vite
- **Styling:** Tailwind CSS (Scientific Laboratory Dark Charcoal theme: `#070b12`, `#111726`)
- **Real-Time Oscilloscope:** High-performance HTML5 Canvas requestAnimationFrame loop rendering dual 200 Hz traces from a bounded circular Ring Buffer.
- **State Management:** Reactive `SystemContext` orchestrating the 200 Hz simulation ticker, Web Serial API hardware bridge, DSP pipeline, and Web Audio synthesis.
- **Audio Feedback:** Real-time Web Audio API sine oscillator generating subtle acoustic feedback upon verified biological transients.

### 3.2 Backend Server (`/server`)
- **Runtime:** Node.js (v24+) + Express.js
- **Real-Time Protocol:** Socket.IO bidirectional telemetry forwarding
- **Data Layer:** Persistent file-based local database engine (`server/data/database.json`) storing plant profiles, calibration curves, detected events, and experiment results.
- **Export Endpoints:**
  - `GET /api/export/csv`: RFC-compliant CSV event log
  - `GET /api/export/json`: Comprehensive session archive

### 3.3 Embedded Firmware (`/firmware/esp32/HPI_Firmware.ino`)
- **Language:** Embedded C / C++ (Arduino ESP32 Core)
- **Interrupts:** Hardware Timer0 interrupt firing at 200 Hz (5000 µs period)
- **Ring Buffer:** 5-sample digital moving average filter
- **Calibration Routine:** Accumulates 6000 samples to compute quiescent mean ($\mu$) and standard deviation ($\sigma$).
- **Streaming Protocol:** Framed CSV packets over Serial UART at 115200 baud.

---

## 4. Academic Verification & Standards
- Conforms to **Volkov (2012)** *Plant Electrophysiology: Signaling and Responses*.
- High-Pass Filter corner set to **0.05 Hz** to prevent DC offset saturation.
- Low-Pass Filter corner set to **10.0 Hz** to strictly adhere to plant signal bandwidth and satisfy Nyquist criteria ($F_s = 200 \text{ Hz} \gg 2 \times 10 \text{ Hz}$).
- Dynamic 5-sigma ($5\sigma$) statistical threshold eliminates hardcoded bias, adapting automatically to individual plant impedance and environmental electrical noise floor.
