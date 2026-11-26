# HUMAN PLANT INTERACTION DEVICE (HPI) — USER MANUAL

## 1. Getting Started
The HPI Scientific Instrument Platform runs completely locally without requiring internet connectivity, paid cloud subscriptions, or external AI APIs.

### 1.1 Prerequisites
- **Node.js** v18.0+ or v24.0+
- Modern Web Browser (Google Chrome, Microsoft Edge, or Firefox)

### 1.2 Starting the System
1. In the terminal, execute:
   ```bash
   npm run dev
   ```
2. Open your web browser to:
   ```
   http://localhost:5173
   ```
3. The Command Center dashboard will display live 200 Hz simulated bio-signal telemetry.

---

## 2. Navigating the Instrument Modules

### Module A — Command Center
- Live system status, virtual ESP32 uptime, and pipeline diagram:
  `PLANT → ELECTRODES → AD8232 → ESP32 → DSP → DETECTION → ALERT`
- Click any block in the pipeline to view full electrical and signal processing specifications.
- Instantaneous stimulus action buttons allow quick testing directly from the dashboard.

### Module B — Digital Oscilloscope
- **Timebase Controls:** Select between 1s, 5s, 10s, 30s, or 60s windows.
- **Trace Selectors:** Toggle Channel 1 (Filtered Bio-Signal), Channel 2 (Raw 12-Bit ADC), and Dynamic 5σ Threshold bounds.
- **Zoom & Freeze:** Adjust vertical voltage scale (0.5x to 4.0x) or freeze waveform for examination.
- **Interactive Cursor:** Hover mouse crosshair over waveform for voltage and ADC count readouts.

### Module C — Plant Signal Simulator
- Choose from 9 pre-calibrated physiological and environmental scenarios (Gentle Touch, Mechanical Stimulation, Thermal Shock, Wounding VP, 50 Hz Hum, Electrochemical Drift, Lead Disconnection).
- Or use the **Custom Parametric Synthesizer** to configure custom amplitude, rise time, decay time, and noise floor.

### Module D — Signal Processing Laboratory
- Adjust High-Pass corner frequency ($0.05 \text{ Hz}$), Low-Pass corner frequency ($10 \text{ Hz}$), Moving Average window ($N=5$), and Sigma Multiplier ($5\sigma$).
- Observe real-time Gaussian noise distribution histogram and quantization step calculations.

### Module E — Calibration Center
- Run the standard **30-second Quiescent Baseline Calibration** (6000 samples @ 200 Hz) to establish baseline mean ($\mu$) and standard deviation ($\sigma$).
- Or toggle **Accelerated Demo Mode (3s)** for rapid examiner presentations.

### Module F — Hardware Digital Twin
- View the 2D Top View, Bottom Copper Plane, interactive 3D Assembly, and full Schematic Wiring Table.
- Inspect the high-resolution **ESP32 Plant Sensor PCB Infographic**.
- Click any microcontroller or AD8232 pin to inspect live signal specs, voltage ranges, and connection health.

### Module G — Virtual ESP32 Controller
- Monitor FreeRTOS CPU load, free heap memory, and 115200 baud serial monitor output.
- Start, stop, or reboot the virtual ESP32 microcontroller.

### Module H — Live Hardware Connection
- Connect a physical ESP32 DevKit V1 via USB UART using the Web Serial API.
- Download the complete verified Arduino C++ firmware (`HPI_Firmware.ino`).

### Module I — Event Detection & Alerts
- Real-time catalog of all confirmed bio-electrical transients.
- Acknowledge alerts, search and filter by stimulus type, or export to CSV.

### Module J — Analytics & Laboratory Reports
- Review performance targets (SNR > 10:1, Correlation > 95%, Latency < 50 ms).
- Click **"View Full Laboratory Report"** to inspect and print the academic submission document.

### Module K — Plant Profile Management
- Register, edit, and switch between plant specimens (e.g. Saffron / *Crocus sativus*).

### Module L — Experiment Laboratory
- Run automated multi-trial stimulus tests with ground-truth validation.
