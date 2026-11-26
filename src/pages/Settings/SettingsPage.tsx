import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  Settings,
  RotateCcw,
  Volume2,
  VolumeX,
  ShieldCheck,
  Cpu,
  Layers,
  Database,
  Info,
  BookOpen,
  FileCheck,
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const {
    audioAlertsEnabled,
    setAudioAlertsEnabled,
    dspConfig,
    updateDSPConfig,
    resetPlant,
  } = useSystem();

  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  const handleReset = () => {
    updateDSPConfig({
      samplingFrequency: 200,
      hpfCornerHz: 0.05,
      lpfCornerHz: 10.0,
      movingAverageWindow: 5,
      sigmaMultiplier: 5.0,
      minTransientDurationMs: 40,
    });
    setAudioAlertsEnabled(true);
    resetPlant();
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              SYSTEM CONFIGURATION & INSTRUMENT PREFERENCES
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Sampling rates, ADC calibration constants, alert synthesizers, and academic accreditation details.
          </p>
        </div>

        <button
          onClick={handleReset}
          className="flex items-center gap-1.5 text-xs px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-mono transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset All Parameters to Factory Defaults</span>
        </button>
      </div>

      {savedSuccess && (
        <div className="bg-emerald-500/20 border border-emerald-500/40 rounded-xl p-3 text-xs font-mono text-emerald-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>System parameters successfully reset to project design specifications.</span>
        </div>
      )}

      {/* Grid of Settings Panes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-mono text-xs">
        {/* Pane 1: Bio-Signal Acquisition & ADC */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#1e293b] pb-3">
            <Cpu className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs uppercase tracking-wider text-slate-200 font-semibold">
              ADC & MICROCONTROLLER SPECIFICATIONS
            </h2>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Microcontroller Model:</span>
              <span className="text-slate-100 font-bold">ESP32 DevKit V1 (ESP-WROOM-32)</span>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Analog-to-Digital Converter:</span>
              <span className="text-cyan-400 font-bold">GPIO34 (ADC1_CHANNEL_6)</span>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">ADC Sampling Rate:</span>
              <span className="text-emerald-400 font-bold">200 Hz (5000 µs Timer Interrupt)</span>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Resolution & LSB Size:</span>
              <span className="text-slate-200">12-bit (4096 steps, 0.806 mV/LSB)</span>
            </div>
          </div>
        </div>

        {/* Pane 2: Alert & Audio Settings */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#1e293b] pb-3">
            <Volume2 className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs uppercase tracking-wider text-slate-200 font-semibold">
              AUDITORY & VISUAL ALERT CONFIGURATION
            </h2>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <div>
                <span className="text-slate-200 block font-bold">Web Audio Synthesizer:</span>
                <span className="text-[10px] text-slate-500">
                  Plays real-time sine wave tones upon 5σ spike detection
                </span>
              </div>
              <button
                onClick={() => setAudioAlertsEnabled(!audioAlertsEnabled)}
                className={`px-3 py-1.5 rounded-lg border font-bold transition-colors ${
                  audioAlertsEnabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {audioAlertsEnabled ? 'ENABLED' : 'MUTED'}
              </button>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Refractory Lockout Interval:</span>
              <span className="text-amber-400 font-bold">1500 ms (Suppresses repeat triggers)</span>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Laboratory Dashboard Theme:</span>
              <span className="text-slate-200 font-bold">Deep Charcoal Scientific Laboratory</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pane 3: Project Accreditation & Academic Submission Information */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-6 shadow-lg space-y-4 font-mono text-xs">
        <div className="flex items-center gap-2 border-b border-[#1e293b] pb-3">
          <BookOpen className="w-4 h-4 text-purple-400" />
          <h2 className="text-xs uppercase tracking-wider text-slate-200 font-semibold">
            ABOUT PROJECT & INSTITUTIONAL ACCREDITATION
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 leading-relaxed">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-100 font-sans">
              Human Plant Interaction Device (HPI)
            </h3>
            <p className="text-slate-400 font-sans text-xs">
              A final year B.Tech Electronics Engineering mini-project submitted in partial fulfillment for the award of Bachelor of Technology in Electronics Engineering.
            </p>
            <div className="pt-2 text-[11px] space-y-1 text-slate-300">
              <div><strong>Institution:</strong> Medi-Caps University, Indore - 453331</div>
              <div><strong>Department:</strong> Department of Electronics Engineering</div>
              <div><strong>Supervising Guide:</strong> Prof. Neha Kapil, Assistant Professor</div>
              <div><strong>Submission Period:</strong> April-2026</div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-100 font-sans">Student Engineering Team</h3>
            <ul className="space-y-1 text-slate-300">
              <li>• Daksh Soni (Enrollment: EN23EL301030)</li>
              <li>• Neeraj Bhati (Enrollment: EN23EL301060)</li>
              <li>• Aryan Malviya (Enrollment: EN23EL301023)</li>
              <li>• Aklank Pancholi (Enrollment: EN23EL301013)</li>
            </ul>

            <div className="pt-2 text-[11px] text-slate-500">
              <strong>Key Academic References:</strong>
              <div>1. Volkov, A. G. (2012). Plant Electrophysiology: Signaling and Responses. Springer.</div>
              <div>2. Analog Devices. &quot;AD8232 Heart Rate & Bio-Potential Monitor Front End.&quot;</div>
              <div>3. Espressif Systems. &quot;ESP32 Technical Reference Manual.&quot;</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
