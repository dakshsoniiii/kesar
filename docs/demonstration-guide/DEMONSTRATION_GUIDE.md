# FINAL-YEAR PROJECT EXAMINER DEMONSTRATION GUIDE

This step-by-step walkthrough is designed for project viva, internal evaluations, and external examiner reviews.

---

## Interactive Guided Tour in UI
The software includes a built-in **Examiner Demo Tour**. Click the purple **"Examiner Demo Tour"** button in the top navigation bar to activate the interactive 18-step guide directly on screen.

---

## 18-Step Manual Demonstration Sequence

1. **Open Command Center:**
   - Review the complete instrumentation pipeline from **PLANT** to **ALERT**.
   - Click the **ESP32** block to show the 12-bit ADC and 200 Hz hardware timer specs.
   - Click the **AD8232** block to show the instrumentation gain ($G=1100$) and 0.05 - 10 Hz bandpass filter.

2. **Inspect Virtual ESP32 DevKit V1:**
   - Navigate to **Virtual ESP32 DevKit** in the sidebar.
   - Show the live serial monitor running at 115200 baud, FreeRTOS CPU load, and uptime counter.

3. **Verify Botanical Specimen Profile:**
   - Open **Plant Profiles**.
   - Show the active specimen: **Kesar Saffron Specimen #1** (*Crocus sativus*).
   - Point out the 3-electrode configuration: Upper Leaf (+ Differential), Lower Stem (- Differential), and Soil Root Reference.

4. **Electrode Connectivity Check:**
   - Open **Hardware Digital Twin**.
   - Select pin `GPIO34` and pins `LO-` / `LO+`.
   - Confirm connection status is nominal and show the high-resolution PCB infographic reference.

5. **Perform Baseline Calibration:**
   - Navigate to **Calibration Center**.
   - Explain the 30-second quiescent acquisition at 200 Hz ($30 \times 200 = 6000 \text{ samples}$).
   - Click **"Start Calibration"** (or enable **"Accelerated Demo Mode (3s)"** if time is limited).
   - Observe the progress bar and real-time calculation of baseline mean ($\mu \approx 1650 \text{ mV}$) and noise standard deviation ($\sigma \approx 14.5 \text{ mV}$).
   - Verify the dynamic $5\sigma$ thresholds: $\text{Upper} = \mu + 5\sigma \approx 1722.5 \text{ mV}$, $\text{Lower} = \mu - 5\sigma \approx 1577.5 \text{ mV}$.

6. **Acquire Live Signal on Digital Oscilloscope:**
   - Navigate to **Digital Oscilloscope**.
   - Show the continuous dual-channel stream: Emerald line is the filtered bio-signal; Sky blue line is the raw 12-bit ADC input.
   - Show the dashed amber lines representing the dynamic $5\sigma$ thresholds.

7. **Inject Simulated Biological Stimulus:**
   - Click the **"Touch (+240mV)"** button on the oscilloscope or open the **Signal Simulator**.
   - Observe the instantaneous rapid depolarization spike (rise time $\approx 90 \text{ ms}$) followed by exponential repolarization with biphasic recovery.

8. **Execute 5-Sigma Detection:**
   - Point out how the waveform crosses the upper threshold bound.
   - Explain the transient validation criteria ($T_{\text{spike}} \ge 40 \text{ ms}$) which prevents single-sample glitch triggers.
   - Notice the red event marker rendered on the oscilloscope trace.

9. **Verify Instantaneous Event Alert:**
   - Hear the synthesized Web Audio chime.
   - Check the virtual serial monitor output: `[EVENT] Plant Stimulus Detected | Peak: 1894.4 mV | Dev: +244.4 mV (16.8 sigma)`.

10. **Examine Event History:**
    - Navigate to **Event Detection & Alerts**.
    - Review the recorded event row with exact timestamp, peak voltage, deviation, duration, and detection latency ($\approx 42 \text{ ms}$).
    - Click the checkmark to acknowledge the alert.

11. **Analyze Mathematical DSP Bench:**
    - Open **Signal Processing Lab**.
    - Show the moving average filter, 2nd-order Butterworth IIR filters, and the Gaussian noise distribution histogram.
    - Adjust the LPF slider to demonstrate frequency response adjustments.

12. **Run Controlled Repeatability Experiment:**
    - Open **Experiment Laboratory**.
    - Set 10 automated trials of the Touch stimulus.
    - Click **"Run Automated Trials"** and observe the ground-truth validation achieving $>95\%$ spike correlation with mean response latency under 50 ms.

13. **Generate Official Final-Year Capstone Report:**
    - Open **Analytics & Reports**.
    - Click **"View Full Laboratory Report"**.
    - Present the complete academic submission report displaying university credentials (Medi-Caps University, Indore), student names, faculty guide (Prof. Neha Kapil), hardware parameters, calibration results, and conclusions.
    - Click **"Print Report"** to show instant PDF readiness.
