// ==========================================
// HPI - Web Serial API Hardware Service
// Connects to physical ESP32 / USB UART devices in Chromium browsers.
// Strict HPI packet validation, calibrated adc_mv preservation,
// DTR/RTS signal setup, baud-mismatch diagnostics, and clean reconnects.
// ==========================================

import {
  isAdcVoltagePairInconsistent,
} from '../signalProcessing/adcIntegrity';

export const EXPECTED_HPI_FIRMWARE_VERSION = 'HPI-2E-v2.1.0';

export interface SerialTelemetryPacket {
  timestampMs: number;
  rawAdc: number;
  rawVoltageMv: number;
  adcVoltageMv: number;
  isEvent: boolean;
  leadsOff: boolean;
  isClipped: boolean;
  isBottomRailZero: boolean;
  isSaturated4095: boolean;
  isAdcVoltageInconsistent: boolean;
}

export interface FirmwareLogMetadata {
  firmwareVersion: string | null;
  isVerified: boolean;
  isLegacyOrMismatch: boolean;
  singleSampleAdc: boolean | null;
}

export function parseFirmwareDiagLog(rawLine: string): FirmwareLogMetadata | null {
  const line = (rawLine || '').trim();
  if (!line.startsWith('[FW]') && !line.startsWith('[ADC DIAG]')) {
    return null;
  }

  const verMatch = line.match(/(?:VERSION|fw)=([^\s|]+)/i);
  const singleMatch = line.match(/(?:SINGLE_SAMPLE_ADC|adcSample)=([^\s|]+)/i);
  const firmwareVersion = verMatch ? verMatch[1].trim() : null;
  const isVerified = firmwareVersion === EXPECTED_HPI_FIRMWARE_VERSION;
  const isLegacyOrMismatch =
    firmwareVersion !== null
      ? firmwareVersion !== EXPECTED_HPI_FIRMWARE_VERSION
      : line.startsWith('[ADC DIAG]');
  const singleSampleAdc = singleMatch
    ? singleMatch[1] === '1' || singleMatch[1].toUpperCase() === 'SINGLE'
    : null;

  return {
    firmwareVersion,
    isVerified,
    isLegacyOrMismatch,
    singleSampleAdc,
  };
}

export interface ParsedSerialResult {
  kind: 'valid' | 'invalid' | 'log';
  packet: SerialTelemetryPacket | null;
  reason?: string;
}

export interface AuthorizedWebSerialPortInfo {
  index: number;
  port: any;
  usbVendorId: number | null;
  usbProductId: number | null;
  isUsbDevice: boolean;
  label: string;
}

export type SerialPacketCallback = (packet: SerialTelemetryPacket) => void;
export type SerialPacketErrorCallback = (reason: string, rawLine: string) => void;
export type SerialLogCallback = (log: string) => void;
export type SerialStatusCallback = (connected: boolean, error?: string) => void;
export type SerialPortsChangedCallback = (ports: AuthorizedWebSerialPortInfo[]) => void;

const STRICT_INT_REGEX = /^\d+$/;
const STRICT_FLOAT_REGEX = /^-?\d+(?:\.\d+)?$/;

export function parseSerialLineDetailed(rawLine: string): ParsedSerialResult {
  const line = (rawLine || '').trim();
  if (!line) {
    return { kind: 'log', packet: null };
  }

  // Detect likely baud rate mismatch / garbled binary framing
  if (/[\uFFFD\x00-\x08\x0B\x0C\x0E-\x1F]/.test(line)) {
    return {
      kind: 'invalid',
      packet: null,
      reason: 'Garbled serial bytes received (possible baud rate mismatch — verify 115200 bps).',
    };
  }

  // 1. Canonical HPI protocol: HPI,<timestamp_ms>,<raw_adc>,<adc_mv>,<is_event>,<leads_off>
  if (line.startsWith('HPI,') || line === 'HPI') {
    const parts = line.split(',');
    if (parts.length < 6) {
      return {
        kind: 'invalid',
        packet: null,
        reason: `Incomplete HPI packet (${parts.length}/6 fields): ${line}`,
      };
    }

    const tsStr = parts[1].trim();
    const adcStr = parts[2].trim();
    const mvStr = parts[3].trim();
    const evtStr = parts[4].trim();
    const loStr = parts[5].trim();

    if (!STRICT_INT_REGEX.test(tsStr)) {
      return { kind: 'invalid', packet: null, reason: `Invalid timestamp_ms: "${tsStr}"` };
    }
    if (!STRICT_INT_REGEX.test(adcStr)) {
      return { kind: 'invalid', packet: null, reason: `Invalid raw_adc: "${adcStr}"` };
    }
    if (!STRICT_FLOAT_REGEX.test(mvStr)) {
      return { kind: 'invalid', packet: null, reason: `Invalid adc_mv: "${mvStr}"` };
    }
    if ((evtStr !== '0' && evtStr !== '1') || (loStr !== '0' && loStr !== '1')) {
      return {
        kind: 'invalid',
        packet: null,
        reason: `Invalid event/leads flag in HPI packet: "${evtStr},${loStr}"`,
      };
    }

    const timestampMs = Number(tsStr);
    const rawAdc = Number(adcStr);
    const adcVoltageMv = Number(mvStr);

    if (!Number.isSafeInteger(timestampMs) || timestampMs < 0) {
      return { kind: 'invalid', packet: null, reason: `Out-of-range timestamp_ms: ${tsStr}` };
    }
    if (!Number.isInteger(rawAdc) || rawAdc < 0 || rawAdc > 4095) {
      return { kind: 'invalid', packet: null, reason: `Out-of-range raw_adc (${rawAdc}; expected 0-4095)` };
    }
    if (!Number.isFinite(adcVoltageMv) || adcVoltageMv < 0 || adcVoltageMv > 3500) {
      return { kind: 'invalid', packet: null, reason: `Out-of-range adc_mv (${adcVoltageMv})` };
    }

    return {
      kind: 'valid',
      packet: {
        timestampMs,
        rawAdc,
        rawVoltageMv: adcVoltageMv,
        adcVoltageMv,
        isEvent: evtStr === '1',
        leadsOff: loStr === '1',
        isClipped: rawAdc === 0 || rawAdc === 4095,
        isBottomRailZero: rawAdc === 0,
        isSaturated4095: rawAdc === 4095,
        isAdcVoltageInconsistent: isAdcVoltagePairInconsistent(adcVoltageMv, rawAdc),
      },
    };
  }

  // 2. JSON telemetry fallback: {"adc":2048,"mv":1650} or {"rawVoltageMv":1650}
  if (line.startsWith('{') && line.endsWith('}')) {
    try {
      const obj = JSON.parse(line);
      const hasAdc = obj.rawAdc !== undefined || obj.adc !== undefined;
      const hasMv =
        obj.adcVoltageMv !== undefined ||
        obj.rawVoltageMv !== undefined ||
        obj.mv !== undefined ||
        obj.voltage !== undefined;
      const rawAdc = hasAdc ? Number(obj.rawAdc ?? obj.adc) : Number.NaN;
      const rawVoltageMv = hasMv
        ? Number(obj.adcVoltageMv ?? obj.rawVoltageMv ?? obj.mv ?? obj.voltage)
        : Number.NaN;

      if (hasAdc && (!Number.isInteger(rawAdc) || rawAdc < 0 || rawAdc > 4095)) {
        return { kind: 'invalid', packet: null, reason: `Out-of-range JSON ADC: ${rawAdc}` };
      }
      if (hasMv && (!Number.isFinite(rawVoltageMv) || rawVoltageMv < 0 || rawVoltageMv > 3500)) {
        return { kind: 'invalid', packet: null, reason: `Out-of-range JSON mV: ${rawVoltageMv}` };
      }
      if (Number.isFinite(rawAdc) || Number.isFinite(rawVoltageMv)) {
        const adc = Number.isFinite(rawAdc)
          ? rawAdc
          : Math.max(0, Math.min(4095, Math.round((rawVoltageMv / 3300) * 4095)));
        const mv = Number.isFinite(rawVoltageMv) ? rawVoltageMv : (adc / 4095) * 3300;
        const ts = obj.timestampMs ?? obj.ts;
        const timestampMs = ts !== undefined && Number.isFinite(Number(ts)) && Number(ts) >= 0 ? Number(ts) : Date.now();
        return {
          kind: 'valid',
          packet: {
            timestampMs,
            rawAdc: adc,
            rawVoltageMv: mv,
            adcVoltageMv: mv,
            isEvent: Boolean(obj.isEvent),
            leadsOff: Boolean(obj.leadsOff),
            isClipped: adc === 0 || adc === 4095,
            isBottomRailZero: adc === 0,
            isSaturated4095: adc === 4095,
            isAdcVoltageInconsistent: isAdcVoltagePairInconsistent(mv, adc),
          },
        };
      }
    } catch {
      return { kind: 'invalid', packet: null, reason: `Malformed JSON serial line: ${line}` };
    }
  }

  // 3. Fallback numeric CSV / single value (e.g. "2048,1650.25" or "1650.25" or "2048")
  const csvNumeric = line.match(/^(-?\d+(?:\.\d+)?)(?:\s*,\s*(-?\d+(?:\.\d+)?))?$/);
  if (csvNumeric) {
    const v1 = parseFloat(csvNumeric[1]);
    const v2 = csvNumeric[2] !== undefined ? parseFloat(csvNumeric[2]) : null;
    if (v2 !== null) {
      const adc = Math.round(v1);
      if (!Number.isFinite(v1) || adc < 0 || adc > 4095 || !Number.isFinite(v2) || v2 < 0 || v2 > 3500) {
        return { kind: 'invalid', packet: null, reason: `Out-of-range numeric CSV values: ${line}` };
      }
      return {
        kind: 'valid',
        packet: {
          timestampMs: Date.now(),
          rawAdc: adc,
          rawVoltageMv: v2,
          adcVoltageMv: v2,
          isEvent: false,
          leadsOff: false,
          isClipped: adc === 0 || adc === 4095,
          isBottomRailZero: adc === 0,
          isSaturated4095: adc === 4095,
          isAdcVoltageInconsistent: isAdcVoltagePairInconsistent(v2, adc),
        },
      };
    }

    const isInteger = !csvNumeric[1].includes('.');
    if (isInteger) {
      if (v1 < 0 || v1 > 4095) {
        return { kind: 'invalid', packet: null, reason: `Out-of-range integer ADC value: ${v1}` };
      }
      const mv = (v1 / 4095) * 3300;
      return {
        kind: 'valid',
        packet: {
          timestampMs: Date.now(),
          rawAdc: v1,
          rawVoltageMv: mv,
          adcVoltageMv: mv,
          isEvent: false,
          leadsOff: false,
          isClipped: v1 === 0 || v1 === 4095,
          isBottomRailZero: v1 === 0,
          isSaturated4095: v1 === 4095,
          isAdcVoltageInconsistent: false,
        },
      };
    }

    if (v1 < 0 || v1 > 3500) {
      return { kind: 'invalid', packet: null, reason: `Out-of-range float mV value: ${v1}` };
    }
    const adc = Math.max(0, Math.min(4095, Math.round((v1 / 3300) * 4095)));
    return {
      kind: 'valid',
      packet: {
        timestampMs: Date.now(),
        rawAdc: adc,
        rawVoltageMv: v1,
        adcVoltageMv: v1,
        isEvent: false,
        leadsOff: false,
        isClipped: adc === 0 || adc === 4095,
        isBottomRailZero: adc === 0,
        isSaturated4095: adc === 4095,
        isAdcVoltageInconsistent: false,
      },
    };
  }

  // Known text log lines ([SYSTEM], [CONFIG], [ADC DIAG], etc.)
  return { kind: 'log', packet: null };
}

export function parseSerialLine(rawLine: string): SerialTelemetryPacket | null {
  return parseSerialLineDetailed(rawLine).packet;
}

const KNOWN_USB_VENDORS: Record<number, string> = {
  0x10c4: 'Silicon Labs CP210x',
  0x1a86: 'WCH CH340/CH341/CH9102',
  0x0403: 'FTDI USB UART',
  0x303a: 'Espressif Native USB (ESP32-S2/S3/C3)',
  0x2341: 'Arduino',
  0x2a03: 'Arduino',
  0x067b: 'Prolific PL2303',
  0x0483: 'STMicroelectronics Virtual COM',
  0x2e8a: 'Raspberry Pi Pico / RP2040',
};

const USB_SERIAL_FILTERS = Object.keys(KNOWN_USB_VENDORS).map(vid => ({
  usbVendorId: Number(vid),
}));

function formatPortLabel(port: any, index: number): AuthorizedWebSerialPortInfo {
  const info = typeof port?.getInfo === 'function' ? port.getInfo() : {};
  const vid = typeof info.usbVendorId === 'number' ? info.usbVendorId : null;
  const pid = typeof info.usbProductId === 'number' ? info.usbProductId : null;
  const vendorName = vid !== null ? KNOWN_USB_VENDORS[vid] : undefined;
  const vidHex = vid !== null ? `0x${vid.toString(16).toUpperCase().padStart(4, '0')}` : null;
  const pidHex = pid !== null ? `0x${pid.toString(16).toUpperCase().padStart(4, '0')}` : null;

  const label = vendorName
    ? `${vendorName} (${vidHex}:${pidHex})`
    : vidHex
    ? `USB Serial Device (${vidHex}:${pidHex})`
    : `Non-USB / Bluetooth Serial Port #${index + 1}`;

  return {
    index,
    port,
    usbVendorId: vid,
    usbProductId: pid,
    isUsbDevice: vid !== null,
    label,
  };
}

function formatWebSerialError(err: any): string {
  const name = err?.name || '';
  const msg = err?.message || 'Failed to open serial port';

  if (name === 'NotFoundError') {
    return 'No port selected in browser picker. Make sure the USB cable supports data and drivers (CP210x/CH340) are installed.';
  }
  if (name === 'NetworkError' || /failed to open|access.*denied|in use/i.test(msg)) {
    return 'Failed to open serial port — it is likely in use by Arduino IDE Serial Monitor, PlatformIO, or another tab. Close other serial apps and retry.';
  }
  if (name === 'InvalidStateError') {
    return 'Serial port is already open or in an invalid state. Try unplugging and reconnecting the USB cable.';
  }
  if (name === 'SecurityError') {
    return 'Web Serial blocked by browser security context. Use http://localhost:5173 or the Backend Serial Bridge below.';
  }
  return msg;
}

export class WebSerialManager {
  private port: any = null;
  private reader: any = null;
  private isReading: boolean = false;
  private streamToken: number = 0;
  private baudRate: number = 115200;
  private textDecoder: TextDecoder = new TextDecoder();
  private incomingBuffer: string = '';

  private packetCallbacks: Set<SerialPacketCallback> = new Set();
  private packetErrorCallbacks: Set<SerialPacketErrorCallback> = new Set();
  private logCallbacks: Set<SerialLogCallback> = new Set();
  private statusCallbacks: Set<SerialStatusCallback> = new Set();
  private portsChangedCallbacks: Set<SerialPortsChangedCallback> = new Set();
  private listenersBound: boolean = false;
  private disconnectHandler: (() => void) | null = null;

  constructor() {
    this.bindNavigatorSerialEvents();
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public isSecureContextSupported(): boolean {
    return typeof window !== 'undefined' && window.isSecureContext && this.isSupported();
  }

  private bindNavigatorSerialEvents(): void {
    if (this.listenersBound || !this.isSupported()) return;
    try {
      // @ts-ignore - Web Serial API
      navigator.serial.addEventListener('connect', async () => {
        const ports = await this.getAuthorizedPorts();
        this.portsChangedCallbacks.forEach(cb => cb(ports));
        this.notifyLog('[WEB SERIAL] Authorized USB serial device plugged in.');
      });
      // @ts-ignore - Web Serial API
      navigator.serial.addEventListener('disconnect', async (event: any) => {
        if (this.port && event?.target === this.port) {
          this.notifyLog('[WEB SERIAL] Active USB device disconnected.');
          await this.cleanupPort();
          this.notifyStatus(false, 'USB device was unplugged.');
        }
        const ports = await this.getAuthorizedPorts();
        this.portsChangedCallbacks.forEach(cb => cb(ports));
      });
      this.listenersBound = true;
    } catch {
      // Ignore environments without EventTarget on navigator.serial
    }
  }

  public async getAuthorizedPorts(): Promise<AuthorizedWebSerialPortInfo[]> {
    if (!this.isSupported()) return [];
    try {
      // @ts-ignore - Web Serial API
      const ports: any[] = await navigator.serial.getPorts();
      return ports.map((p, idx) => formatPortLabel(p, idx));
    } catch {
      return [];
    }
  }

  public setBaudRate(rate: number): void {
    this.baudRate = rate;
  }

  public getBaudRate(): number {
    return this.baudRate;
  }

  public isConnected(): boolean {
    return this.port !== null && this.isReading;
  }

  public onPacket(cb: SerialPacketCallback): () => void {
    this.packetCallbacks.add(cb);
    return () => this.packetCallbacks.delete(cb);
  }

  public onPacketError(cb: SerialPacketErrorCallback): () => void {
    this.packetErrorCallbacks.add(cb);
    return () => this.packetErrorCallbacks.delete(cb);
  }

  public onLog(cb: SerialLogCallback): () => void {
    this.logCallbacks.add(cb);
    return () => this.logCallbacks.delete(cb);
  }

  public onStatus(cb: SerialStatusCallback): () => void {
    this.statusCallbacks.add(cb);
    return () => this.statusCallbacks.delete(cb);
  }

  public onPortsChanged(cb: SerialPortsChangedCallback): () => void {
    this.portsChangedCallbacks.add(cb);
    return () => this.portsChangedCallbacks.delete(cb);
  }

  private notifyStatus(connected: boolean, error?: string): void {
    this.statusCallbacks.forEach(cb => cb(connected, error));
  }

  private notifyLog(log: string): void {
    this.logCallbacks.forEach(cb => cb(log));
  }

  public async sendCommand(command: string): Promise<boolean> {
    if (!this.port || !this.port.writable || !this.isReading) return false;
    try {
      const writer = this.port.writable.getWriter();
      const encoder = new TextEncoder();
      await writer.write(encoder.encode(`${command.trim()}\n`));
      writer.releaseLock();
      return true;
    } catch {
      return false;
    }
  }

  private async cleanupPort(): Promise<void> {
    this.streamToken++;
    this.isReading = false;
    this.incomingBuffer = '';
    this.textDecoder = new TextDecoder();
    try {
      if (this.reader) {
        try {
          await this.reader.cancel();
        } catch {
          // Ignore cancel error if port already unplugged
        }
        try {
          this.reader.releaseLock();
        } catch {
          // Ignore releaseLock error
        }
        this.reader = null;
      }
      if (this.port) {
        if (this.disconnectHandler && typeof this.port.removeEventListener === 'function') {
          this.port.removeEventListener('disconnect', this.disconnectHandler);
        }
        this.disconnectHandler = null;
        try {
          await this.port.close();
        } catch {
          // Ignore close error if port already closed/unplugged
        }
        this.port = null;
      }
    } catch {
      this.port = null;
      this.reader = null;
    }
  }

  public async forgetAuthorizedPort(port: any): Promise<void> {
    if (this.port === port) {
      await this.disconnect();
    }
    if (port && typeof port.forget === 'function') {
      try {
        await port.forget();
      } catch {
        // Ignore if browser does not support forget()
      }
    }
    const ports = await this.getAuthorizedPorts();
    this.portsChangedCallbacks.forEach(cb => cb(ports));
  }

  public async connect(existingPort?: any, useUsbFilters: boolean = true): Promise<boolean> {
    if (!this.isSupported()) {
      const err = 'Web Serial API is not supported in this browser. Use Chrome/Edge or use the Backend Serial Bridge below.';
      this.notifyStatus(false, err);
      throw new Error(err);
    }

    if (this.port || this.isReading) {
      await this.cleanupPort();
    }

    try {
      // @ts-ignore - Web Serial API
      const selectedPort =
        existingPort ||
        (await (navigator as any).serial.requestPort(
          useUsbFilters ? { filters: USB_SERIAL_FILTERS } : undefined
        ));
      this.port = selectedPort;

      if (!selectedPort.readable) {
        await selectedPort.open({ baudRate: this.baudRate });
      }

      try {
        await selectedPort.setSignals({ dataTerminalReady: false, requestToSend: false });
      } catch {
        // Some USB CDC adapters do not implement setSignals
      }

      this.disconnectHandler = async () => {
        this.notifyLog('[WEB SERIAL] Port disconnected.');
        await this.cleanupPort();
        this.notifyStatus(false, 'Serial device disconnected.');
      };
      if (typeof selectedPort.addEventListener === 'function') {
        selectedPort.addEventListener('disconnect', this.disconnectHandler);
      }

      const myToken = ++this.streamToken;
      this.isReading = true;
      this.notifyStatus(true);
      this.notifyLog(`[WEB SERIAL] Connected at ${this.baudRate} baud.`);

      const ports = await this.getAuthorizedPorts();
      this.portsChangedCallbacks.forEach(cb => cb(ports));

      this.startReadingLoop(myToken);
      void this.sendCommand('CMD:INFO');
      return true;
    } catch (err: any) {
      await this.cleanupPort();
      const msg = formatWebSerialError(err);
      this.notifyStatus(false, msg);
      this.notifyLog(`[SERIAL ERROR] ${msg}`);
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    await this.cleanupPort();
    this.notifyStatus(false);
    this.notifyLog('[WEB SERIAL] Port closed.');
  }

  private async startReadingLoop(token: number): Promise<void> {
    while (this.port && this.port.readable && this.isReading && this.streamToken === token) {
      try {
        this.reader = this.port.readable.getReader();
        while (this.isReading && this.streamToken === token) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value) {
            const chunk = this.textDecoder.decode(value, { stream: true });
            this.incomingBuffer += chunk;
            this.processIncomingBuffer();
          }
        }
      } catch (err: any) {
        if (this.isReading && this.streamToken === token) {
          this.notifyLog(`[SERIAL READ ERROR] ${err.message}`);
        }
        break;
      } finally {
        if (this.reader) {
          try {
            this.reader.releaseLock();
          } catch {
            // Ignore
          }
          this.reader = null;
        }
      }
    }

    if (this.streamToken === token) {
      const wasReading = this.isReading;
      await this.cleanupPort();
      if (wasReading) {
        this.notifyStatus(false);
      }
    }
  }

  private processIncomingBuffer(): void {
    const lines = this.incomingBuffer.split(/\r?\n/);
    this.incomingBuffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      this.notifyLog(line);

      const parsed = parseSerialLineDetailed(line);
      if (parsed.kind === 'valid' && parsed.packet) {
        this.packetCallbacks.forEach(cb => cb(parsed.packet!));
      } else if (parsed.kind === 'invalid') {
        this.packetErrorCallbacks.forEach(cb => cb(parsed.reason || 'Invalid serial packet', line));
      }
    }
  }
}

export const serialManager = new WebSerialManager();
