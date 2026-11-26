import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { SignalScenario } from '../../types';
import {
  Zap,
  Sparkles,
  Flame,
  Scissors,
  Radio,
  Unplug,
  RotateCcw,
  Sliders,
  AlertTriangle,
  Info,
  Layers,
  Activity,
  Waves,
} from 'lucide-react';

export const SignalSimulatorPage: React.FC = () => {
  const {
    activeScenario,
    triggerStimulus,
    resetPlant,
    disconnectElectrode,
    reconnectElectrode,
    latestSample,
  } = useSystem();

  // Custom Stimulus Parameters
  const [customAmp, setCustomAmp] = useState<number>(300);
  const [customRise, setCustomRise] = useState<number>(100);
  const [customDecay, setCustomDecay] = useState<number>(600);
  const [customNoise, setCustomNoise] = useState<number>(15);
  const [isBiphasic, setIsBiphasic] = useState<boolean>(true);

  const scenarioCards: {
    id: SignalScenario;
    name: string;
    category: 'Physiological Transient' | 'Environmental / Noise' | 'Fault Mode';
    icon: any;
    color: string;
    amplitude: string;
    duration: string;
    description: string;
    mechanism: string;
  }[] = [
    {
      id: 'resting',
      name: 'Resting Equilibrium',
      category: 'Physiological Transient',
      icon: Activity,
      color: 'emerald',
      amplitude: '0 mV (Baseline ~1650 mV)',
      duration: 'Continuous',
      description: 'Quiescent biological baseline with microvolt-level ion transport fluctuations.',
      mechanism: 'Basal plasma membrane H+-ATPase proton pump maintains stable negative transmembrane potential.',
    },
    {
      id: 'touch',
      name: 'Gentle Leaf Touch',
      category: 'Physiological Transient',
      icon: Sparkles,
      color: 'emerald',
      amplitude: '+240 mV (+150 to +300 µV at leaf)',
      duration: '1.4 seconds',
      description: 'Rapid Action Potential (AP) triggered by mechanosensitive ion channel activation.',
      mechanism: 'Rapid inward Ca2+ influx depolarizes plasma membrane, followed by slower K+ efflux repolarization.',
    },
    {
      id: 'mechanical',
      name: 'Mechanical Stem Stimulus',
      category: 'Physiological Transient',
      icon: Zap,
      color: 'cyan',
      amplitude: '+380 mV (+350 µV at leaf)',
      duration: '2.2 seconds',
      description: 'High-amplitude transient spike induced by mechanical bending or vibrational force.',
      mechanism: 'Intense mechanical deformation recruits widespread stretch-activated ion channels across stem xylem.',
    },
    {
      id: 'temperature',
      name: 'Temperature Shock',
      category: 'Physiological Transient',
      icon: Flame,
      color: 'amber',
      amplitude: '+320 mV (Biphasic)',
      duration: '4.5 seconds',
      description: 'Thermal shock causing multiphasic electrical polarization wave.',
      mechanism: 'Rapid thermal change alters membrane fluidity and enzymatic H+-pump activity, causing prolonged wave.',
    },
    {
      id: 'wounding',
      name: 'Wounding / Tissue Crush',
      category: 'Physiological Transient',
      icon: Scissors,
      color: 'red',
      amplitude: '+480 mV (Variation Potential)',
      duration: '9.0 seconds',
      description: 'Broad Variation Potential (VP / slow wave) propagating along plant vascular bundles.',
      mechanism: 'Cell wall rupture releases systemin and chemical elicitors, generating large, slow electrical waves.',
    },
    {
      id: 'environmental',
      name: '50 Hz Mains Hum',
      category: 'Environmental / Noise',
      icon: Radio,
      color: 'purple',
      amplitude: '±45 mV sine oscillation',
      duration: 'Continuous',
      description: 'Coupling from nearby AC power lines and lab lighting.',
      mechanism: 'Capacitive coupling of 50 Hz power grid fields into high-impedance plant electrode interface.',
    },
    {
      id: 'noise',
      name: 'High Ambient Noise',
      category: 'Environmental / Noise',
      icon: Layers,
      color: 'slate',
      amplitude: '45 mV RMS Gaussian noise',
      duration: 'Continuous',
      description: 'Simulates noisy electromagnetic environment or unshielded cables.',
      mechanism: 'Elevated Johnson-Nyquist thermal noise and electromagnetic interference.',
    },
    {
      id: 'drift',
      name: 'Electrochemical Drift',
      category: 'Environmental / Noise',
      icon: Waves,
      color: 'blue',
      amplitude: '±140 mV wander (0.015 Hz)',
      duration: 'Continuous',
      description: 'Slow baseline wander caused by plant electrode-electrolyte interface polarization.',
      mechanism: 'Half-cell electrochemical potential drift between stainless steel needle and plant sap ions.',
    },
    {
      id: 'disconnected',
      name: 'Electrode Disconnected',
      category: 'Fault Mode',
      icon: Unplug,
      color: 'red',
      amplitude: 'Rail Saturation (~3280 mV)',
      duration: 'Persistent until reconnected',
      description: 'Leads-off condition: electrodes unplugged or slipped off leaf tissue.',
      mechanism: 'AD8232 leads-off comparator activates LO+ / LO- pins, driving ADC into positive rail saturation.',
    },
  ];

  const handleApplyCustom = () => {
    triggerStimulus('custom', {
      amplitudeMv: customAmp,
      riseTimeMs: customRise,
      decayTimeMs: customDecay,
      noiseLevelMv: customNoise,
      durationMs: customRise + customDecay * 3,
      isBiphasic,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Warning Alert */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-3">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-emerald-400" />
              <h1 className="text-lg font-bold font-mono text-slate-100">
                PLANT BIO-ELECTRICAL SIGNAL SIMULATOR
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Deterministic mathematical generation of plant extracellular bio-potentials, action potentials (AP), and variation potentials (VP).
            </p>
          </div>

          <button
            onClick={resetPlant}
            className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-mono transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Plant to Resting Equilibrium</span>
          </button>
        </div>

        {/* Essential Scientific Disclaimer Notice */}
        <div className="flex items-start gap-3 bg-[#0d121e] border border-amber-500/30 rounded-lg p-3 text-xs text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-amber-200">Scientific Integrity Notice: </strong>
            These synthetic signals are deterministic educational mathematical models representing the theoretical electrical response of plants (Volkov et al., 2012). They are intended to validate the ESP32 + AD8232 signal conditioning chain and must never be represented as confirmed biological laboratory measurements.
          </p>
        </div>
      </div>

      {/* Grid of 9 Pre-Configured Signal Scenarios */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
            SELECT SIGNAL SCENARIO & TRIGGER INTERACTIVE STIMULUS
          </h2>
          <span className="text-xs font-mono text-slate-500">
            Current State: <strong className="text-emerald-400 uppercase">{activeScenario}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {scenarioCards.map((sc) => {
            const Icon = sc.icon;
            const isSelected = activeScenario === sc.id;

            return (
              <div
                key={sc.id}
                className={`bg-[#111726] border rounded-xl p-4 flex flex-col justify-between transition-all ${
                  isSelected
                    ? 'border-emerald-500/60 bg-[#162138] shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                    : 'border-[#1e293b] hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                          isSelected
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold font-mono text-slate-100">{sc.name}</h3>
                        <span className="text-[10px] text-slate-500 uppercase">{sc.category}</span>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        ACTIVE
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 mt-2.5 leading-relaxed">{sc.description}</p>

                  <div className="my-3 space-y-1 bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5 text-[10px] font-mono text-slate-400">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Peak Voltage:</span>
                      <span className="text-slate-200">{sc.amplitude}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Duration:</span>
                      <span className="text-slate-200">{sc.duration}</span>
                    </div>
                    <div className="pt-1 text-[9px] text-slate-500 italic border-t border-[#1a233a] leading-tight">
                      {sc.mechanism}
                    </div>
                  </div>
                </div>

                {/* Trigger Button */}
                <button
                  onClick={() => {
                    if (sc.id === 'disconnected') {
                      disconnectElectrode();
                    } else if (sc.id === 'resting') {
                      resetPlant();
                    } else {
                      triggerStimulus(sc.id);
                    }
                  }}
                  className={`w-full py-2 rounded-lg text-xs font-mono font-semibold transition-all ${
                    sc.id === 'disconnected'
                      ? 'bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                  }`}
                >
                  {sc.id === 'disconnected'
                    ? 'Disconnect Lead'
                    : sc.id === 'resting'
                    ? 'Return to Resting'
                    : `Apply ${sc.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scenario 10: Custom Signal Synthesis Generator */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
            CUSTOM TRANSIENT SYNTHESIZER (PARAMETRIC GENERATOR)
          </h2>
        </div>

        <p className="text-xs text-slate-400">
          Synthesize custom biological waveforms by adjusting depolarization rise time, repolarization decay time, peak amplitude, and Gaussian noise floor.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-[#0d121e] border border-[#1e293b] rounded-lg p-4 text-xs font-mono">
          {/* Amplitude Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-slate-300">
              <span>Peak Amplitude:</span>
              <span className="text-cyan-400 font-bold">+{customAmp} mV</span>
            </div>
            <input
              type="range"
              min="50"
              max="700"
              step="10"
              value={customAmp}
              onChange={e => setCustomAmp(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
            <span className="text-[10px] text-slate-500">Span: 50 to 700 mV peak</span>
          </div>

          {/* Rise Time Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-slate-300">
              <span>Rise Time (tr):</span>
              <span className="text-emerald-400 font-bold">{customRise} ms</span>
            </div>
            <input
              type="range"
              min="20"
              max="500"
              step="10"
              value={customRise}
              onChange={e => setCustomRise(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <span className="text-[10px] text-slate-500">Depolarization duration</span>
          </div>

          {/* Decay Time Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-slate-300">
              <span>Decay Time (td):</span>
              <span className="text-amber-400 font-bold">{customDecay} ms</span>
            </div>
            <input
              type="range"
              min="100"
              max="4000"
              step="50"
              value={customDecay}
              onChange={e => setCustomDecay(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
            <span className="text-[10px] text-slate-500">Repolarization half-life</span>
          </div>

          {/* Noise Level Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-slate-300">
              <span>Noise RMS:</span>
              <span className="text-purple-400 font-bold">{customNoise} mV</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              step="1"
              value={customNoise}
              onChange={e => setCustomNoise(Number(e.target.value))}
              className="w-full accent-purple-500"
            />
            <span className="text-[10px] text-slate-500">Gaussian noise standard deviation</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2">
          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 select-none">
            <input
              type="checkbox"
              checked={isBiphasic}
              onChange={e => setIsBiphasic(e.target.checked)}
              className="rounded border-slate-700 text-cyan-500 focus:ring-0 bg-[#0d121e]"
            />
            <span>Include Biphasic Hyperpolarization Undershoot</span>
          </label>

          <button
            onClick={handleApplyCustom}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-semibold shadow-[0_0_15px_rgba(6,182,212,0.3)] transition-all"
          >
            <Zap className="w-4 h-4" />
            <span>Generate & Inject Custom Waveform</span>
          </button>
        </div>
      </div>
    </div>
  );
};
