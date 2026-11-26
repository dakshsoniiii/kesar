import React, { useState, useRef, useEffect } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  Terminal,
  Cpu,
  Wifi,
  Power,
  RotateCcw,
  Sliders,
  Trash2,
  Copy,
  Check,
  Activity,
  Layers,
  ShieldCheck,
} from 'lucide-react';

export const VirtualESP32Page: React.FC = () => {
  const {
    virtualEsp32,
    latestSample,
    calibrationStats,
    dspConfig,
  } = useSystem();

  const [copied, setCopied] = useState<boolean>(false);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const serialContainerRef = useRef<HTMLDivElement | null>(null);

  // Auto scroll only inside the terminal container (never hijack page scroll)
  useEffect(() => {
    const el = serialContainerRef.current;
    if (autoScroll && el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [virtualEsp32.serialLines, autoScroll]);

  const handleCopyLogs = () => {
    const text = virtualEsp32.serialLines.join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const rawAdc = latestSample ? latestSample.rawAdc : 2048;
  const rawVoltage = latestSample ? latestSample.rawVoltage : 1650;
  const isRunning = virtualEsp32.status === 'running';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              VIRTUAL ESP32 DEVKIT V1 CONTROLLER
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            FreeRTOS Microcontroller Emulation, 200 Hz Hardware Timer Interrupts, and 115200 Baud Serial Monitor.
          </p>
        </div>

        {/* MCU Hardware Power Controls */}
        <div className="flex items-center gap-2 font-mono text-xs">
          <button
            onClick={virtualEsp32.togglePower}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition-colors border ${
              isRunning
                ? 'bg-red-500/15 text-red-300 border-red-500/40 hover:bg-red-500/25'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isRunning ? 'Halt MCU' : 'Start MCU'}</span>
          </button>

          <button
            onClick={virtualEsp32.restart}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reboot MCU</span>
          </button>

          <button
            onClick={virtualEsp32.toggleWifi}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border transition-colors ${
              virtualEsp32.wifiConnected
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-900 text-slate-500 border-slate-800'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{virtualEsp32.wifiConnected ? 'Wi-Fi ON' : 'Wi-Fi OFF'}</span>
          </button>
        </div>
      </div>

      {/* Telemetry Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-3.5">
          <span className="text-[10px] text-slate-400 uppercase">MCU State</span>
          <div className="my-1.5 flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
              }`}
            ></span>
            <span className="text-base font-bold text-slate-100 uppercase">
              {virtualEsp32.status}
            </span>
          </div>
          <span className="text-[10px] text-slate-500">ESP-WROOM-32</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-3.5">
          <span className="text-[10px] text-slate-400 uppercase">CPU Frequency</span>
          <div className="my-1.5 text-base font-bold text-cyan-400">240 MHz</div>
          <span className="text-[10px] text-slate-500">Dual Core Xtensa LX6</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-3.5">
          <span className="text-[10px] text-slate-400 uppercase">CPU Load</span>
          <div className="my-1.5 text-base font-bold text-emerald-400">
            {isRunning ? `${virtualEsp32.cpuLoad}%` : '0%'}
          </div>
          <span className="text-[10px] text-slate-500">FreeRTOS Tick: 1000Hz</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-3.5">
          <span className="text-[10px] text-slate-400 uppercase">Free Heap RAM</span>
          <div className="my-1.5 text-base font-bold text-slate-200">
            {Math.round(virtualEsp32.freeHeapBytes / 1024)} KB
          </div>
          <span className="text-[10px] text-slate-500">Total SRAM: 520 KB</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-3.5">
          <span className="text-[10px] text-slate-400 uppercase">ADC Channel</span>
          <div className="my-1.5 text-base font-bold text-amber-400">GPIO34</div>
          <span className="text-[10px] text-slate-500">ADC1_CH6 (12-bit)</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-3.5">
          <span className="text-[10px] text-slate-400 uppercase">MCU Uptime</span>
          <div className="my-1.5 text-base font-bold text-purple-400">
            {virtualEsp32.uptimeSeconds}s
          </div>
          <span className="text-[10px] text-slate-500">Timer0 Interrupt Active</span>
        </div>
      </div>

      {/* Virtual Serial Monitor Display */}
      <div className="bg-[#0b101c] border border-[#1e293b] rounded-xl p-5 shadow-xl space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
          <div className="flex items-center gap-2 font-mono">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
            <span className="text-xs font-bold text-slate-200">
              VIRTUAL SERIAL MONITOR (USB UART @ 115200 BAUD)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setAutoScroll(prev => !prev)}
              className={`text-[11px] font-mono px-2.5 py-1 rounded border transition-colors ${
                autoScroll
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
              }`}
            >
              {autoScroll ? 'Auto-Scroll: ON' : 'Auto-Scroll: OFF'}
            </button>
            <button
              onClick={handleCopyLogs}
              className="flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy Log'}</span>
            </button>
            <button
              onClick={virtualEsp32.clearSerial}
              className="flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Console Log Terminal Window */}
        <div
          ref={serialContainerRef}
          className="h-96 w-full bg-[#060911] border border-[#1e293b] rounded-lg p-4 font-mono text-xs overflow-y-auto space-y-1 select-text"
        >
          {virtualEsp32.serialLines.map((line, idx) => {
            const isAlert = line.includes('DETECTED') || line.includes('[EVENT]');
            const isCal = line.includes('Calibration') || line.includes('[CALIBRATION]');
            const isError = line.includes('ERROR') || line.includes('WARNING');

            return (
              <div
                key={idx}
                className={`leading-relaxed ${
                  isAlert
                    ? 'text-red-400 font-bold bg-red-950/20 px-1 rounded'
                    : isCal
                    ? 'text-emerald-400'
                    : isError
                    ? 'text-amber-400'
                    : 'text-slate-300'
                }`}
              >
                {line}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 pt-1">
          <span>ESP32 UART0 TX: Pin 1 (TXD0) | RX: Pin 3 (RXD0)</span>
          <span>Frame: 8-N-1 | Non-blocking ring buffer</span>
        </div>
      </div>
    </div>
  );
};
