import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  Cpu,
  Layers,
  Box,
  Share2,
  Table,
  CheckCircle2,
  AlertTriangle,
  ZoomIn,
  ShieldCheck,
  Info,
  Maximize2,
  ExternalLink,
} from 'lucide-react';

interface PinInfo {
  pin: string;
  name: string;
  device: 'ESP32' | 'AD8232' | 'ELECTRODES';
  function: string;
  signalType: 'Analog Input' | 'Power Rail' | 'Ground' | 'Digital Input' | 'Control Out' | 'Bio-Potential';
  connectedTo: string;
  voltageRange: string;
  status: 'active' | 'nominal' | 'warning';
}

export const HardwareTwinPage: React.FC = () => {
  const {
    mode,
    serialConnected,
    hardwareDiagnostics,
    activeProfile,
    isCalibrated,
    calibrationStats,
  } = useSystem();
  const [activeTab, setActiveTab] = useState<'top' | 'bottom' | 'side' | '3d' | 'schematic' | 'infographic'>('infographic');
  const [selectedPin, setSelectedPin] = useState<PinInfo | null>(null);

  const twinHealthLabel =
    mode === 'simulation'
      ? 'SIMULATION MODE'
      : !serialConnected || !hardwareDiagnostics.validSamplesReceiving
      ? 'UNKNOWN (DISCONNECTED)'
      : hardwareDiagnostics.isClipping || hardwareDiagnostics.isAdcVoltageInconsistent
      ? `FAULT (${hardwareDiagnostics.signalQuality})`
      : hardwareDiagnostics.leadsOffStatus === 'LEADS_OFF'
      ? 'LEADS OFF'
      : 'UNKNOWN (2E UNVALIDATED)';

  const pins: PinInfo[] = [
    {
      pin: 'GPIO34',
      name: 'ADC1_CH6',
      device: 'ESP32',
      function: 'High-speed 12-bit ADC digitization (200 Hz)',
      signalType: 'Analog Input',
      connectedTo: 'AD8232 OUTPUT Pin',
      voltageRange: '0.00 V - 3.30 V (Nominal ~1.65 V)',
      status: 'active',
    },
    {
      pin: '3V3',
      name: '3.3V VCC',
      device: 'ESP32',
      function: 'Regulated 3.3V DC power rail from SPX1117 LDO',
      signalType: 'Power Rail',
      connectedTo: 'AD8232 3.3V Pin',
      voltageRange: '3.28 V - 3.32 V DC',
      status: 'nominal',
    },
    {
      pin: 'GND',
      name: 'System Ground',
      device: 'ESP32',
      function: 'Common reference ground plane',
      signalType: 'Ground',
      connectedTo: 'AD8232 GND Pin & Soil Shield',
      voltageRange: '0.00 V',
      status: 'nominal',
    },
    {
      pin: 'GPIO25',
      name: 'LO- Lead-Off',
      device: 'ESP32',
      function: 'Detects negative electrode detachment',
      signalType: 'Digital Input',
      connectedTo: 'AD8232 LO- Pin',
      voltageRange: '0 V (Connected) / 3.3 V (Disconnected)',
      status: 'nominal',
    },
    {
      pin: 'GPIO26',
      name: 'LO+ Lead-Off',
      device: 'ESP32',
      function: 'Detects positive electrode detachment',
      signalType: 'Digital Input',
      connectedTo: 'AD8232 LO+ Pin',
      voltageRange: '0 V (Connected) / 3.3 V (Disconnected)',
      status: 'nominal',
    },
    {
      pin: 'GPIO27',
      name: 'SDN Shutdown',
      device: 'ESP32',
      function: 'Active-high chip enable for AD8232 front-end',
      signalType: 'Control Out',
      connectedTo: 'AD8232 SDN Pin',
      voltageRange: '3.3 V Logic High',
      status: 'nominal',
    },
    {
      pin: 'ELEC_1',
      name: 'Electrode 1 (+)',
      device: 'ELECTRODES',
      function: 'Differential Upper Leaf Lamina sensor needle',
      signalType: 'Bio-Potential',
      connectedTo: 'AD8232 +IN (Differential Positive)',
      voltageRange: '±50 µV biological potential',
      status: 'active',
    },
    {
      pin: 'ELEC_2',
      name: 'Electrode 2 (-)',
      device: 'ELECTRODES',
      function: 'Differential Lower Stem / Corm sensor needle',
      signalType: 'Bio-Potential',
      connectedTo: 'AD8232 -IN (Differential Inverting)',
      voltageRange: '±50 µV biological potential',
      status: 'active',
    },
    {
      pin: 'ELEC_REF',
      name: 'RL / RLD (Unused)',
      device: 'ELECTRODES',
      function: 'Not used in TWO-ELECTRODE EXPERIMENTAL mode (requires AD8232 PCB DC bias to REFOUT)',
      signalType: 'Ground',
      connectedTo: 'AD8232 RL (Unconnected to plant; not read or driven by GPIO)',
      voltageRange: 'N/A — Hardware PCB bias only',
      status: 'warning',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              HARDWARE DIGITAL TWIN & PCB INFOGRAPHIC
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Interactive electronic digital twin of the ESP32 DevKit V1, AD8232 bio-signal amplifier, and differential electrode array.
          </p>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex flex-wrap items-center bg-[#0d121e] border border-[#23324d] rounded-lg p-1 text-xs font-mono">
          <button
            onClick={() => setActiveTab('infographic')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === 'infographic'
                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            PCB Infographic
          </button>
          <button
            onClick={() => setActiveTab('top')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === 'top'
                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Top View
          </button>
          <button
            onClick={() => setActiveTab('bottom')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === 'bottom'
                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Bottom PCB View
          </button>
          <button
            onClick={() => setActiveTab('3d')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === '3d'
                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            3D Assembly
          </button>
          <button
            onClick={() => setActiveTab('schematic')}
            className={`px-3 py-1.5 rounded transition-colors ${
              activeTab === 'schematic'
                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Wiring Diagram
          </button>
        </div>
      </div>

      {/* Main Visual Display Area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Interactive Viewport */}
        <div className="lg:col-span-2 bg-[#0b101c] border border-[#1e293b] rounded-xl p-5 shadow-xl flex flex-col justify-between min-h-[500px]">
          {/* Infographic Reference View */}
          {activeTab === 'infographic' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>PRIMARY HARDWARE REFERENCE: ESP32 Plant Sensor PCB Infographic</span>
                <span className="text-emerald-400 font-semibold">Loaded from Assets</span>
              </div>
              <div className="rounded-lg overflow-hidden border border-[#1e293b] bg-black/40 flex items-center justify-center p-2 max-h-[520px]">
                <img
                  src="/assets/esp32_plant_sensor_pcb_infographic.png"
                  alt="ESP32 Plant Sensor PCB Infographic"
                  className="max-h-[500px] w-auto object-contain rounded transition-transform hover:scale-[1.02] duration-300"
                />
              </div>
              <p className="text-[11px] text-slate-500 italic text-center">
                Visual hardware reference of the ESP32 plant sensor layout, electrode terminals, and front-end amplifier.
              </p>
            </div>
          )}

          {/* Top 2D Vector View */}
          {activeTab === 'top' && (
            <div className="space-y-4">
              <span className="text-xs font-mono text-slate-400 uppercase">
                2D TOP COMPONENT PLACEMENT VIEW (ESP32 DevKit V1 + AD8232 Module)
              </span>
              <div className="h-[460px] w-full bg-[#070b12] border border-[#1e293b] rounded-lg p-6 relative flex items-center justify-center">
                {/* SVG Vector Render of Hardware Twin */}
                <svg viewBox="0 0 700 400" className="w-full h-full">
                  {/* Base PCB substrate */}
                  <rect x="50" y="30" width="600" height="340" rx="12" fill="#0d2616" stroke="#10b981" strokeWidth="2" />
                  <text x="70" y="60" fill="#10b981" fontSize="14" fontFamily="monospace" fontWeight="bold">
                    HPI PLANT BIO-SENSOR MAINBOARD V1.0
                  </text>
                  <text x="70" y="80" fill="#64748b" fontSize="10" fontFamily="monospace">
                    Medi-Caps University — Dept of Electronics Engineering
                  </text>

                  {/* Mounting Holes */}
                  <circle cx="70" cy="350" r="8" fill="#1a3824" stroke="#e2e8f0" strokeWidth="2" />
                  <circle cx="630" cy="50" r="8" fill="#1a3824" stroke="#e2e8f0" strokeWidth="2" />
                  <circle cx="630" cy="350" r="8" fill="#1a3824" stroke="#e2e8f0" strokeWidth="2" />

                  {/* ESP32 Module */}
                  <g onClick={() => setSelectedPin(pins[0])} className="cursor-pointer">
                    <rect x="80" y="110" width="220" height="230" rx="6" fill="#151d2f" stroke="#38bdf8" strokeWidth="1.5" />
                    {/* ESP32 RF Shield */}
                    <rect x="95" y="125" width="120" height="110" rx="4" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
                    <text x="110" y="175" fill="#f8fafc" fontSize="11" fontFamily="monospace" fontWeight="bold">ESP-WROOM-32</text>
                    <text x="110" y="195" fill="#38bdf8" fontSize="9" fontFamily="monospace">240 MHz Dual-Core</text>
                    {/* MicroUSB */}
                    <rect x="80" y="270" width="40" height="35" rx="3" fill="#64748b" />
                    <text x="130" y="292" fill="#94a3b8" fontSize="10" fontFamily="monospace">USB UART</text>
                    {/* GPIO 34 Pin Label */}
                    <circle cx="290" cy="180" r="6" fill="#10b981" className="animate-pulse" />
                    <text x="210" y="184" fill="#10b981" fontSize="10" fontFamily="monospace" fontWeight="bold">GPIO34 (ADC)</text>
                  </g>

                  {/* Copper Traces from ESP32 to AD8232 */}
                  <path d="M 290 180 L 370 180 L 370 180 L 410 180" fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="4 2" />
                  <path d="M 290 150 L 380 150 L 380 150 L 410 150" fill="none" stroke="#ef4444" strokeWidth="2" />
                  <path d="M 290 210 L 380 210 L 380 210 L 410 210" fill="none" stroke="#64748b" strokeWidth="2" />

                  {/* AD8232 Bio-Signal Module */}
                  <g onClick={() => setSelectedPin(pins[0])} className="cursor-pointer">
                    <rect x="410" y="110" width="200" height="170" rx="6" fill="#192238" stroke="#f59e0b" strokeWidth="1.5" />
                    <text x="430" y="135" fill="#f59e0b" fontSize="12" fontFamily="monospace" fontWeight="bold">AD8232 BIO-AMP</text>
                    <text x="430" y="152" fill="#94a3b8" fontSize="9" fontFamily="monospace">Gain G=1100 | 0.05-10Hz</text>

                    {/* IC Chip */}
                    <rect x="475" y="175" width="45" height="45" rx="2" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="480" y="202" fill="#e2e8f0" fontSize="8" fontFamily="monospace">AD8232</text>

                    {/* 3.5mm Electrode Jack */}
                    <rect x="580" y="165" width="30" height="60" rx="4" fill="#334155" stroke="#cbd5e1" />
                    <text x="535" y="255" fill="#10b981" fontSize="9" fontFamily="monospace">3.5mm JACK</text>
                  </g>

                  {/* Electrode Leads to Plant */}
                  <path d="M 610 195 C 640 195, 650 290, 560 320" fill="none" stroke="#38bdf8" strokeWidth="2" />
                  <rect x="440" y="305" width="160" height="45" rx="5" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
                  <text x="450" y="325" fill="#38bdf8" fontSize="10" fontFamily="monospace" fontWeight="bold">STAINLESS ELECTRODES</text>
                  <text x="450" y="340" fill="#94a3b8" fontSize="9" fontFamily="monospace">Upper Leaf / Stem / Soil</text>
                </svg>
              </div>
            </div>
          )}

          {/* Bottom PCB View */}
          {activeTab === 'bottom' && (
            <div className="space-y-4">
              <span className="text-xs font-mono text-slate-400 uppercase">
                PCB BOTTOM COPPER GROUND PLANE & SOLDER PADS
              </span>
              <div className="h-[460px] w-full bg-[#070b12] border border-[#1e293b] rounded-lg p-6 relative flex items-center justify-center">
                <svg viewBox="0 0 700 400" className="w-full h-full">
                  <rect x="50" y="30" width="600" height="340" rx="12" fill="#0b1e12" stroke="#059669" strokeWidth="2" />
                  {/* Ground Plane Hatching Lines */}
                  {[...Array(14)].map((_, i) => (
                    <line key={i} x1={70 + i * 40} y1="30" x2={70 + i * 40 + 100} y2="370" stroke="#134e2f" strokeWidth="1" />
                  ))}
                  <text x="70" y="60" fill="#10b981" fontSize="12" fontFamily="monospace">
                    BOTTOM LAYER: SOLID GND GROUND PLANE (NOISE SHIELDING)
                  </text>
                  {/* Solder Pads */}
                  <g fill="#f59e0b">
                    <circle cx="150" cy="180" r="4" />
                    <circle cx="150" cy="200" r="4" />
                    <circle cx="150" cy="220" r="4" />
                    <circle cx="450" cy="180" r="4" />
                    <circle cx="450" cy="200" r="4" />
                    <circle cx="450" cy="220" r="4" />
                  </g>
                  <text x="470" y="205" fill="#f59e0b" fontSize="10" fontFamily="monospace">
                    AD8232 Low-Impedance Return
                  </text>
                </svg>
              </div>
            </div>
          )}

          {/* 3D Assembly Interactive Model */}
          {activeTab === '3d' && (
            <div className="space-y-4">
              <span className="text-xs font-mono text-slate-400 uppercase">
                3D PHYSICAL PROTOTYPE ASSEMBLY
              </span>
              <div className="h-[460px] w-full bg-[#070b12] border border-[#1e293b] rounded-lg flex items-center justify-center p-8 [perspective:1000px]">
                {/* 3D Tilted Card */}
                <div className="w-[420px] h-[280px] rounded-2xl bg-gradient-to-br from-[#134e2f] to-[#062414] border-2 border-emerald-400 p-6 shadow-[0_25px_50px_rgba(0,0,0,0.8),0_0_30px_rgba(16,185,129,0.3)] transition-transform duration-500 hover:[transform:rotateX(20deg)_rotateY(-25deg)] [transform:rotateX(15deg)_rotateY(-15deg)] flex flex-col justify-between select-none">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-mono uppercase text-emerald-300 font-bold block">
                        ESP32 + AD8232 BIO-ACQUISITION SHIELD
                      </span>
                      <span className="text-[10px] text-slate-300 font-mono">
                        Hardware Digital Prototype
                      </span>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-emerald-400/20 border border-emerald-400 flex items-center justify-center text-emerald-300 font-bold text-xs">
                      3D
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 my-2">
                    <div className="bg-[#111726]/90 border border-cyan-500/40 rounded-lg p-3 text-[11px] font-mono text-slate-200">
                      <strong className="text-cyan-400 block mb-0.5">ESP32 Core</strong>
                      <span>GPIO34 ADC Enabled</span>
                      <div className="text-[9px] text-emerald-400 mt-1">200 Hz Sampling</div>
                    </div>
                    <div className="bg-[#111726]/90 border border-amber-500/40 rounded-lg p-3 text-[11px] font-mono text-slate-200">
                      <strong className="text-amber-400 block mb-0.5">AD8232 Front-End</strong>
                      <span>G=1100 Analog Gain</span>
                      <div className="text-[9px] text-cyan-400 mt-1">0.05 - 10 Hz Filter</div>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-emerald-200/80 flex justify-between border-t border-emerald-500/30 pt-2">
                    <span>Target Specimen: {activeProfile?.name || 'ZZ Plant (Zamioculcas zamiifolia)'}</span>
                    <span>
                      {isCalibrated
                        ? `Locked Baseline: ${calibrationStats.mean.toFixed(1)} mV (±${(calibrationStats.stdDev * 5).toFixed(1)} mV)`
                        : '316L Stainless Steel Electrodes'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Wiring Schematic View */}
          {activeTab === 'schematic' && (
            <div className="space-y-4">
              <span className="text-xs font-mono text-slate-400 uppercase">
                COMPLETE SCHEMATIC WIRING DIAGRAM
              </span>
              <div className="h-[460px] w-full bg-[#070b12] border border-[#1e293b] rounded-lg p-5 overflow-auto text-xs font-mono">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[#1e293b] text-slate-400">
                      <th className="py-2">AD8232 Pin</th>
                      <th className="py-2">ESP32 DevKit V1 Pin</th>
                      <th className="py-2">Signal Specification</th>
                      <th className="py-2">Function</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#151c2e] text-slate-300">
                    <tr>
                      <td className="py-2.5 text-amber-400 font-bold">3.3V (VCC)</td>
                      <td className="py-2.5 text-slate-100">3V3</td>
                      <td className="py-2.5 text-slate-400">3.3V DC (Quiet LDO)</td>
                      <td className="py-2.5">Power Supply</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-400 font-bold">GND</td>
                      <td className="py-2.5 text-slate-100">GND</td>
                      <td className="py-2.5 text-slate-400">0.0V Ground Reference</td>
                      <td className="py-2.5">Common Ground</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-emerald-400 font-bold">OUTPUT</td>
                      <td className="py-2.5 text-emerald-300 font-bold">GPIO34 (ADC1_CH6)</td>
                      <td className="py-2.5 text-slate-400">0 - 3.3V Analog (Mid ~1.65V)</td>
                      <td className="py-2.5">Conditioned Bio-Signal</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-cyan-400 font-bold">LO-</td>
                      <td className="py-2.5 text-slate-100">GPIO25</td>
                      <td className="py-2.5 text-slate-400">3.3V Active High</td>
                      <td className="py-2.5">Negative Lead-Off Indicator</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-cyan-400 font-bold">LO+</td>
                      <td className="py-2.5 text-slate-100">GPIO26</td>
                      <td className="py-2.5 text-slate-400">3.3V Active High</td>
                      <td className="py-2.5">Positive Lead-Off Indicator</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-purple-400 font-bold">SDN</td>
                      <td className="py-2.5 text-slate-100">GPIO27</td>
                      <td className="py-2.5 text-slate-400">Active High Logic (3.3V)</td>
                      <td className="py-2.5">Amplifier Enable / Shutdown</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-emerald-400 font-bold">RA / +IN</td>
                      <td className="py-2.5 text-slate-400">Electrode 1 (Needle)</td>
                      <td className="py-2.5 text-slate-400">Microvolt extracellular signal</td>
                      <td className="py-2.5">Upper Leaf Lamina (+)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-emerald-400 font-bold">LA / -IN</td>
                      <td className="py-2.5 text-slate-400">Electrode 2 (Needle)</td>
                      <td className="py-2.5 text-slate-400">Microvolt extracellular signal</td>
                      <td className="py-2.5">Lower Stem / Corm (-)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-500 font-bold">RL / RLD</td>
                      <td className="py-2.5 text-amber-300">Not Connected (2-Electrode Experimental)</td>
                      <td className="py-2.5 text-slate-400">Hardware RLD op-amp unchanged by GPIO</td>
                      <td className="py-2.5">Requires AD8232 10 MΩ PCB bias to REFOUT (~1.65V)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Col: Interactive Pin Inspector & Diagnostics */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#1e293b]">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
                  PINOUT DIAGNOSTIC INSPECTOR
                </h2>
              </div>
              <span className="text-[10px] font-mono text-amber-300">{twinHealthLabel}</span>
            </div>

            <p className="text-xs text-slate-400 mt-3 leading-relaxed">
              Select any microcontroller or front-end terminal below to inspect electrical characteristics and live telemetry status.
            </p>

            {/* Pin Selection List */}
            <div className="mt-4 space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
              {pins.map((p) => {
                const isSelected = selectedPin?.pin === p.pin;
                return (
                  <button
                    key={p.pin}
                    onClick={() => setSelectedPin(p)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono flex items-center justify-between transition-colors border ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-[#0d121e] text-slate-300 border-[#1e293b] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-200">{p.pin}</span>
                      <span className="text-[10px] text-slate-500">({p.name})</span>
                    </div>
                    <span className="text-[10px] uppercase text-emerald-400 font-semibold">
                      {p.device}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Pin Details Box */}
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3.5 space-y-2 font-mono text-xs mt-3">
            <span className="text-[10px] uppercase text-slate-500 font-bold block">
              DIAGNOSTIC STATUS: {selectedPin ? selectedPin.pin : 'SELECT A PIN'}
            </span>
            {selectedPin ? (
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">Function:</span>
                  <span className="text-slate-200 font-medium">{selectedPin.function}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Signal Type:</span>
                  <span className="text-cyan-400">{selectedPin.signalType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Connected To:</span>
                  <span className="text-emerald-400">{selectedPin.connectedTo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Voltage Spec:</span>
                  <span className="text-amber-400">{selectedPin.voltageRange}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#1e293b]">
                  <span className="text-slate-500">Live Health:</span>
                  <span
                    className={`font-bold flex items-center gap-1 ${
                      twinHealthLabel.includes('FAULT') || twinHealthLabel.includes('LEADS OFF')
                        ? 'text-red-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {twinHealthLabel.includes('FAULT') || twinHealthLabel.includes('LEADS OFF') || twinHealthLabel.includes('UNKNOWN') ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3" />
                    )}{' '}
                    {twinHealthLabel}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 italic">
                Click any pin from the list above to view connection status, expected voltage range, and routing.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
