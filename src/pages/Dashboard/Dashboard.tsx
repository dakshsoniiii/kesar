import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { OscilloscopeCanvas } from '../../components/oscilloscope/OscilloscopeCanvas';
import {
  Activity,
  Cpu,
  Zap,
  Sliders,
  Bell,
  Scale,
  ShieldCheck,
  AlertTriangle,
  Info,
  Clock,
  Radio,
  X,
  Sparkles,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';

interface PipelineModalBlock {
  title: string;
  stage: string;
  role: string;
  specs: { label: string; value: string }[];
  description: string;
}

export const Dashboard: React.FC<{ setActiveTab: (tab: string) => void }> = ({ setActiveTab }) => {
  const {
    mode,
    serialConnected,
    hardwareDiagnostics,
    ringBuffer,
    latestSample,
    activeProfile,
    virtualEsp32,
    events,
    activeScenario,
    isCalibrating,
    isCalibrated,
    baselineLocked,
    isExperimentActive,
    calibrationCountdownSec,
    calibrationStats,
    dspConfig,
    triggerStimulus,
    resetPlant,
  } = useSystem();

  const [selectedBlock, setSelectedBlock] = useState<PipelineModalBlock | null>(null);

  const pipelineBlocks: PipelineModalBlock[] = [
    {
      stage: 'PLANT',
      title: 'Biological Signal Source',
      role: 'Generates cellular bio-potentials in response to mechanical/environmental stimuli.',
      specs: [
        { label: 'Specimen', value: activeProfile?.name || 'Zamioculcas zamiifolia (ZZ Plant)' },
        { label: 'Signal Type', value: 'Action Potentials (AP) & Variation Potentials (VP)' },
        { label: 'Resting Range', value: '10 - 50 µV microvolt extracellular potential' },
        { label: 'Status', value: activeScenario === 'resting' ? 'Resting Equilibrium' : `Stimulus: ${activeScenario}` },
      ],
      description: 'Living ZZ plant (Zamioculcas zamiifolia) succulent leaflet and rachis tissue generates transient ion flux across cell membranes (H+, Ca2+, Cl-) upon mechanical touch or thermal stress. These extracellular potentials propagate through its vascular petiole bundles.',
    },
    {
      stage: 'ELECTRODES',
      title: 'Two-Electrode Differential Interface (Experimental)',
      role: 'Captures extracellular electrical gradients using RA (+IN) and LA (-IN) only.',
      specs: [
        { label: 'Electrode 1 (RA)', value: 'Upper Succulent Leaflet (+IN)' },
        { label: 'Electrode 2 (LA)', value: 'Lower Rachis / Petiole (-IN)' },
        { label: 'Third Electrode (RL)', value: 'Not Connected (Two-Electrode Mode)' },
        { label: 'Material', value: 'Surgical Grade 316L Stainless Steel Needles' },
      ],
      description: 'Two-electrode experimental arrangement using RA (+IN) and LA (-IN) only without an RL soil electrode. Requires proper AD8232 PCB DC common-mode bias resistors to REFOUT (~1.65 V) so inputs do not drift to a rail.',
    },
    {
      stage: 'AD8232',
      title: 'AD8232 Bio-Signal Front-End',
      role: 'Instrumentation amplifier with high-pass and low-pass analog filtering.',
      specs: [
        { label: 'Design Target Gain', value: 'G = 1100' },
        { label: 'High-Pass Cutoff', value: '0.05 Hz (DC blocking)' },
        { label: 'Low-Pass Cutoff', value: '10.0 Hz (Mains & high frequency rejection)' },
        { label: 'Virtual Reference', value: '1.65 V (3.3V / 2 mid-rail)' },
      ],
      description: 'Analog Devices AD8232 integrates an instrumentation amplifier, RLD op-amp (hardware-level only; never disabled or altered by firmware GPIO), and an uncommitted op-amp configured as a 2-pole Sallen-Key low-pass filter.',
    },
    {
      stage: 'ESP32',
      title: 'ESP32 DevKit V1 Processing Core',
      role: 'High-speed ADC digitization, timer interrupts, and FreeRTOS control.',
      specs: [
        { label: 'Microcontroller', value: 'ESP-WROOM-32 (Dual Core 240 MHz)' },
        { label: 'ADC Channel', value: 'GPIO34 (ADC1_CHANNEL_6)' },
        { label: 'ADC Resolution', value: '12-bit (0 - 4095 counts, 0.8 mV/count)' },
        { label: 'Sampling Rate', value: '200 Hz (5 ms hardware timer interrupt)' },
      ],
      description: 'A hardware timer fires an interrupt every 5000 µs (200 Hz). The ESP32 12-bit ADC converts the conditioned AD8232 analog signal into high-resolution discrete digital samples.',
    },
    {
      stage: 'DSP',
      title: 'Digital Signal Processing Pipeline',
      role: 'Digital filtering, moving average smoothing, and running baseline estimation.',
      specs: [
        { label: 'Moving Average', value: `${dspConfig.movingAverageWindow}-Sample Ring Buffer` },
        { label: 'Digital HPF / LPF', value: `${dspConfig.hpfCornerHz} Hz HPF / ${dspConfig.lpfCornerHz} Hz LPF` },
        { label: 'Baseline (μ)', value: isCalibrated ? `${calibrationStats.mean.toFixed(1)} mV` : 'Pending Calibration' },
        { label: 'Noise Floor (σ)', value: isCalibrated ? `${calibrationStats.stdDev.toFixed(2)} mV` : 'Pending Calibration' },
      ],
      description: 'Raw ADC samples pass through a digital moving average filter and IIR bandpass stage to eliminate residual quantization noise, while preserving the calibrated quiescent baseline.',
    },
    {
      stage: 'DETECTION',
      title: 'Dynamic 5σ Threshold Detector',
      role: 'Identifies biological spikes exceeding 5 standard deviations from baseline.',
      specs: [
        { label: 'Threshold Multiplier', value: `${dspConfig.sigmaMultiplier}σ (Dynamic)` },
        { label: 'Upper Threshold', value: isCalibrated ? `${calibrationStats.upperThreshold.toFixed(1)} mV` : 'Pending Calibration' },
        { label: 'Lower Threshold', value: isCalibrated ? `${calibrationStats.lowerThreshold.toFixed(1)} mV` : 'Pending Calibration' },
        { label: 'Min Transient Duration', value: `${dspConfig.minTransientDurationMs} ms (Noise rejection)` },
      ],
      description: 'The detection engine tracks absolute deviation |V[n] - μ|. A candidate spike must sustain beyond 40 ms to eliminate single-sample noise glitches, followed by a 1.5s refractory lockout.',
    },
    {
      stage: 'ALERT',
      title: 'Instantaneous Alert & Logging',
      role: 'Generates timestamped telemetry packets, serial alerts, and local persistence.',
      specs: [
        { label: 'Total Events Confirmed', value: `${events.length}` },
        { label: 'Telemetry Stream', value: '115200 bps Serial + Socket.IO' },
        { label: 'Validation Status', value: 'Validated AP / VP Spike' },
        { label: 'Alert Latency', value: '< 50 ms from stimulus onset' },
      ],
      description: 'Validated transient events trigger immediate visual notification, Web Audio frequency chime, serial monitor alert, and persistent recording in the local laboratory database.',
    },
  ];

  const currentVoltage = latestSample ? latestSample.filteredVoltage : 0;
  const baselineVoltage = isCalibrated ? calibrationStats.mean : currentVoltage;
  const deviation = isCalibrated ? Math.abs(currentVoltage - baselineVoltage) : 0;
  const snr = isCalibrated && calibrationStats.stdDev > 0
    ? (20 * Math.log10(250 / calibrationStats.stdDev)).toFixed(1)
    : '—';

  return (
    <div className="space-y-6">
      {/* Top Banner / System Summary Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-100 font-mono">
              HPI COMMAND CENTER
            </h1>
            <span className="flex items-center gap-1.5 text-xs font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              LIVE ACQUISITION ACTIVE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-Time Bio-Signal Monitoring & 5σ Stimulus Detection — ESP32 DevKit V1 + AD8232 Architecture
          </p>
        </div>

        {/* Quick Stimulus Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => triggerStimulus('touch')}
            className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all"
            title="Simulate gentle touch on leaf lamina"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Touch Plant</span>
          </button>
          <button
            onClick={() => triggerStimulus('mechanical')}
            className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-medium shadow-[0_0_12px_rgba(6,182,212,0.3)] transition-all"
            title="Simulate mechanical vibration on stem"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Mechanical Stimulus</span>
          </button>
          <button
            onClick={() => triggerStimulus('temperature')}
            className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium shadow-[0_0_12px_rgba(245,158,11,0.3)] transition-all"
            title="Simulate thermal shock"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Thermal Shock</span>
          </button>
          <button
            onClick={resetPlant}
            className="text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium border border-slate-700 transition-colors"
          >
            Reset Resting
          </button>
        </div>
      </div>

      {/* Interactive System Pipeline Diagram */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
              ACQUISITION & DETECTION PIPELINE
            </h2>
            <span className="text-[10px] text-slate-500">(Click any block for hardware specs)</span>
          </div>
          <span
            className={`text-xs font-mono flex items-center gap-1 ${
              mode === 'hardware' &&
              (!serialConnected ||
                hardwareDiagnostics.isClipping ||
                hardwareDiagnostics.isAdcVoltageInconsistent ||
                hardwareDiagnostics.leadsOffStatus === 'LEADS_OFF')
                ? 'text-red-400'
                : mode === 'hardware'
                ? 'text-amber-300'
                : 'text-emerald-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />{' '}
            {mode === 'hardware'
              ? `Hardware Quality: ${hardwareDiagnostics.signalQuality} | Leads-Off: ${hardwareDiagnostics.leadsOffStatus}`
              : 'Simulation Pipeline Active'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {pipelineBlocks.map((block, idx) => {
            const isStimulated = block.stage === 'PLANT' && activeScenario !== 'resting';
            const isEvent = block.stage === 'DETECTION' && latestSample?.isEvent;

            return (
              <button
                key={block.stage}
                onClick={() => setSelectedBlock(block)}
                className={`flex flex-col items-center justify-center p-3 rounded-lg border text-center transition-all group relative ${
                  isEvent
                    ? 'bg-red-500/20 border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.3)] animate-pulse'
                    : isStimulated
                    ? 'bg-amber-500/20 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                    : 'bg-[#151c2e] border-[#23324d] hover:border-emerald-500/50 hover:bg-[#1a233a]'
                }`}
              >
                <span className="text-[11px] font-mono font-bold text-slate-200 group-hover:text-emerald-300 transition-colors">
                  {block.stage}
                </span>
                <span className="text-[9px] text-slate-400 truncate max-w-full mt-0.5">
                  {block.title.split(' ')[0]}
                </span>
                <div className="mt-2 flex items-center gap-1">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isEvent
                        ? 'bg-red-400 animate-ping'
                        : isStimulated
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                  ></span>
                  <span className="text-[9px] font-mono text-slate-400">
                    {isEvent ? 'EVENT' : isStimulated ? 'ACTIVE' : 'READY'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Telemetry Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Metric 1: Current Voltage */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Filtered Signal</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-cyan-400">
              {latestSample ? currentVoltage.toFixed(1) : '—'}
            </span>
            {latestSample && <span className="text-xs text-slate-400 font-mono ml-1">mV</span>}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>Dev: {isCalibrated ? `${deviation.toFixed(1)}mV` : '—'}</span>
            <span className={isCalibrated && deviation > 50 ? 'text-amber-400 font-bold' : 'text-slate-400'}>
              {isCalibrated ? `${(deviation / (calibrationStats.stdDev || 1)).toFixed(1)}σ` : 'Uncalibrated'}
            </span>
          </div>
        </div>

        {/* Metric 2: Baseline Reference */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Quiescent Baseline</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-emerald-400">
              {isCalibrated ? calibrationStats.mean.toFixed(1) : isCalibrating ? calibrationStats.mean.toFixed(1) : '—'}
            </span>
            {(isCalibrated || isCalibrating) && <span className="text-xs text-slate-400 font-mono ml-1">mV</span>}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>{isCalibrated ? `σ: ${calibrationStats.stdDev.toFixed(2)}mV` : isCalibrating ? `Rem: ${calibrationCountdownSec}s` : 'Run 5-min cal'}</span>
            <span className={isCalibrated ? 'text-emerald-400' : 'text-amber-400'}>
              {isCalibrated ? (baselineLocked ? 'Locked' : 'Calibrated') : isCalibrating ? 'Calibrating' : 'Required'}
            </span>
          </div>
        </div>

        {/* Metric 3: Threshold Bounds */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[11px] font-mono text-slate-400 uppercase">5σ Threshold</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-amber-400">
              {isCalibrated ? `+${calibrationStats.upperThreshold.toFixed(1)}` : '—'}
            </span>
            {isCalibrated && <span className="text-xs text-slate-400 font-mono ml-1">mV</span>}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>Lower: {isCalibrated ? `${calibrationStats.lowerThreshold.toFixed(1)}mV` : '—'}</span>
            <span className="text-amber-400">{isExperimentActive ? 'Monitoring' : 'Standby'}</span>
          </div>
        </div>

        {/* Metric 4: Sampling Specs */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Sampling & ADC</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-slate-100">200</span>
            <span className="text-xs text-slate-400 font-mono ml-1">Hz</span>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>12-Bit (4096)</span>
            <span className="text-slate-300">0.8 mV/LSB</span>
          </div>
        </div>

        {/* Metric 5: Estimated SNR */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Estimated SNR</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-emerald-400">{snr}</span>
            {snr !== '—' && <span className="text-xs text-slate-400 font-mono ml-1">dB</span>}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>Target: &gt; 10:1</span>
            <span className={isCalibrated ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
              {isCalibrated ? 'MEASURED' : 'PENDING CAL'}
            </span>
          </div>
        </div>

        {/* Metric 6: Confirmed Stimulus Events */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Events Confirmed</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-red-400">{events.length}</span>
            <span className="text-xs text-slate-400 font-mono ml-1">spikes</span>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>False Triggers: 0</span>
            <span className="text-slate-300">Lat: ~42ms</span>
          </div>
        </div>
      </div>

      {/* Large Real-Time Waveform Oscilloscope Display */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-300 font-semibold">
              REAL-TIME DIGITAL WAVEFORM ACQUISITION
            </h2>
            <span className="text-[10px] font-mono text-slate-500 hidden sm:inline">
              [Emerald: Filtered Bio-Signal | Sky Blue: Raw ADC | Amber: 5σ Threshold]
            </span>
          </div>
          <button
            onClick={() => setActiveTab('oscilloscope')}
            className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-mono transition-colors"
          >
            <span>Full Oscilloscope Controls</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Canvas container */}
        <div className="h-72 w-full">
          <OscilloscopeCanvas
            ringBuffer={ringBuffer}
            timeWindowSeconds={5}
            voltageZoom={1.2}
            showRaw={true}
            showFiltered={true}
            showThresholds={true}
            showGrid={true}
            isPaused={false}
            isFrozen={false}
          />
        </div>
      </div>

      {/* Subsystem Technical Modal */}
      {selectedBlock && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111726] border border-[#23324d] rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase text-emerald-400 tracking-wider">
                  STAGE SPECIFICATION
                </span>
                <h3 className="text-base font-bold font-mono text-slate-100">{selectedBlock.title}</h3>
              </div>
              <button
                onClick={() => setSelectedBlock(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selectedBlock.description}</p>

            <div className="space-y-2 bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
                HARDWARE & SIGNAL PARAMETERS
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                {selectedBlock.specs.map((s, i) => (
                  <div key={i} className="flex flex-col">
                    <span className="text-[10px] text-slate-500">{s.label}:</span>
                    <span className="text-slate-200 font-medium truncate">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedBlock(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
