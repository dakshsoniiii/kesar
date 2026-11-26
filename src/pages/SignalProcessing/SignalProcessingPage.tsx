import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  Sliders,
  Activity,
  Binary,
  Waves,
  ShieldAlert,
  HelpCircle,
  RotateCcw,
  CheckCircle2,
  TrendingDown,
  Layers,
} from 'lucide-react';

export const SignalProcessingPage: React.FC = () => {
  const {
    dspConfig,
    updateDSPConfig,
    latestSample,
    calibrationStats,
    ringBuffer,
  } = useSystem();

  // Local draft state for filters
  const [hpf, setHpf] = useState<number>(dspConfig.hpfCornerHz);
  const [lpf, setLpf] = useState<number>(dspConfig.lpfCornerHz);
  const [maWindow, setMaWindow] = useState<number>(dspConfig.movingAverageWindow);
  const [sigmaMultiplier, setSigmaMultiplier] = useState<number>(dspConfig.sigmaMultiplier);
  const [minDurationMs, setMinDurationMs] = useState<number>(dspConfig.minTransientDurationMs);

  const handleApplyConfig = () => {
    updateDSPConfig({
      hpfCornerHz: hpf,
      lpfCornerHz: lpf,
      movingAverageWindow: maWindow,
      sigmaMultiplier: sigmaMultiplier,
      minTransientDurationMs: minDurationMs,
    });
  };

  const handleResetDefaults = () => {
    setHpf(0.05);
    setLpf(10.0);
    setMaWindow(5);
    setSigmaMultiplier(5.0);
    setMinDurationMs(40);
    updateDSPConfig({
      hpfCornerHz: 0.05,
      lpfCornerHz: 10.0,
      movingAverageWindow: 5,
      sigmaMultiplier: 5.0,
      minTransientDurationMs: 40,
    });
  };

  // Recent 100 samples for noise distribution histogram calculation
  const recentSamples = ringBuffer.getRecent(150);
  const baseline = calibrationStats.mean;
  const deviations = recentSamples.map(s => s.filteredVoltage - baseline);

  // Compute a simple 7-bin histogram around baseline
  const binEdges = [-40, -25, -10, 0, 10, 25, 40];
  const binCounts = [0, 0, 0, 0, 0, 0, 0];
  deviations.forEach(d => {
    if (d < -25) binCounts[0]++;
    else if (d < -10) binCounts[1]++;
    else if (d < 0) binCounts[2]++;
    else if (d < 10) binCounts[3]++;
    else if (d < 25) binCounts[4]++;
    else if (d < 40) binCounts[5]++;
    else binCounts[6]++;
  });
  const maxBinCount = Math.max(1, ...binCounts);

  const rawVolt = latestSample ? latestSample.rawVoltage : 1650;
  const filtVolt = latestSample ? latestSample.filteredVoltage : 1650;
  const noiseResidual = Math.abs(rawVolt - filtVolt);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              SIGNAL PROCESSING LABORATORY (DSP BENCH)
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real mathematical digital filtering, IIR bandpass stages, baseline estimation, and 5σ dynamic thresholding.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Project Defaults</span>
          </button>
          <button
            onClick={handleApplyConfig}
            className="flex items-center gap-1.5 text-xs px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-semibold shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Apply Filter Coefficients</span>
          </button>
        </div>
      </div>

      {/* Interactive Filter Configuration Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Stage 1: High-Pass Filter */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-slate-200">HIGH-PASS FILTER (HPF)</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              DC BLOCK
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Eliminates slow electrochemical polarization drift at the electrode-plant contact surface.
          </p>
          <div className="space-y-1.5 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Corner Frequency:</span>
              <span className="text-emerald-400 font-bold">{hpf.toFixed(2)} Hz</span>
            </div>
            <input
              type="range"
              min="0.01"
              max="0.5"
              step="0.01"
              value={hpf}
              onChange={e => setHpf(parseFloat(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0.01 Hz</span>
              <span className="text-slate-400">Default: 0.05 Hz</span>
              <span>0.50 Hz</span>
            </div>
          </div>
        </div>

        {/* Stage 2: Low-Pass Filter */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-slate-200">LOW-PASS FILTER (LPF)</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              NOISE SUPPR
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Attenuates high-frequency muscle artifacts, radio frequency interference, and 50/60 Hz mains hum.
          </p>
          <div className="space-y-1.5 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Corner Frequency:</span>
              <span className="text-cyan-400 font-bold">{lpf.toFixed(1)} Hz</span>
            </div>
            <input
              type="range"
              min="2"
              max="30"
              step="1"
              value={lpf}
              onChange={e => setLpf(parseFloat(e.target.value))}
              className="w-full accent-cyan-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>2.0 Hz</span>
              <span className="text-slate-400">Default: 10.0 Hz</span>
              <span>30.0 Hz</span>
            </div>
          </div>
        </div>

        {/* Stage 3: Moving Average Window */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-slate-200">MOVING AVERAGE (MA)</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
              SMOOTHING
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Secondary FIR digital smoothing running directly inside the FreeRTOS loop on ESP32.
          </p>
          <div className="space-y-1.5 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Window Length (N):</span>
              <span className="text-purple-400 font-bold">{maWindow} samples</span>
            </div>
            <input
              type="range"
              min="1"
              max="20"
              step="1"
              value={maWindow}
              onChange={e => setMaWindow(parseInt(e.target.value, 10))}
              className="w-full accent-purple-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>1 (Off)</span>
              <span className="text-slate-400">Default: 5 (25 ms)</span>
              <span>20 (100 ms)</span>
            </div>
          </div>
        </div>

        {/* Stage 4: Dynamic Threshold Multiplier */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-slate-200">THRESHOLD MULTIPLIER</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
              DETECTION
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Dynamic threshold distance from baseline: Vth = μ ± k·σ.
          </p>
          <div className="space-y-1.5 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Sigma Multiplier (k):</span>
              <span className="text-amber-400 font-bold">{sigmaMultiplier.toFixed(1)}σ</span>
            </div>
            <input
              type="range"
              min="2.0"
              max="8.0"
              step="0.5"
              value={sigmaMultiplier}
              onChange={e => setSigmaMultiplier(parseFloat(e.target.value))}
              className="w-full accent-amber-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>2.0σ</span>
              <span className="text-slate-400">Target: 5.0σ</span>
              <span>8.0σ</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Signal Comparison & Noise Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Real-time Math Diagnostics */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Binary className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              QUANTIZATION & NOISE ANALYSIS
            </h2>
          </div>

          <div className="space-y-3 text-xs font-mono">
            <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Raw Input (with noise):</span>
                <span className="text-sky-400 font-bold">{rawVolt.toFixed(1)} mV</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Filtered Output:</span>
                <span className="text-emerald-400 font-bold">{filtVolt.toFixed(1)} mV</span>
              </div>
              <div className="flex justify-between border-t border-[#1e293b] pt-1.5">
                <span className="text-slate-400">Attenuated Noise Spike:</span>
                <span className="text-amber-400 font-bold">{noiseResidual.toFixed(2)} mV</span>
              </div>
            </div>

            <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3 space-y-1.5 text-[11px]">
              <div className="text-slate-400 font-semibold uppercase text-[10px]">
                ADC Specifications (GPIO34)
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Resolution:</span>
                <span className="text-slate-300">12-Bit (4096 discrete steps)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Full-Scale Voltage:</span>
                <span className="text-slate-300">0.00 V to 3.30 V</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">LSB Step Size:</span>
                <span className="text-emerald-400">~0.806 mV / LSB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Quantization Error:</span>
                <span className="text-slate-300">±0.403 mV (±0.5 LSB)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Noise Distribution Histogram */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
                NOISE DISTRIBUTION HISTOGRAM
              </h2>
            </div>
            <span className="text-[10px] font-mono text-slate-400">Gaussian Fit</span>
          </div>

          <p className="text-xs text-slate-400">
            Probability density of quiescent baseline fluctuations around the virtual reference (1650 mV).
          </p>

          {/* Bar Chart Representation */}
          <div className="h-44 flex items-end justify-between gap-2 pt-4 px-2">
            {binCounts.map((count, i) => {
              const heightPct = Math.max(5, (count / maxBinCount) * 100);
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[9px] font-mono text-slate-400">{count}</span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t transition-all ${
                      i === 3
                        ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                        : 'bg-emerald-500/40'
                    }`}
                  ></div>
                  <span className="text-[8px] font-mono text-slate-500 truncate">
                    {binEdges[i]}mV
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between text-[10px] font-mono text-slate-400 pt-2 border-t border-[#1e293b]">
            <span>Mean (μ): {calibrationStats.mean.toFixed(1)} mV</span>
            <span>Std Dev (σ): {calibrationStats.stdDev.toFixed(2)} mV</span>
          </div>
        </div>

        {/* Mathematical Formulation Technical Documentation */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-purple-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              MATHEMATICAL FORMULATIONS
            </h2>
          </div>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
              <span className="text-[10px] font-mono text-emerald-400 font-bold block mb-1">
                1. Moving Average Filter:
              </span>
              <code className="text-[11px] font-mono text-slate-200 block">
                y[n] = (1 / N) * ∑(k=0..N-1) x[n - k]
              </code>
            </div>

            <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
              <span className="text-[10px] font-mono text-cyan-400 font-bold block mb-1">
                2. 2nd-Order Butterworth IIR Filter:
              </span>
              <code className="text-[11px] font-mono text-slate-200 block">
                H(s) = 1 / (s² + √2·s + 1)
              </code>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Mapped to Z-domain via Bilinear Transform: s = 2/T * (1 - z⁻¹)/(1 + z⁻¹).
              </span>
            </div>

            <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
              <span className="text-[10px] font-mono text-amber-400 font-bold block mb-1">
                3. Dynamic 5σ Threshold Comparison:
              </span>
              <code className="text-[11px] font-mono text-slate-200 block">
                |V_filt[n] - μ_baseline| ≥ 5.0 * σ_noise
              </code>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Transient validation condition: duration T_spike ≥ 40 ms.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
