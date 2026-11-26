// ==========================================
// HPI - Native Windows/Cross-Platform Serial Bridge & USB Scanner
// Detects USB/COM ports seen by the OS (even when Web Serial API
// is unavailable or unpermitted) and streams serial telemetry over Socket.IO.
// Zero native dependencies — uses .NET System.IO.Ports & WMI on Windows.
// ==========================================

import { execFile, spawn } from 'child_process';
import fs from 'fs';

const USB_UART_KEYWORDS = /cp210|ch340|ch341|ch910|ftdi|ft232|esp32|espressif|arduino|usb serial|usb-serial|uart|cdc|jtag|silicon labs|wch|prolific|pl2303|stm32|rp2040|pico/i;
const BLUETOOTH_KEYWORDS = /bluetooth|bth|standard serial over bluetooth/i;

function encodePowerShell(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function execPowerShellJson(script, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const encoded = encodePowerShell(script);
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          return reject(new Error(stderr?.trim() || err.message));
        }
        const trimmed = (stdout || '').trim();
        if (!trimmed) return resolve(null);
        try {
          resolve(JSON.parse(trimmed));
        } catch (parseErr) {
          reject(new Error(`Failed to parse PowerShell JSON: ${parseErr.message}`));
        }
      }
    );
  });
}

function extractVidPid(deviceId = '') {
  const vidMatch = deviceId.match(/VID_([0-9A-F]{4})/i);
  const pidMatch = deviceId.match(/PID_([0-9A-F]{4})/i);
  return {
    vendorId: vidMatch ? vidMatch[1].toUpperCase() : null,
    productId: pidMatch ? pidMatch[1].toUpperCase() : null,
  };
}

const STRICT_INT_REGEX = /^\d+$/;
const STRICT_FLOAT_REGEX = /^-?\d+(?:\.\d+)?$/;

function isAdcVoltagePairInconsistent(voltageMv, rawAdc) {
  if (!Number.isFinite(voltageMv) || voltageMv < 0 || voltageMv > 3500) return true;
  if (!Number.isInteger(rawAdc) || rawAdc < 0 || rawAdc > 4095) return true;
  if (rawAdc === 0 && voltageMv > 15) return true;
  if (rawAdc >= 4095 && voltageMv < 2400) return true;
  const nominalMv = (rawAdc / 4095) * 3300;
  return Math.abs(voltageMv - nominalMv) > 350;
}

export function parseSerialTelemetryDetailed(rawLine) {
  const line = (rawLine || '').trim();
  if (!line) return { kind: 'log', packet: null };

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

    if (!STRICT_INT_REGEX.test(tsStr) || !STRICT_INT_REGEX.test(adcStr) || !STRICT_FLOAT_REGEX.test(mvStr)) {
      return {
        kind: 'invalid',
        packet: null,
        reason: `Malformed numeric fields in HPI packet: ${line}`,
      };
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
        format: 'hpi',
      },
    };
  }

  // 2. JSON format fallback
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
            format: 'json',
          },
        };
      }
    } catch {
      return { kind: 'invalid', packet: null, reason: `Malformed JSON serial line: ${line}` };
    }
  }

  // 3. Fallback numeric CSV / single value
  const csvNumeric = line.match(/^(-?\d+(?:\.\d+)?)(?:\s*,\s*(-?\d+(?:\.\d+)?))?$/);
  if (csvNumeric) {
    const v1 = parseFloat(csvNumeric[1]);
    const v2 = csvNumeric[2] !== undefined ? parseFloat(csvNumeric[2]) : null;
    if (v2 !== null) {
      const adc = Math.round(v1);
      if (!Number.isFinite(v1) || adc < 0 || adc > 4095 || !Number.isFinite(v2) || v2 < 0 || v2 > 3500) {
        return { kind: 'invalid', packet: null, reason: `Out-of-range numeric CSV: ${line}` };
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
          format: 'csv',
        },
      };
    }

    const isInteger = !csvNumeric[1].includes('.');
    if (isInteger) {
      if (v1 < 0 || v1 > 4095) {
        return { kind: 'invalid', packet: null, reason: `Out-of-range integer ADC: ${v1}` };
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
          format: 'numeric',
        },
      };
    }

    if (v1 < 0 || v1 > 3500) {
      return { kind: 'invalid', packet: null, reason: `Out-of-range float mV: ${v1}` };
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
        format: 'numeric',
      },
    };
  }

  return { kind: 'log', packet: null };
}

export function parseSerialTelemetryLine(rawLine) {
  return parseSerialTelemetryDetailed(rawLine).packet;
}

class SerialBridgeManager {
  constructor() {
    this.child = null;
    this.connected = false;
    this.portName = null;
    this.baudRate = 115200;
    this.lastError = null;
    this.io = null;
    this.watcherTimer = null;
    this.lastScanSignature = '';
    this.lastScanResult = { ports: [], usbIssues: [], platform: process.platform, scannedAt: null };
    this.stdoutBuffer = '';
  }

  getStatus() {
    return {
      connected: this.connected,
      portName: this.portName,
      baudRate: this.baudRate,
      lastError: this.lastError,
      source: this.connected ? 'bridge' : 'none',
    };
  }

  async scanPorts() {
    if (process.platform === 'win32') {
      return this.scanWindowsPorts();
    }
    return this.scanUnixPorts();
  }

  async scanUnixPorts() {
    const ports = [];
    try {
      const entries = fs.readdirSync('/dev');
      for (const name of entries) {
        if (/^(ttyUSB|ttyACM|tty\.usb|cu\.usb)/i.test(name)) {
          ports.push({
            portName: `/dev/${name}`,
            friendlyName: name,
            manufacturer: 'USB Serial Device',
            vendorId: null,
            productId: null,
            deviceId: `/dev/${name}`,
            status: 'OK',
            errorCode: 0,
            isBluetooth: false,
            isUsbSerial: true,
            category: 'usb-serial',
          });
        }
      }
    } catch {
      // Ignore if /dev inaccessible
    }
    const result = {
      ports,
      usbIssues: [],
      platform: process.platform,
      scannedAt: Date.now(),
    };
    this.lastScanResult = result;
    return result;
  }

  async scanWindowsPorts() {
    const psScript = `
$ProgressPreference = 'SilentlyContinue'
$WarningPreference = 'SilentlyContinue'
$portNames = @([System.IO.Ports.SerialPort]::GetPortNames())
$pnp = @()
if (Get-Command Get-PnpDevice -ErrorAction SilentlyContinue) {
  $pnp = @(Get-PnpDevice -PresentOnly | Where-Object {
    $_.FriendlyName -match '\\(COM\\d+\\)' -or
    $_.Class -eq 'Ports' -or
    ($_.InstanceId -match '^USB\\\\' -and (
      $_.Status -ne 'OK' -or
      $_.FriendlyName -match 'UART|Serial|CH340|CH341|CP210|FTDI|FT232|Arduino|ESP32|Espressif|JTAG|CDC|USB2\\.0|Prolific|Silicon Labs'
    ))
  } | ForEach-Object {
    $errCode = 0
    if ($_.Status -ne 'OK') { $errCode = 28 }
    [PSCustomObject]@{
      Name = $_.FriendlyName
      Manufacturer = $_.Manufacturer
      Status = $_.Status
      PNPClass = $_.Class
      DeviceID = $_.InstanceId
      ConfigManagerErrorCode = $errCode
      Problem = [string]$_.Problem
    }
  })
} else {
  $pnp = @(Get-CimInstance Win32_PnPEntity | Where-Object {
    $_.Name -match '\\(COM\\d+\\)' -or
    $_.PNPClass -eq 'Ports' -or
    ($_.DeviceID -match '^USB\\\\' -and (
      $_.ConfigManagerErrorCode -ne 0 -or
      $_.Name -match 'UART|Serial|CH340|CH341|CP210|FTDI|FT232|Arduino|ESP32|Espressif|JTAG|CDC|USB2\\.0|Prolific|Silicon Labs'
    ))
  } | Select-Object Name, Manufacturer, Status, PNPClass, DeviceID, ConfigManagerErrorCode)
}
[PSCustomObject]@{ portNames = $portNames; devices = $pnp } | ConvertTo-Json -Depth 3
`;

    try {
      const raw = await execPowerShellJson(psScript);
      const portNames = Array.isArray(raw?.portNames)
        ? raw.portNames
        : raw?.portNames
        ? [raw.portNames]
        : [];
      const devices = Array.isArray(raw?.devices)
        ? raw.devices
        : raw?.devices
        ? [raw.devices]
        : [];

      const portMap = new Map();
      const usbIssues = [];

      for (const dev of devices) {
        const name = dev?.Name || '';
        const deviceId = dev?.DeviceID || '';
        const manufacturer = dev?.Manufacturer || 'Unknown';
        const errorCode = Number(dev?.ConfigManagerErrorCode || 0);
        const comMatch = name.match(/\((COM\d+)\)/i);
        const { vendorId, productId } = extractVidPid(deviceId);
        const isBluetooth = BLUETOOTH_KEYWORDS.test(name) || /^BTHENUM\\/i.test(deviceId);
        const isUsbSerial =
          !isBluetooth &&
          (/^USB\\/i.test(deviceId) ||
            USB_UART_KEYWORDS.test(name) ||
            USB_UART_KEYWORDS.test(manufacturer));

        if (comMatch) {
          const portName = comMatch[1].toUpperCase();
          portMap.set(portName, {
            portName,
            friendlyName: name,
            manufacturer,
            vendorId,
            productId,
            deviceId,
            status: dev?.Status || 'OK',
            errorCode,
            isBluetooth,
            isUsbSerial,
            category: isBluetooth ? 'bluetooth' : isUsbSerial ? 'usb-serial' : 'serial',
          });
        } else if (errorCode !== 0 || USB_UART_KEYWORDS.test(name)) {
          let driverName = null;
          let driverUrl = null;
          if (vendorId === '10C4' || /cp210/i.test(name)) {
            driverName = 'Silicon Labs CP210x Universal Windows Driver';
            driverUrl = 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers';
          } else if (vendorId === '1A86' || /ch340|ch341/i.test(name)) {
            driverName = 'WCH CH340 / CH341 USB-Serial Driver';
            driverUrl = 'https://www.wch-ic.com/downloads/CH341SER_EXE.html';
          } else if (vendorId === '0403' || /ftdi|ft232/i.test(name)) {
            driverName = 'FTDI VCP Driver';
            driverUrl = 'https://ftdichip.com/drivers/vcp-drivers/';
          }

          usbIssues.push({
            name: name || 'Unknown USB Serial Device',
            manufacturer,
            vendorId,
            productId,
            deviceId,
            status: dev?.Status || 'Error',
            errorCode,
            driverName,
            driverUrl,
            hint:
              errorCode !== 0
                ? `Windows detected "${name}" on USB, but its COM port driver is not installed (${dev?.Problem || 'Code ' + errorCode}). Install ${driverName || 'the USB-to-UART driver'} so Windows assigns a COM port.`
                : 'USB device detected without an assigned COM port. It may be in DFU/Bootloader mode or missing a CDC/UART driver.',
          });
        }
      }

      // Ensure any port returned by SerialPort.GetPortNames() is included even if WMI skipped it
      for (const pn of portNames) {
        const clean = String(pn).trim().toUpperCase();
        if (clean && !portMap.has(clean)) {
          portMap.set(clean, {
            portName: clean,
            friendlyName: `Serial Port (${clean})`,
            manufacturer: 'Unknown',
            vendorId: null,
            productId: null,
            deviceId: '',
            status: 'OK',
            errorCode: 0,
            isBluetooth: false,
            isUsbSerial: true,
            category: 'serial',
          });
        }
      }

      // Filter out virtual Bluetooth COM ports so old paired BT devices don't clutter USB hardware detection
      const ports = Array.from(portMap.values())
        .filter((p) => !p.isBluetooth)
        .sort((a, b) => {
          const rank = (p) => (p.isUsbSerial ? 0 : 1);
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          return a.portName.localeCompare(b.portName, undefined, { numeric: true });
        });

      const result = {
        ports,
        usbIssues,
        platform: process.platform,
        scannedAt: Date.now(),
      };
      this.lastScanResult = result;
      return result;
    } catch (err) {
      return {
        ...this.lastScanResult,
        error: err.message,
        scannedAt: Date.now(),
      };
    }
  }

  startWatcher(io) {
    this.io = io;
    if (this.watcherTimer) return;

    const poll = async () => {
      const result = await this.scanPorts();
      const sig = JSON.stringify({
        ports: result.ports.map((p) => `${p.portName}:${p.status}:${p.errorCode}`),
        issues: result.usbIssues.map((i) => `${i.deviceId}:${i.errorCode}`),
      });
      if (sig !== this.lastScanSignature) {
        this.lastScanSignature = sig;
        if (this.io) {
          this.io.emit('hardware_ports', result);
        }
      }
    };

    poll();
    this.watcherTimer = setInterval(poll, 2500);
  }

  stopWatcher() {
    if (this.watcherTimer) {
      clearInterval(this.watcherTimer);
      this.watcherTimer = null;
    }
  }

  emitStatus(io) {
    const targetIo = io || this.io;
    if (targetIo) {
      targetIo.emit('serial_status', this.getStatus());
    }
  }

  async connect(portName, baudRate = 115200, io = null) {
    if (io) this.io = io;

    if (process.platform !== 'win32') {
      throw new Error('Backend COM bridge currently supports Windows hosts; use Web Serial in browser on Linux/macOS.');
    }

    const cleanPort = String(portName || '').trim().toUpperCase();
    if (!/^COM\d{1,3}$/.test(cleanPort)) {
      throw new Error(`Invalid COM port name: "${portName}"`);
    }

    const cleanBaud = parseInt(baudRate, 10) || 115200;

    if (this.child) {
      await this.disconnect();
    }

    this.lastError = null;
    this.stdoutBuffer = '';

    const psReaderScript = `
$ErrorActionPreference = 'Stop'
$port = New-Object System.IO.Ports.SerialPort '${cleanPort}', ${cleanBaud}, ([System.IO.Ports.Parity]::None), 8, ([System.IO.Ports.StopBits]::One)
$port.ReadTimeout = 500
$port.NewLine = "\`n"
try {
  $port.DtrEnable = $false
  $port.RtsEnable = $false
} catch {}
try {
  $port.Open()
  try { $port.WriteLine('CMD:INFO') } catch {}
  [Console]::Out.WriteLine('__BRIDGE_OPEN__')
  [Console]::Out.Flush()
  while ($port.IsOpen) {
    try {
      $line = $port.ReadLine()
      if ($null -ne $line) {
        [Console]::Out.WriteLine($line)
        [Console]::Out.Flush()
      }
    } catch [System.TimeoutException] {
      continue
    }
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
} finally {
  if ($port -and $port.IsOpen) {
    try { $port.Close() } catch {}
  }
  if ($port) {
    try { $port.Dispose() } catch {}
  }
}
`;

    return new Promise((resolve, reject) => {
      let settled = false;
      const encoded = encodePowerShell(psReaderScript);
      const proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
        { windowsHide: true }
      );

      this.child = proc;
      this.portName = cleanPort;
      this.baudRate = cleanBaud;

      const failOpen = (rawMsg) => {
        let friendly = (rawMsg || 'Failed to open serial port').trim();
        if (/access.*denied|in use|being used by another process/i.test(friendly)) {
          friendly = `Port ${cleanPort} is busy (already open in Arduino IDE Serial Monitor, PlatformIO, or another browser tab). Close that app and retry.`;
        } else if (/does not exist|cannot find/i.test(friendly)) {
          friendly = `Port ${cleanPort} was not found. Check the USB cable and rescan ports.`;
        }
        this.connected = false;
        this.portName = null;
        this.lastError = friendly;
        this.child = null;
        this.emitStatus();
        if (!settled) {
          settled = true;
          reject(new Error(friendly));
        }
      };

      const startupTimeout = setTimeout(() => {
        if (!settled) {
          try { proc.kill(); } catch {}
          failOpen(`Timed out opening ${cleanPort}`);
        }
      }, 6000);

      proc.stdout.on('data', (chunk) => {
        this.stdoutBuffer += chunk.toString('utf8');
        const lines = this.stdoutBuffer.split(/\r?\n/);
        this.stdoutBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          if (line === '__BRIDGE_OPEN__') {
            clearTimeout(startupTimeout);
            this.connected = true;
            this.lastError = null;
            this.emitStatus();
            if (this.io) {
              this.io.emit('serial_line', {
                line: `[BRIDGE] Connected to ${cleanPort} at ${cleanBaud} baud.`,
                timestamp: Date.now(),
              });
            }
            if (!settled) {
              settled = true;
              resolve(this.getStatus());
            }
            continue;
          }

          if (this.child !== proc) return;
          if (this.io) {
            this.io.emit('serial_line', { line, timestamp: Date.now() });
            const parsed = parseSerialTelemetryDetailed(line);
            if (parsed.kind === 'valid' && parsed.packet) {
              this.io.emit('serial_packet', parsed.packet);
            } else if (parsed.kind === 'invalid') {
              this.io.emit('serial_packet_error', {
                reason: parsed.reason || 'Invalid serial packet',
                line,
              });
            }
          }
        }
      });

      let errText = '';
      proc.stderr.on('data', (chunk) => {
        errText += chunk.toString('utf8');
      });

      proc.on('exit', (code) => {
        clearTimeout(startupTimeout);
        const wasConnected = this.connected;
        if (this.child === proc) {
          this.child = null;
          this.connected = false;
          this.portName = null;
        }
        if (!settled) {
          failOpen(errText || `Serial bridge exited with code ${code}`);
        } else if (wasConnected) {
          this.lastError = errText.trim() || null;
          this.emitStatus();
          if (this.io) {
            this.io.emit('serial_line', {
              line: `[BRIDGE] ${cleanPort} disconnected.`,
              timestamp: Date.now(),
            });
          }
        }
      });

      proc.on('error', (err) => {
        clearTimeout(startupTimeout);
        failOpen(err.message);
      });
    });
  }

  async disconnect() {
    const proc = this.child;
    const prevPort = this.portName;
    this.child = null;
    this.connected = false;
    this.portName = null;
    this.lastError = null;

    if (proc) {
      try {
        proc.kill();
      } catch {
        // Ignore kill error
      }
    }

    this.emitStatus();
    if (this.io && prevPort) {
      this.io.emit('serial_line', {
        line: `[BRIDGE] Disconnected from ${prevPort}.`,
        timestamp: Date.now(),
      });
    }
    return this.getStatus();
  }
}

export const serialBridge = new SerialBridgeManager();
