# HUMAN PLANT INTERACTION DEVICE (HPI)
### Advanced Plant Bio-Electrical Signal Acquisition & Monitoring Platform
**Final Year B.Tech Electronics Engineering Capstone Project**  
*Department of Electronics Engineering — Medi-Caps University, Indore (April-2026)*

---

## 1. Project Overview
The **Human Plant Interaction Device (HPI)** is an advanced software platform and digital twin designed to digitally represent, simulate, monitor, and analyze the complete electronic signal acquisition chain of plant bio-potentials.

Plants communicate and respond to external stimuli (touch, temperature, wounding, environmental changes) through subtle extracellular electrical potential differences known as **Action Potentials (AP)** and **Variation Potentials (VP)**. Capturing these microvolt-level signals requires an instrumentation amplifier with high Common-Mode Rejection Ratio (CMRR), precise analog bandpass filtering, high-resolution ADC quantization, and dynamic statistical thresholding.

This project implements a complete, scientifically rigorous digital twin of the **ESP32 DevKit V1** and **AD8232 Bio-Signal Front-End**, capable of autonomous simulation as well as physical hardware connectivity via the Web Serial API.

---

## 2. Engineering Architecture & Hardware Specifications

```
Plant (Crocus sativus) 
   → Stainless Steel Electrodes (Signal 1: Upper Leaf, Signal 2: Stem, Ref: Soil)
   → AD8232 Bio-Signal Amplifier (G = 1100, 0.05 Hz HPF, 10 Hz LPF, 1.65V Virtual Ref)
   → ESP32 DevKit V1 (GPIO34 ADC1_CH6, 12-Bit, 200 Hz Hardware Timer Interrupt)
   → Digital Signal Processing (Moving Average Filter, 30s Quiescent Calibration)
   → Dynamic 5σ Threshold Detection (|V - μ| ≥ 5.0 * σ, T_spike ≥ 40 ms)
   → Instantaneous Low-Latency Telemetry & Local Persistence
```

### Key Technical Specifications:
- **Sampling Frequency:** 200 Hz ($T_s = 5000 \ \mu\text{s}$) via hardware timer interrupt.
- **ADC Resolution:** 12-Bit ($0 - 4095$ counts, $3300\text{ mV}$ full-scale, $\sim 0.806\text{ mV/LSB}$).
- **Analog Front-End Gain:** Fixed $G = 1100$ instrumentation amplifier.
- **Analog Bandpass:** $0.05\text{ Hz}$ High-Pass (DC blocking) to $10.0\text{ Hz}$ Low-Pass (50/60 Hz mains rejection).
- **Digital Smoothing:** $5$-sample circular moving average filter.
- **Baseline Calibration:** $30$-second quiescent baseline acquisition ($6000\text{ samples}$) calculating mean $\mu$ and standard deviation $\sigma$.
- **Detection Algorithm:** Dynamic $5\sigma$ thresholding with $\ge 40\text{ ms}$ transient duration gating and $1500\text{ ms}$ refractory lockout.
- **Detection Latency:** $< 50\text{ ms}$ from stimulus onset.
- **SNR Achievement:** $> 10:1$ ($> 24\text{ dB}$).

---

## 3. Technology Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React, HTML5 Canvas.
- **Backend:** Node.js, Express.js, Socket.IO, Persistent JSON/SQLite Local Database.
- **Hardware Interface:** Web Serial API (USB UART @ 115200 bps).
- **Firmware:** Embedded C++ Arduino Core (`firmware/esp32/HPI_Firmware.ino`).
- **Testing:** Vitest for DSP and mathematical simulation unit testing.

---

## 4. Installation & Local Execution

### Prerequisites:
- Node.js (v18+ or v24+)
- npm (v10+)

### Setup:
```bash
# Clone or navigate to the repository
cd kesar

# Install all dependencies
npm install

# Start both frontend and backend concurrently
npm run dev
```

The application will start on:
- **Frontend Dashboard:** [http://localhost:5173](http://localhost:5173)
- **Backend REST API:** [http://localhost:3001/api/status](http://localhost:3001/api/status)

---

## 5. Dual Operating Modes

### 5.1 Simulation Mode (Default)
Operates completely standalone without requiring any physical equipment. The deterministic simulation engine generates realistic synthetic action potentials and variation potentials matching biological mathematical formulations.

### 5.2 Real Hardware Mode
Plug an ESP32 DevKit V1 into your computer's USB port, navigate to **Live Hardware (Serial)** in the dashboard, and click **"Select & Connect ESP32 Port"**. The system connects natively using the Web Serial API and parses incoming 200 Hz `$HPI` telemetry frames in real-time.

---

## 6. Testing & Mathematical Verification

Unit tests verify the mathematical accuracy of 12-bit ADC quantization, moving average filters, 2nd-order Butterworth IIR filters, quiescent baseline calibration, and 5σ transient detection:

```bash
# Run unit tests
npm test
```

---

## 7. Exporting Results & Academic Reports
- **CSV Datasets:** Download confirmed event data with timestamps, peak voltages, and deviations via `/api/export/csv`.
- **JSON Telemetry:** Export entire session archives with metadata via `/api/export/json`.
- **Printable Laboratory Session Report:** Navigate to **Analytics & Reports** and click **"View Full Laboratory Report"** to inspect and print the academic submission document.

---

## 8. Academic Project Team & Credits
- **University:** Medi-Caps University, Indore — Faculty of Engineering
- **Department:** Department of Electronics Engineering
- **Student Team:**
  - Daksh Soni (EN23EL301030)
  - Neeraj Bhati (EN23EL301060)
  - Aryan Malviya (EN23EL301023)
  - Aklank Pancholi (EN23EL301013)
- **Faculty Guide:** Prof. Neha Kapil, Assistant Professor, Department of Electronics Engineering
- **Academic Year:** 2026
