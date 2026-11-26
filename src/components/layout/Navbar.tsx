import React from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  Activity,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Compass,
  Cpu,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Radio,
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab }) => {
  const {
    mode,
    setMode,
    isRunning,
    setIsRunning,
    audioAlertsEnabled,
    setAudioAlertsEnabled,
    activeProfile,
    virtualEsp32,
    latestSample,
    isCalibrating,
    isDemoActive,
    startDemonstration,
    stopDemonstration,
    serialConnected,
    connectedPortName,
    detectedPorts,
    usbIssues,
  } = useSystem();
  const usbPortCount = detectedPorts.filter(p => p.isUsbSerial).length;

  return (
    <header className="h-16 bg-[#0f1422] border-b border-[#1e293b] px-4 lg:px-6 flex items-center justify-between sticky top-0 z-40 select-none">
      {/* Brand & Subtitle */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-mono font-bold text-lg shadow-[0_0_12px_rgba(16,185,129,0.2)]">
          HPI
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-100 text-sm tracking-wide">
              PLANT INTELLIGENCE SYSTEM
            </span>
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              v1.0 LAB
            </span>
          </div>
          <p className="text-xs text-slate-400 hidden sm:block">
            Human Plant Interaction Device — ESP32 + AD8232 Digital Twin
          </p>
        </div>
      </div>

      {/* Center Active Plant & Live Voltage Badge */}
      <div className="hidden md:flex items-center gap-4 text-xs font-mono bg-[#151c2e] border border-[#23324d] rounded-lg px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="text-slate-300">Specimen:</span>
          <span className="text-emerald-400 font-medium">
            {activeProfile?.name || 'ZZ Plant (Zamioculcas zamiifolia)'}
          </span>
        </div>
        <div className="h-3 w-[1px] bg-slate-700"></div>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">Signal:</span>
          <span className="text-cyan-400 font-bold">
            {latestSample ? `${latestSample.filteredVoltage.toFixed(1)} mV` : 'Waiting...'}
          </span>
        </div>
        <div className="h-3 w-[1px] bg-slate-700"></div>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">Rate:</span>
          <span className="text-slate-200">200 Hz</span>
        </div>
      </div>

      {/* Right Controls & Quick Actions */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Guided Demo Button */}
        <button
          onClick={() => (isDemoActive ? stopDemonstration() : startDemonstration())}
          className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md font-medium transition-all ${
            isDemoActive
              ? 'bg-purple-600 text-white shadow-[0_0_12px_rgba(168,85,247,0.4)]'
              : 'bg-purple-500/10 text-purple-300 border border-purple-500/30 hover:bg-purple-500/20'
          }`}
          title="Examiner Guided Demonstration Tour"
        >
          <Compass className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {isDemoActive ? 'Active Tour' : 'Examiner Demo Tour'}
          </span>
        </button>

        {/* Operating Mode Toggle */}
        <div className="flex items-center bg-[#151c2e] border border-[#23324d] rounded-lg p-0.5 text-xs font-medium">
          <button
            onClick={() => setMode('simulation')}
            className={`px-2.5 py-1 rounded transition-colors ${
              mode === 'simulation'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Simulation
          </button>
          <button
            onClick={() => {
              setMode('hardware');
              setActiveTab('connection');
            }}
            className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
              mode === 'hardware'
                ? 'bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3 h-3" />
            <span>
              {serialConnected
                ? `HW: ${connectedPortName || 'LIVE'}`
                : usbPortCount > 0
                ? `Hardware (${usbPortCount} USB)`
                : usbIssues.length > 0
                ? 'Hardware (Driver!)'
                : 'Hardware'}
            </span>
          </button>
        </div>

        {/* Play / Pause Acquisition */}
        <button
          onClick={() => setIsRunning(!isRunning)}
          className={`p-2 rounded-lg border text-xs font-medium transition-colors ${
            isRunning
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
          }`}
          title={isRunning ? 'Pause Acquisition' : 'Resume Acquisition'}
        >
          {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>

        {/* Audio Toggle */}
        <button
          onClick={() => setAudioAlertsEnabled(!audioAlertsEnabled)}
          className={`p-2 rounded-lg border transition-colors ${
            audioAlertsEnabled
              ? 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
              : 'bg-slate-900 text-slate-500 border-slate-800 hover:bg-slate-800'
          }`}
          title={audioAlertsEnabled ? 'Audio Alerts Enabled' : 'Audio Alerts Muted'}
        >
          {audioAlertsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
