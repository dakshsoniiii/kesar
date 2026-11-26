import React, { useState, useRef, useEffect } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  serialManager,
  EXPECTED_HPI_FIRMWARE_VERSION,
} from '../../services/serialCommunication/webSerial';
import firmwareInoSource from '../../../firmware/esp32/HPI_Firmware.ino?raw';
import {
  Radio,
  Unplug,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileCode,
  Terminal,
  RefreshCw,
  Usb,
  Cpu,
  Trash2,
  PlugZap,
  HelpCircle,
} from 'lucide-react';

export const HardwareConnectionPage: React.FC = () => {
  const {
    mode,
    setMode,
    serialConnected,
    serialError,
    hardwareConnectionSource,
    connectedPortName,
    detectedPorts,
    usbIssues,
    authorizedWebSerialPorts,
    isScanningPorts,
    hardwareBaudRate,
    setHardwareBaudRate,
    hardwareRxStats,
    hardwareDiagnostics,
    hardwareLogs,
    clearHardwareLogs,
    refreshHardwarePorts,
    connectSerial,
    forgetWebSerialPort,
    connectBridgeSerial,
    disconnectSerial,
  } = useSystem();

  const [connectingPort, setConnectingPort] = useState<string | null>(null);
  const [autoScrollLogs, setAutoScrollLogs] = useState<boolean>(true);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const isSerialSupported = serialManager.isSupported();
  const isSecureContext = serialManager.isSecureContextSupported();

  useEffect(() => {
    const el = logContainerRef.current;
    if (autoScrollLogs && el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [hardwareLogs, autoScrollLogs]);

  const handleBaudChange = (rate: number) => {
    setHardwareBaudRate(rate);
  };

  const handleBridgeConnect = async (portName: string) => {
    setConnectingPort(portName);
    try {
      await connectBridgeSerial(portName, hardwareBaudRate);
    } finally {
      setConnectingPort(null);
    }
  };

  const handleWebSerialConnect = async (existingPort?: any) => {
    setConnectingPort('webserial');
    try {
      await connectSerial(existingPort);
    } finally {
      setConnectingPort(null);
    }
  };

  const handleDownloadFirmware = () => {
    const element = document.createElement('a');
    const file = new Blob([firmwareInoSource], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = 'HPI_Firmware.ino';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(element.href);
  };

  const usbSerialPorts = detectedPorts.filter(p => !p.isBluetooth);
  const usbAuthorizedPorts = authorizedWebSerialPorts.filter(wp => wp.isUsbDevice);
  const nonUsbAuthorizedPorts = authorizedWebSerialPorts.filter(wp => !wp.isUsbDevice);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Radio className="w-5 h-5 text-cyan-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              LIVE HARDWARE CONNECTION (USB SERIAL & BRIDGE)
            </h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
              TWO-ELECTRODE EXPERIMENTAL (RA &amp; LA ONLY)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Auto-detects USB hardware connected to your laptop. Configured for RA (+IN) &amp; LA (-IN) inputs only without software dependency on a third RL electrode.
          </p>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center bg-[#0d121e] border border-[#23324d] rounded-lg p-1 text-xs font-mono">
          <button
            onClick={() => {
              if (serialConnected) disconnectSerial();
              setMode('simulation');
            }}
            className={`px-3 py-1.5 rounded transition-colors ${
              mode === 'simulation'
                ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Simulation Mode
          </button>
          <button
            onClick={() => setMode('hardware')}
            className={`px-3 py-1.5 rounded transition-colors ${
              mode === 'hardware'
                ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Real Hardware Mode
          </button>
        </div>
      </div>

      {/* Browser Compatibility Notice */}
      {!isSecureContext && (
        <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl p-4 flex items-start gap-3 text-amber-300 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold text-amber-200">
              {!isSerialSupported
                ? 'Browser Web Serial API Unsupported — Use Backend Serial Bridge Below: '
                : 'Non-HTTPS / Non-Localhost Origin — Web Serial Restricted by Browser: '}
            </strong>
            Your browser does not allow direct Web Serial here, but the <strong>Backend Serial Bridge</strong> below reads your laptop&apos;s USB COM ports directly through the local Node server and works in any browser.
          </div>
        </div>
      )}

      {/* USB Driver Warnings (if Windows sees USB device without COM port) */}
      {usbIssues.length > 0 && (
        <div className="bg-red-500/15 border border-red-500/40 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-red-300 font-mono font-bold">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>USB HARDWARE DETECTED ON LAPTOP WITH DRIVER ISSUE</span>
          </div>
          {usbIssues.map((issue, idx) => (
            <div key={idx} className="bg-[#0b101c] border border-red-500/30 rounded-lg p-3 font-mono space-y-2">
              <div className="text-slate-100 font-semibold">
                {issue.name} {issue.vendorId ? `(VID:${issue.vendorId} PID:${issue.productId})` : ''}
              </div>
              <div className="text-red-300">{issue.hint}</div>
              <div className="bg-[#111726] border border-[#1e293b] rounded p-2.5 text-[11px] text-slate-300 space-y-1 font-sans">
                <div className="font-semibold text-amber-300">How to fix this on Windows (2 minutes):</div>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-300">
                  <li>Click <strong>Download {issue.driverName || 'USB Driver'}</strong> below (or open <em>Windows Settings → Windows Update → Advanced options → Optional updates</em> and install any Silicon Labs / WCH driver listed).</li>
                  <li>Extract the downloaded ZIP, right-click <code>silabser.inf</code> (inside the folder) → click <strong>Install</strong>.</li>
                  <li>Unplug and re-plug your ESP32 USB cable — a new <strong>COM port</strong> (e.g. <code>COM7</code>) will appear automatically below.</li>
                </ol>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-400">Device ID: {issue.deviceId}</span>
                {issue.driverUrl && (
                  <a
                    href={issue.driverUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/40 text-[11px] font-semibold transition-colors"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download {issue.driverName || 'USB Driver'}</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Auto-Detected Laptop USB & COM Ports */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1e293b] pb-3">
          <div className="flex items-center gap-2">
            <Usb className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              AUTO-DETECTED LAPTOP USB &amp; COM PORTS
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              {usbSerialPorts.length} USB Port{usbSerialPorts.length === 1 ? '' : 's'}
            </span>
          </div>

          <button
            onClick={refreshHardwarePorts}
            disabled={isScanningPorts}
            className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanningPorts ? 'animate-spin' : ''}`} />
            <span>{isScanningPorts ? 'Scanning...' : 'Scan USB Ports'}</span>
          </button>
        </div>

        {usbSerialPorts.length === 0 ? (
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-4 text-xs text-slate-400 space-y-2">
            <div className="flex items-center gap-2 text-slate-200 font-mono font-semibold">
              <HelpCircle className="w-4 h-4 text-amber-400" />
              <span>No USB Serial COM port currently detected on the laptop</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-400">
              <li>Plug your ESP32 / Arduino into USB using a <strong>data-capable USB cable</strong> (many power-bank cables are charge-only).</li>
              <li>Check if Windows Device Manager shows it under <strong>Ports (COM &amp; LPT)</strong> or <strong>Other Devices</strong> (if it needs CP2102 or CH340 driver).</li>
              <li>If your hardware uses a custom USB HID/Wi-Fi endpoint or Bluetooth SPP, check the Bluetooth ports or Web Serial picker below.</li>
            </ul>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {usbSerialPorts.map(port => {
              const isThisConnected =
                serialConnected && hardwareConnectionSource === 'bridge' && connectedPortName === port.portName;
              const isBusy = connectingPort === port.portName;

              return (
                <div
                  key={port.portName}
                  className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isThisConnected
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-[#0d121e] border-[#23324d]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="font-mono text-xs font-bold text-slate-100">{port.portName}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        {port.isUsbSerial ? 'USB UART' : 'SERIAL'}
                      </span>
                      {port.vendorId && (
                        <span className="text-[10px] font-mono text-slate-400">
                          {port.vendorId}:{port.productId}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-300 truncate" title={port.friendlyName}>
                      {port.friendlyName}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      Manufacturer: {port.manufacturer} • Status: {port.status}
                    </div>
                  </div>

                  {isThisConnected ? (
                    <button
                      onClick={disconnectSerial}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-mono text-xs font-semibold transition-colors"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleBridgeConnect(port.portName)}
                      disabled={isBusy}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <PlugZap className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'Connecting...' : 'Connect'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Authorized Browser Web Serial Ports (USB Devices Only) */}
        {usbAuthorizedPorts.length > 0 && (
          <div className="pt-2 border-t border-[#1e293b] space-y-2">
            <div className="text-[11px] font-mono text-slate-400 uppercase">
              Previously Paired USB Web Serial Devices
            </div>
            <div className="flex flex-wrap gap-2">
              {usbAuthorizedPorts.map(wp => (
                <button
                  key={wp.index}
                  onClick={() => handleWebSerialConnect(wp.port)}
                  disabled={serialConnected && hardwareConnectionSource === 'webserial'}
                  className="flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg bg-[#0d121e] hover:bg-[#151c2e] text-emerald-300 border border-emerald-500/30 disabled:opacity-50 transition-colors"
                >
                  <Usb className="w-3.5 h-3.5" />
                  <span>Quick Connect: {wp.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Allow clearing accidentally-paired Bluetooth/non-USB Web Serial ports */}
        {nonUsbAuthorizedPorts.length > 0 && (
          <div className="pt-2 border-t border-[#1e293b] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-amber-300/90">
            <span>
              Browser has {nonUsbAuthorizedPorts.length} old non-USB/Bluetooth port permission saved — remove it so it doesn&apos;t interfere.
            </span>
            <button
              onClick={async () => {
                for (const wp of nonUsbAuthorizedPorts) {
                  await forgetWebSerialPort(wp.port);
                }
              }}
              className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 transition-colors"
            >
              Remove Old Non-USB Port
            </button>
          </div>
        )}
      </div>

      {/* Hardware Connection Card & Protocol */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              USB SERIAL PORT CONFIGURATION
            </h2>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
                serialConnected
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {serialConnected && <CheckCircle2 className="w-3 h-3" />}
              {serialConnected
                ? `CONNECTED (${connectedPortName || hardwareConnectionSource.toUpperCase()})`
                : 'DISCONNECTED'}
            </span>
          </div>

          <div className="space-y-3 font-mono text-xs">
            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Active Transport:</span>
              <span className="text-slate-100 font-bold">
                {hardwareConnectionSource === 'bridge'
                  ? `Backend Serial Bridge (${connectedPortName})`
                  : hardwareConnectionSource === 'webserial'
                  ? 'Browser Web Serial API'
                  : 'Not Connected'}
              </span>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Baud Rate:</span>
              <select
                value={hardwareBaudRate}
                onChange={e => handleBaudChange(parseInt(e.target.value, 10))}
                disabled={serialConnected}
                className="bg-[#151c2e] border border-[#23324d] rounded px-2.5 py-1 text-slate-200 font-mono text-xs"
              >
                <option value={9600}>9600 bps (Arduino Default)</option>
                <option value={57600}>57600 bps</option>
                <option value={115200}>115200 bps (ESP32 Recommended)</option>
                <option value={230400}>230400 bps</option>
                <option value={921600}>921600 bps (High-Speed)</option>
              </select>
            </div>

            <div className="flex justify-between items-center bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
              <span className="text-slate-400">Live RX Telemetry:</span>
              <span className="text-cyan-400">
                {hardwareRxStats.linesReceived} lines • {hardwareDiagnostics.validPackets} valid / {hardwareDiagnostics.invalidPackets} invalid pkts
              </span>
            </div>
          </div>

          {serialConnected && hardwareDiagnostics.validPackets === 0 && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-xs text-amber-300 font-mono space-y-1">
              <div className="font-bold">USB Port Open — No Valid ADC Samples Yet</div>
              <div className="text-[11px] font-sans text-amber-200/90">
                USB connection alone does not verify bio-signal acquisition. Press the <strong>EN / RST</strong> button on the ESP32, confirm baud rate is <strong>115200</strong>, and verify <code>HPI,...</code> frames appear in the monitor below.
              </div>
            </div>
          )}

          {(serialError || hardwareDiagnostics.baudWarning) && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-xs text-red-300 font-mono space-y-1">
              <div className="font-bold">Connection / Framing Diagnostic:</div>
              <div>{serialError || hardwareDiagnostics.baudWarning}</div>
            </div>
          )}

          {/* Connect / Disconnect Buttons */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            {serialConnected ? (
              <button
                onClick={disconnectSerial}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-mono text-xs font-semibold transition-colors"
              >
                <Unplug className="w-4 h-4" />
                <span>Disconnect USB Device</span>
              </button>
            ) : (
              <button
                onClick={() => handleWebSerialConnect()}
                disabled={!isSecureContext || connectingPort === 'webserial'}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-semibold shadow-[0_0_15px_rgba(6,182,212,0.3)] disabled:opacity-50 transition-all"
              >
                <Radio className="w-4 h-4" />
                <span>
                  {connectingPort === 'webserial'
                    ? 'Waiting for Port Picker...'
                    : 'Select & Connect via Browser (Web Serial)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Documented Serial Protocol Specification */}
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              DOCUMENTED UART PACKET PROTOCOL
            </h2>
            <span className="text-[10px] font-mono text-emerald-400">HPI CSV + Raw Numeric</span>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            The ESP32 firmware streams 200 telemetry lines per second over USB serial at 115200 baud formatted as (raw numeric / CSV / JSON lines are also auto-parsed):
          </p>

          <div className="bg-[#060911] border border-[#1e293b] rounded-lg p-3 font-mono text-xs text-cyan-300 overflow-x-auto">
            <code>HPI,&lt;timestamp_ms&gt;,&lt;raw_adc&gt;,&lt;adc_mv&gt;,&lt;is_event&gt;,&lt;leads_off&gt;</code>
          </div>

          <div className="space-y-1.5 text-[11px] font-mono text-slate-400">
            <div><strong className="text-slate-200">HPI:</strong> Packet header prefix identifier</div>
            <div><strong className="text-slate-200">timestamp_ms:</strong> Microcontroller uptime in milliseconds</div>
            <div><strong className="text-slate-200">raw_adc:</strong> Raw 12-bit integer count (0 to 4095; 0/4095 = rail clipping)</div>
            <div><strong className="text-slate-200">adc_mv:</strong> Calibrated voltage in mV converted from the same raw_adc sample (no dual-read skew)</div>
            <div><strong className="text-slate-200">is_event:</strong> 0 from ESP32 (event detection executes once in host DSP)</div>
            <div><strong className="text-slate-200">leads_off:</strong> 1 if AD8232 LO+ or LO- is HIGH; 0 does NOT validate 2-electrode contact (UNKNOWN)</div>
          </div>
        </div>
      </div>

      {/* Live Hardware Verification & ESP32 ADC Diagnostics */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              LIVE HARDWARE SIGNAL &amp; ADC DIAGNOSTICS
            </h2>
          </div>
          <span
            className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full font-bold border ${
              hardwareDiagnostics.signalQuality === 'GOOD'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : hardwareDiagnostics.signalQuality === 'FAIR'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : hardwareDiagnostics.signalQuality === 'CLIPPED' ||
                  hardwareDiagnostics.signalQuality === 'POOR' ||
                  hardwareDiagnostics.signalQuality === 'INVALID'
                ? 'bg-red-500/20 text-red-300 border-red-500/40'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            SIGNAL QUALITY: {hardwareDiagnostics.signalQuality}
          </span>
        </div>

        {/* Distinct Acquisition Pipeline Status Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 font-mono text-[11px]">
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">1. USB Port</span>
            <span className={hardwareDiagnostics.usbConnected ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
              {hardwareDiagnostics.usbConnected ? 'CONNECTED' : 'DISCONNECTED'}
            </span>
          </div>
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">2. Serial Data</span>
            <span className={hardwareDiagnostics.serialDataReceiving ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
              {hardwareDiagnostics.serialDataReceiving ? 'RECEIVING' : 'NONE'}
            </span>
          </div>
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">3. Valid ADC</span>
            <span className={hardwareDiagnostics.validSamplesReceiving ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
              {hardwareDiagnostics.validSamplesReceiving ? 'RECEIVING' : 'NONE'}
            </span>
          </div>
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">4. ADC Range</span>
            <span
              className={
                hardwareDiagnostics.withinMeasurableRange === true
                  ? 'text-emerald-400 font-bold'
                  : hardwareDiagnostics.withinMeasurableRange === false
                  ? 'text-red-400 font-bold'
                  : 'text-slate-400'
              }
            >
              {hardwareDiagnostics.withinMeasurableRange === true
                ? 'MEASURABLE'
                : hardwareDiagnostics.withinMeasurableRange === false
                ? 'SATURATED'
                : 'UNKNOWN'}
            </span>
          </div>
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">5. ADC Clipping</span>
            <span
              className={
                hardwareDiagnostics.isClipping || hardwareDiagnostics.clippingCount > 0
                  ? 'text-red-400 font-bold'
                  : hardwareDiagnostics.validPackets > 0
                  ? 'text-emerald-400 font-bold'
                  : 'text-slate-400'
              }
            >
              {hardwareDiagnostics.validPackets === 0
                ? 'UNKNOWN'
                : hardwareDiagnostics.isClipping
                ? 'ACTIVE CLIP'
                : hardwareDiagnostics.clippingCount > 0
                ? `${hardwareDiagnostics.clippingPct}% CLIPPED`
                : '0%'}
            </span>
          </div>
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">6. AD8232 LO+/LO-</span>
            <span
              className={
                hardwareDiagnostics.leadsOffStatus === 'LEADS_OFF'
                  ? 'text-red-400 font-bold'
                  : 'text-amber-300 font-bold'
              }
            >
              {hardwareDiagnostics.leadsOffStatus === 'LEADS_OFF'
                ? `LEADS OFF (${hardwareDiagnostics.leadsOffPct}%)`
                : 'UNKNOWN (2E)'}
            </span>
          </div>
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">7. Quality / FW</span>
            <span className="text-cyan-300 font-bold block">{hardwareDiagnostics.signalQuality}</span>
            <span className={`text-[9px] ${hardwareDiagnostics.firmwareVerified ? 'text-emerald-400' : 'text-amber-400'}`}>
              {hardwareDiagnostics.firmwareVerified
                ? `FW OK (${hardwareDiagnostics.firmwareVersion})`
                : hardwareDiagnostics.firmwareVersion
                ? `FW: ${hardwareDiagnostics.firmwareVersion}`
                : 'FW UNVERIFIED'}
            </span>
          </div>
        </div>

        {/* Firmware Verification / Mismatch Warning */}
        {serialConnected && hardwareDiagnostics.firmwareWarning && (
          <div className="bg-amber-500/15 border border-amber-500/40 rounded-lg p-3.5 text-xs text-amber-200 space-y-1">
            <div className="font-mono font-bold text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>FIRMWARE VERSION VERIFICATION WARNING (Expected: {EXPECTED_HPI_FIRMWARE_VERSION})</span>
            </div>
            <p className="text-[11px] text-amber-200/90">{hardwareDiagnostics.firmwareWarning}</p>
          </div>
        )}

        {/* Raw ADC = 0 vs Non-Zero Voltage Inconsistency Warning */}
        {hardwareDiagnostics.isAdcVoltageInconsistent && (
          <div className="bg-red-500/15 border border-red-500/40 rounded-lg p-3.5 text-xs text-red-200 space-y-1">
            <div className="font-mono font-bold text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>
                RAW ADC / VOLTAGE INCONSISTENCY DETECTED (ADC: {hardwareDiagnostics.latestRawAdc}, Voltage: {hardwareDiagnostics.latestAdcMv?.toFixed(1) ?? '—'} mV • {hardwareDiagnostics.inconsistentPct}% mismatched)
              </span>
            </div>
            <p className="text-[11px] text-red-200/90">
              When raw ADC is <strong>0</strong> while calibrated voltage stays around <strong>~142 mV</strong>, GPIO34 is sitting inside the ESP32 ADC1 bottom dead zone (0–142 mV offset) — AD8232 OUTPUT is railed near GND instead of ~1650 mV mid-rail. Calibration is blocked until hardware biasing is corrected.
            </p>
          </div>
        )}

        {/* ADC Saturation Warning Banner */}
        {(hardwareDiagnostics.isClipping || hardwareDiagnostics.max4095Count > 0 || hardwareDiagnostics.zeroCount > 0) && (
          <div className="bg-red-500/15 border border-red-500/40 rounded-lg p-3.5 text-xs text-red-200 space-y-1">
            <div className="font-mono font-bold text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>
                ADC SATURATION / CLIPPING DETECTED (4095 count: {hardwareDiagnostics.max4095Count} • 0 count: {hardwareDiagnostics.zeroCount} • {hardwareDiagnostics.clippingPct}%)
              </span>
            </div>
            <p className="text-[11px] text-red-200/90">
              A raw ADC value of <strong>4095</strong> (or <strong>0</strong>) indicates GPIO34 is pinned at the ADC rail, not a valid plant bio-potential. Check AD8232 <strong>OUTPUT → GND</strong> DC voltage with a multimeter (expected ~1.65V mid-rail), verify 3.3V power, SDN (GPIO27), and electrode/ground wiring.
            </p>
          </div>
        )}

        {/* Numeric ADC Diagnostics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
            <span className="text-[10px] text-slate-500 uppercase block">Raw ADC (0–4095)</span>
            <span
              className={`text-lg font-bold ${
                hardwareDiagnostics.isClipping ? 'text-red-400' : 'text-cyan-400'
              }`}
            >
              {hardwareDiagnostics.latestRawAdc !== null ? hardwareDiagnostics.latestRawAdc : '—'}
            </span>
            <span className="text-[10px] text-slate-500 block">
              {hardwareDiagnostics.latestRawAdc === 4095
                ? 'Saturated High (4095)'
                : hardwareDiagnostics.latestRawAdc === 0
                ? 'Saturated Low (0)'
                : 'GPIO34 (ADC1_CH6)'}
            </span>
          </div>

          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
            <span className="text-[10px] text-slate-500 uppercase block">ADC Voltage</span>
            <span className="text-lg font-bold text-emerald-400">
              {hardwareDiagnostics.latestAdcMv !== null ? `${hardwareDiagnostics.latestAdcMv.toFixed(1)} mV` : '—'}
            </span>
            <span className="text-[10px] text-slate-500 block">Single-Sample Calibrated mV</span>
          </div>

          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
            <span className="text-[10px] text-slate-500 uppercase block">Valid Samples / Sec</span>
            <span className="text-lg font-bold text-slate-100">
              {hardwareDiagnostics.validSamplesPerSec.toFixed(1)} Hz
            </span>
            <span className="text-[10px] text-slate-500 block">Target: 200.0 Hz</span>
          </div>

          <div className="bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
            <span className="text-[10px] text-slate-500 uppercase block">ADC Min / Max / Avg</span>
            <span className="text-sm font-bold text-slate-200 block mt-1">
              {hardwareDiagnostics.minAdc !== null ? hardwareDiagnostics.minAdc : '—'} /{' '}
              {hardwareDiagnostics.maxAdc !== null ? hardwareDiagnostics.maxAdc : '—'} /{' '}
              {hardwareDiagnostics.avgAdc !== null ? hardwareDiagnostics.avgAdc : '—'}
            </span>
            <span className="text-[10px] text-slate-500 block">
              Packets: {hardwareDiagnostics.validPackets} ok / {hardwareDiagnostics.invalidPackets} err
            </span>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 font-mono">
          * Note: AD8232 LO+/LO- pins reading LOW does NOT prove valid ZZ plant tissue contact if pins are unwired or electrode impedance is abnormal.
        </p>
      </div>

      {/* Live Incoming Hardware Serial Console */}
      <div className="bg-[#0b101c] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-3">
        <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
          <div className="flex items-center gap-2 font-mono">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              LIVE HARDWARE SERIAL MONITOR ({hardwareBaudRate} BAUD)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAutoScrollLogs(prev => !prev)}
              className={`text-[11px] font-mono px-2.5 py-1 rounded border transition-colors ${
                autoScrollLogs
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
              }`}
            >
              {autoScrollLogs ? 'Auto-Scroll: ON' : 'Auto-Scroll: OFF'}
            </button>
            <button
              onClick={clearHardwareLogs}
              className="flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        <div
          ref={logContainerRef}
          className="h-52 w-full bg-[#060911] border border-[#1e293b] rounded-lg p-3 font-mono text-xs overflow-y-auto space-y-1 select-text"
        >
          {hardwareLogs.length === 0 ? (
            <div className="text-slate-500">
              Waiting for serial data... Connect a USB port above to inspect live incoming packets.
            </div>
          ) : (
            hardwareLogs.map((line, i) => (
              <div
                key={i}
                className={
                  line.includes('ERROR') || line.includes('denied')
                    ? 'text-red-400'
                    : line.includes('HPI,')
                    ? 'text-emerald-300'
                    : 'text-slate-300'
                }
              >
                {line}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Embedded Arduino Firmware File Viewer */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
          <div className="flex items-center gap-2">
            <FileCode className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              VERIFIED ARDUINO C++ FIRMWARE: firmware/esp32/HPI_Firmware.ino
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadFirmware}
              className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .INO File</span>
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Upload firmware <strong>{EXPECTED_HPI_FIRMWARE_VERSION}</strong> (<strong>TWO-ELECTRODE EXPERIMENTAL</strong>: RA &amp; LA inputs only; RL disconnected) directly to your ESP32 DevKit V1 using the Arduino IDE. It performs <strong>single-sample</strong> 12-bit ADC acquisition on GPIO34 at 200 Hz and derives mV from that same reading without double-sampling or filtering. Firmware does <strong>not</strong> disable the AD8232 RLD amplifier or claim two-electrode contact is validated via LO+/LO-.
        </p>

        <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-[11px] text-amber-200/90 space-y-1">
          <div className="font-mono font-bold text-amber-300">
            Required AD8232 Hardware Changes Before Two-Electrode Operation:
          </div>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>Standard CJMCU-8232 boards are wired for 3 electrodes (RA, LA, RL). Leaving RL open without hardware DC biasing lets RA/LA drift and rails OUTPUT to <code>4095</code> or <code>0</code> (causing ~142 mV ADC dead-zone floor readings and fluctuating LO+/LO-).</li>
            <li>Per the AD8232 datasheet (<em>Two-Electrode Configuration</em>), fit symmetric <strong>10 MΩ DC bias resistors</strong> from <code>RA (+IN)</code> and <code>LA (-IN)</code> to <code>REFOUT (~1.65 V)</code> on the PCB with RL disconnected from the plant.</li>
          </ul>
        </div>

        <div className="bg-[#060911] border border-[#1e293b] rounded-lg p-4 font-mono text-xs text-slate-300 max-h-60 overflow-y-auto">
          <pre>{firmwareInoSource}</pre>
        </div>
      </div>
    </div>
  );
};
