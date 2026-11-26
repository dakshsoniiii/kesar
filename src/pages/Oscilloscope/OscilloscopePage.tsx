import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { OscilloscopeCanvas } from '../../components/oscilloscope/OscilloscopeCanvas';
import {
  Activity,
  Play,
  Pause,
  Snowflake,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Grid,
  Sliders,
  Eye,
  EyeOff,
  Sparkles,
  Zap,
} from 'lucide-react';

export const OscilloscopePage: React.FC = () => {
  const {
    mode,
    ringBuffer,
    latestSample,
    isRunning,
    setIsRunning,
    isCalibrated,
    calibrationStats,
    hardwareDiagnostics,
    dspConfig,
    triggerStimulus,
    resetPlant,
  } = useSystem();

  const [timeWindow, setTimeWindow] = useState<number>(5); // 1, 5, 10, 30, 60
  const [voltageZoom, setVoltageZoom] = useState<number>(1.2);
  const [showRaw, setShowRaw] = useState<boolean>(true);
  const [showFiltered, setShowFiltered] = useState<boolean>(true);
  const [showThresholds, setShowThresholds] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [isFrozen, setIsFrozen] = useState<boolean>(false);

  // Live measurements
  const currentFilt = latestSample ? latestSample.filteredVoltage : 0;
  const currentRaw = latestSample ? latestSample.rawVoltage : 0;
  const currentAdc = latestSample ? latestSample.rawAdc : 0;
  const baseline = isCalibrated ? calibrationStats.mean : currentFilt;
  const peakDeviation = isCalibrated ? Math.abs(currentFilt - baseline) : 0;

  return (
    <div className="space-y-4">
      {/* Top Header & Instrumentation Toolbar */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-[#111726] border border-[#1e293b] rounded-xl p-4 shadow-lg">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              DIGITAL OSCILLOSCOPE — 200 HZ LABORATORY ACQUISITION
            </h1>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold ${
                mode === 'hardware'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              }`}
            >
              {mode === 'hardware' ? 'REAL HARDWARE STREAM' : 'SOFTWARE SIMULATION'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time differential bio-signal streaming, dual-channel trace analysis, and 5σ dynamic threshold gating.
          </p>
        </div>

        {/* Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pause / Resume */}
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border font-medium transition-colors ${
              isRunning
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRunning ? 'Pause Stream' : 'Resume'}</span>
          </button>

          {/* Freeze Waveform */}
          <button
            onClick={() => setIsFrozen(!isFrozen)}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border font-medium transition-colors ${
              isFrozen
                ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span>{isFrozen ? 'Unfreeze' : 'Freeze'}</span>
          </button>

          {/* Voltage Zoom Controls */}
          <div className="flex items-center bg-[#151c2e] border border-[#23324d] rounded-lg p-0.5">
            <button
              onClick={() => setVoltageZoom(prev => Math.min(4.0, prev + 0.3))}
              className="p-1.5 rounded hover:bg-slate-700 text-slate-300 transition-colors"
              title="Zoom In Voltage Axis"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono px-2 text-slate-300">
              {voltageZoom.toFixed(1)}x
            </span>
            <button
              onClick={() => setVoltageZoom(prev => Math.max(0.5, prev - 0.3))}
              className="p-1.5 rounded hover:bg-slate-700 text-slate-300 transition-colors"
              title="Zoom Out Voltage Axis"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setVoltageZoom(1.0)}
              className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors ml-0.5"
              title="Reset Zoom"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Grid Toggle */}
          <button
            onClick={() => setShowGrid(!showGrid)}
            className={`p-1.5 rounded-lg border transition-colors ${
              showGrid
                ? 'bg-slate-800 text-emerald-400 border-emerald-500/30'
                : 'bg-slate-900 text-slate-500 border-slate-800'
            }`}
            title="Toggle Oscilloscope Grid"
          >
            <Grid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Oscilloscope Screen Area */}
      <div className="bg-[#0b101c] border border-[#1e293b] rounded-xl p-4 shadow-xl space-y-3">
        {/* Secondary Sub-Bar: Timebase Selector & Trace Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          {/* Timebase Selection Buttons */}
          <div className="flex items-center gap-1.5 bg-[#111726] border border-[#23324d] rounded-lg p-1">
            <span className="text-slate-400 text-[10px] uppercase px-1.5">TIMEBASE:</span>
            {[1, 5, 10, 30, 60].map((t) => (
              <button
                key={t}
                onClick={() => setTimeWindow(t)}
                className={`px-2.5 py-1 rounded text-xs transition-colors ${
                  timeWindow === t
                    ? 'bg-emerald-500/25 text-emerald-300 font-bold border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t}s
              </button>
            ))}
          </div>

          {/* Trace Visibility Toggles */}
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer text-slate-300 hover:text-white select-none">
              <input
                type="checkbox"
                checked={showFiltered}
                onChange={e => setShowFiltered(e.target.checked)}
                className="rounded border-slate-700 text-emerald-500 focus:ring-0 bg-[#0d121e]"
              />
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block"></span>
              <span>Filtered Bio-Signal (CH1)</span>
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer text-slate-300 hover:text-white select-none">
              <input
                type="checkbox"
                checked={showRaw}
                onChange={e => setShowRaw(e.target.checked)}
                className="rounded border-slate-700 text-sky-500 focus:ring-0 bg-[#0d121e]"
              />
              <span className="w-2 h-2 rounded-full bg-sky-400 inline-block"></span>
              <span>Raw ADC (CH2)</span>
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer text-slate-300 hover:text-white select-none">
              <input
                type="checkbox"
                checked={showThresholds}
                onChange={e => setShowThresholds(e.target.checked)}
                className="rounded border-slate-700 text-amber-500 focus:ring-0 bg-[#0d121e]"
              />
              <span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span>
              <span>5σ Thresholds</span>
            </label>
          </div>
        </div>

        {/* Canvas Display Viewport */}
        <div className="h-[480px] w-full">
          <OscilloscopeCanvas
            ringBuffer={ringBuffer}
            timeWindowSeconds={timeWindow}
            voltageZoom={voltageZoom}
            showRaw={showRaw}
            showFiltered={showFiltered}
            showThresholds={showThresholds}
            showGrid={showGrid}
            isPaused={!isRunning}
            isFrozen={isFrozen}
          />
        </div>

        {/* Live Measurement Readout Footbar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 bg-[#111726] border border-[#1e293b] rounded-lg p-3 text-xs font-mono">
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase">Filtered Voltage</span>
            <span className="text-emerald-400 font-bold text-sm">
              {currentFilt.toFixed(1)} mV
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase">Raw 12-Bit ADC</span>
            <span className="text-sky-400 font-bold text-sm">
              {currentAdc} ({currentRaw.toFixed(1)} mV)
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase">Baseline (μ)</span>
            <span className="text-slate-200 font-bold text-sm">
              {isCalibrated ? `${baseline.toFixed(1)} mV` : 'Pending Cal'}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase">Noise Floor (σ)</span>
            <span className="text-slate-200 font-bold text-sm">
              {isCalibrated ? `${calibrationStats.stdDev.toFixed(2)} mV` : '—'}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase">Deviation</span>
            <span className={isCalibrated && peakDeviation > 50 ? 'text-amber-400 font-bold text-sm' : 'text-slate-300 font-bold text-sm'}>
              {isCalibrated ? `+${peakDeviation.toFixed(1)} mV (${(peakDeviation / (calibrationStats.stdDev || 1)).toFixed(1)}σ)` : 'Uncalibrated'}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase">Acquisition Rate</span>
            <span className="text-slate-200 font-bold text-sm">
              200.0 Hz (5000 µs)
            </span>
          </div>
        </div>
      </div>

      {/* Hardware ADC Saturation Warning */}
      {mode === 'hardware' && hardwareDiagnostics.isClipping && (
        <div className="bg-red-500/15 border border-red-500/40 rounded-xl px-4 py-3 text-xs font-mono text-red-200 flex items-center justify-between gap-3">
          <span>
            HARDWARE ADC CLIPPING: Raw ADC is pinned at <strong>{hardwareDiagnostics.latestRawAdc}</strong> ({hardwareDiagnostics.latestAdcMv?.toFixed(1) ?? '—'} mV). Waveform reflects actual saturated rail readings.
          </span>
          <span className="text-red-300 font-bold shrink-0">
            {hardwareDiagnostics.clippingPct}% Clipped
          </span>
        </div>
      )}

      {/* Quick Stimulus Control Row inside Oscilloscope */}
      {mode === 'simulation' && (
        <div className="flex items-center justify-between bg-[#111726] border border-[#1e293b] rounded-xl p-3 px-4">
          <span className="text-xs font-mono text-slate-400">
            Inject Synthetic Stimulus (Simulation Mode Only):
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => triggerStimulus('touch')}
              className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white font-mono transition-colors"
            >
              Touch (+240mV)
            </button>
            <button
              onClick={() => triggerStimulus('mechanical')}
              className="text-xs px-3 py-1.5 rounded-lg bg-cyan-600/80 hover:bg-cyan-600 text-white font-mono transition-colors"
            >
              Mechanical (+380mV)
            </button>
            <button
              onClick={() => triggerStimulus('temperature')}
              className="text-xs px-3 py-1.5 rounded-lg bg-amber-600/80 hover:bg-amber-600 text-white font-mono transition-colors"
            >
              Thermal (+320mV)
            </button>
            <button
              onClick={resetPlant}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono transition-colors"
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
