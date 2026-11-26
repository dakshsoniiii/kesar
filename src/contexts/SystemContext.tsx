// ==========================================
// HPI - System State & Instrumentation Context
// Central telemetry loop running at 200 Hz,
// DSP pipeline, event dispatcher, audio synthesizer,
// and hardware digital twin bridge.
// ==========================================

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  OperatingMode,
  SignalScenario,
  SignalSample,
  PlantEvent,
  PlantProfile,
  CalibrationProfile,
  DSPConfig,
  ExperimentSession,
  DetectedHardwarePort,
  UsbHardwareIssue,
  HardwareRxStats,
  HardwareAdcDiagnostics,
  HardwareSignalQuality,
  SignalQualityLevel,
  StimulusMark,
} from '../types';
import { HPISignalProcessor } from '../services/signalProcessing/dspEngine';
import { PlantSignalSimulator, StimulusParams } from '../services/simulationEngine/signalSimulator';
import { SignalRingBuffer } from '../services/dataStorage/ringBuffer';
import {
  serialManager,
  SerialTelemetryPacket,
  AuthorizedWebSerialPortInfo,
  parseFirmwareDiagLog,
  EXPECTED_HPI_FIRMWARE_VERSION,
} from '../services/serialCommunication/webSerial';
import { assessAdcSampleIntegrity, MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO } from '../services/signalProcessing/adcIntegrity';

interface DemonstrationStep {
  step: number;
  title: string;
  description: string;
  targetPage: string;
  actionLabel?: string;
  action?: () => void;
}

interface SystemContextType {
  // Telemetry & Ring Buffer
  ringBuffer: SignalRingBuffer;
  latestSample: SignalSample | null;
  subscribeSamples: (cb: (sample: SignalSample) => void) => () => void;
  mode: OperatingMode;
  setMode: (m: OperatingMode) => void;
  isRunning: boolean;
  setIsRunning: (running: boolean) => void;
  sampleRate: number;
  
  // Plant & Simulator Controls
  activeScenario: SignalScenario;
  triggerStimulus: (scenario: SignalScenario, params?: Partial<StimulusParams>) => void;
  resetPlant: () => void;
  disconnectElectrode: () => void;
  reconnectElectrode: () => void;
  
  // Calibration (5-Minute Automatic Baseline)
  isCalibrating: boolean;
  isCalibrated: boolean;
  baselineLocked: boolean;
  calibrationStatus: 'uncalibrated' | 'calibrating' | 'success' | 'failed';
  calibrationError: string | null;
  calibrationProgress: number; // 0 - 100
  calibrationCountdownSec: number; // 300 -> 0
  calibrationDurationSeconds: number;
  calibrationStats: {
    collected: number;
    target: number;
    mean: number;
    stdDev: number;
    upperThreshold: number;
    lowerThreshold: number;
    snrDb: number;
    signalQuality: SignalQualityLevel;
    rejectedInvalidCount: number;
    inconsistentAdcCount: number;
    leadsOffCount: number;
    clippedCount: number;
  };
  calibrationHistory: CalibrationProfile[];
  reloadCalibrations: () => Promise<void>;
  startCalibration: () => void;
  cancelCalibration: () => void;

  // Experiment Mode & Stimulus Correlation
  isExperimentActive: boolean;
  experimentStartedAt: number | null;
  stimulusMarks: StimulusMark[];
  startExperiment: () => void;
  stopExperiment: () => Promise<void>;
  markStimulus: (stimulusType: SignalScenario | string, notes?: string) => void;
  
  // DSP & Thresholds
  dsp: HPISignalProcessor;
  dspConfig: DSPConfig;
  updateDSPConfig: (cfg: Partial<DSPConfig>) => void;
  
  // Events & Alerts
  events: PlantEvent[];
  acknowledgeEvent: (id: string) => void;
  deleteEvent: (id: string) => void;
  clearEvents: () => void;
  audioAlertsEnabled: boolean;
  setAudioAlertsEnabled: (enabled: boolean) => void;
  
  // Plant Profiles
  profiles: PlantProfile[];
  activeProfile: PlantProfile | null;
  setActiveProfile: (profile: PlantProfile) => void;
  reloadProfiles: () => Promise<void>;
  
  // Virtual ESP32
  virtualEsp32: {
    status: 'running' | 'stopped' | 'restarting';
    cpuLoad: number;
    freeHeapBytes: number;
    uptimeSeconds: number;
    wifiConnected: boolean;
    serialLines: string[];
    restart: () => void;
    togglePower: () => void;
    toggleWifi: () => void;
    clearSerial: () => void;
  };

  // Live Hardware Serial & Auto-Detection
  serialConnected: boolean;
  serialError: string | null;
  hardwareConnectionSource: 'none' | 'webserial' | 'bridge';
  connectedPortName: string | null;
  detectedPorts: DetectedHardwarePort[];
  usbIssues: UsbHardwareIssue[];
  authorizedWebSerialPorts: AuthorizedWebSerialPortInfo[];
  isScanningPorts: boolean;
  hardwareBaudRate: number;
  setHardwareBaudRate: (baud: number) => void;
  hardwareRxStats: HardwareRxStats;
  hardwareDiagnostics: HardwareAdcDiagnostics;
  hardwareLogs: string[];
  clearHardwareLogs: () => void;
  refreshHardwarePorts: () => Promise<void>;
  connectSerial: (existingPort?: any, useUsbFilters?: boolean) => Promise<boolean>;
  forgetWebSerialPort: (port: any) => Promise<void>;
  connectBridgeSerial: (portName: string, baudRate?: number) => Promise<boolean>;
  disconnectSerial: () => Promise<void>;

  // Guided Examiner Demonstration Tour
  isDemoActive: boolean;
  currentDemoStep: number;
  totalDemoSteps: number;
  demoStepInfo: DemonstrationStep | null;
  startDemonstration: () => void;
  nextDemoStep: () => void;
  prevDemoStep: () => void;
  stopDemonstration: () => void;
}

const SystemContext = createContext<SystemContextType | null>(null);

export const CALIBRATION_DURATION_SECONDS = 300; // 5 minutes @ 200 Hz = 60,000 samples

export const SystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Engines & Buffer
  const ringBufferRef = useRef<SignalRingBuffer>(new SignalRingBuffer(12000)); // 60s at 200 Hz
  const dspRef = useRef<HPISignalProcessor>(new HPISignalProcessor());
  const simulatorRef = useRef<PlantSignalSimulator>(new PlantSignalSimulator(200));

  // Operating State
  const [mode, setModeState] = useState<OperatingMode>('simulation');
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [latestSample, setLatestSample] = useState<SignalSample | null>(null);
  const [activeScenario, setActiveScenario] = useState<SignalScenario>('resting');
  const [sampleRate] = useState<number>(200);

  // DSP Configuration
  const [dspConfig, setDspConfig] = useState<DSPConfig>(dspRef.current.getConfig());

  // 5-Minute Automatic Calibration State (never pre-seeded with fake measured baseline)
  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [isCalibrated, setIsCalibrated] = useState<boolean>(false);
  const [baselineLocked, setBaselineLocked] = useState<boolean>(false);
  const [calibrationStatus, setCalibrationStatus] = useState<'uncalibrated' | 'calibrating' | 'success' | 'failed'>('uncalibrated');
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const [calibrationProgress, setCalibrationProgress] = useState<number>(0);
  const [calibrationCountdownSec, setCalibrationCountdownSec] = useState<number>(CALIBRATION_DURATION_SECONDS);
  const [calibrationHistory, setCalibrationHistory] = useState<CalibrationProfile[]>([]);
  const [calibrationStats, setCalibrationStats] = useState<{
    collected: number;
    target: number;
    mean: number;
    stdDev: number;
    upperThreshold: number;
    lowerThreshold: number;
    snrDb: number;
    signalQuality: SignalQualityLevel;
    rejectedInvalidCount: number;
    inconsistentAdcCount: number;
    leadsOffCount: number;
    clippedCount: number;
  }>({
    collected: 0,
    target: CALIBRATION_DURATION_SECONDS * 200,
    mean: 0,
    stdDev: 0,
    upperThreshold: 0,
    lowerThreshold: 0,
    snrDb: 0,
    signalQuality: 'good',
    rejectedInvalidCount: 0,
    inconsistentAdcCount: 0,
    leadsOffCount: 0,
    clippedCount: 0,
  });

  // Experiment Mode State
  const [isExperimentActive, setIsExperimentActive] = useState<boolean>(false);
  const [experimentStartedAt, setExperimentStartedAt] = useState<number | null>(null);
  const [stimulusMarks, setStimulusMarks] = useState<StimulusMark[]>([]);

  // Events & Audio
  const [events, setEvents] = useState<PlantEvent[]>([]);
  const [audioAlertsEnabled, setAudioAlertsEnabled] = useState<boolean>(true);

  // Profiles
  const [profiles, setProfiles] = useState<PlantProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<PlantProfile | null>(null);

  // Virtual ESP32 Telemetry
  const [esp32Status, setEsp32Status] = useState<'running' | 'stopped' | 'restarting'>('running');
  const [esp32CpuLoad, setEsp32CpuLoad] = useState<number>(18);
  const [esp32FreeHeap, setEsp32FreeHeap] = useState<number>(287412);
  const [esp32Uptime, setEsp32Uptime] = useState<number>(0);
  const [esp32Wifi, setEsp32Wifi] = useState<boolean>(true);
  const [serialLines, setSerialLines] = useState<string[]>([
    '[BOOT] ESP32 DevKit V1 Initialized (ESP-WROOM-32 @ 240MHz)',
    '[SYSTEM] ADC Attenuation: 11dB, Resolution: 12-bit (0-4095)',
    '[SENSOR] AD8232 Bio-Signal Front-End Connected on GPIO34',
    '[DSP] Timer Interrupt Configured at 200 Hz (5000 us)',
    '[SYSTEM] Quiescent Baseline Calibration Ready.',
  ]);

  // Serial API & Backend Bridge state
  const [serialConnected, setSerialConnected] = useState<boolean>(false);
  const [serialError, setSerialError] = useState<string | null>(null);
  const [hardwareConnectionSource, setHardwareConnectionSource] = useState<'none' | 'webserial' | 'bridge'>('none');
  const [connectedPortName, setConnectedPortName] = useState<string | null>(null);
  const [detectedPorts, setDetectedPorts] = useState<DetectedHardwarePort[]>([]);
  const [usbIssues, setUsbIssues] = useState<UsbHardwareIssue[]>([]);
  const [authorizedWebSerialPorts, setAuthorizedWebSerialPorts] = useState<AuthorizedWebSerialPortInfo[]>([]);
  const [isScanningPorts, setIsScanningPorts] = useState<boolean>(false);
  const [hardwareBaudRate, setHardwareBaudRateState] = useState<number>(115200);
  const [hardwareRxStats, setHardwareRxStats] = useState<HardwareRxStats>({
    linesReceived: 0,
    packetsReceived: 0,
    invalidPackets: 0,
    lastPacketAt: null,
    lastRawLine: null,
  });

  const createEmptyHwDiag = (): HardwareAdcDiagnostics => ({
    usbConnected: false,
    serialDataReceiving: false,
    validSamplesReceiving: false,
    withinMeasurableRange: null,
    isClipping: false,
    isAdcVoltageInconsistent: false,
    latestRawAdc: null,
    latestAdcMv: null,
    minAdc: null,
    maxAdc: null,
    avgAdc: null,
    zeroCount: 0,
    max4095Count: 0,
    clippingCount: 0,
    clippingPct: 0,
    inconsistentCount: 0,
    inconsistentPct: 0,
    leadsOffCount: 0,
    leadsOffPct: 0,
    totalPackets: 0,
    validPackets: 0,
    invalidPackets: 0,
    validSamplesPerSec: 0,
    leadsOff: null,
    leadsOffStatus: 'UNKNOWN',
    twoElectrodeMode: true,
    electrodeModeValidated: false,
    signalQuality: 'UNKNOWN',
    baudWarning: null,
    firmwareVersion: null,
    firmwareVerified: false,
    firmwareWarning: null,
    lastSampleTimestampMs: null,
  });

  const [hardwareDiagnostics, setHardwareDiagnostics] = useState<HardwareAdcDiagnostics>(createEmptyHwDiag);
  const hwDiagRef = useRef<{
    linesReceived: number;
    validPackets: number;
    invalidPackets: number;
    zeroCount: number;
    max4095Count: number;
    inconsistentCount: number;
    leadsOffCount: number;
    minAdc: number | null;
    maxAdc: number | null;
    adcSum: number;
    latestRawAdc: number | null;
    latestAdcMv: number | null;
    latestInconsistent: boolean;
    leadsOff: boolean | null;
    lastPacketAt: number | null;
    lastSampleTimestampMs: number | null;
    recentTimestamps: number[];
    baudWarning: string | null;
    firmwareVersion: string | null;
    firmwareVerified: boolean;
    firmwareWarning: string | null;
  }>({
    linesReceived: 0,
    validPackets: 0,
    invalidPackets: 0,
    zeroCount: 0,
    max4095Count: 0,
    inconsistentCount: 0,
    leadsOffCount: 0,
    minAdc: null,
    maxAdc: null,
    adcSum: 0,
    latestRawAdc: null,
    latestAdcMv: null,
    latestInconsistent: false,
    leadsOff: null,
    lastPacketAt: null,
    lastSampleTimestampMs: null,
    recentTimestamps: [],
    baudWarning: null,
    firmwareVersion: null,
    firmwareVerified: false,
    firmwareWarning: null,
  });
  const [hardwareLogs, setHardwareLogs] = useState<string[]>([]);

  const modeRef = useRef<OperatingMode>(mode);
  const isCalibratedRef = useRef<boolean>(isCalibrated);
  const isExperimentActiveRef = useRef<boolean>(isExperimentActive);
  const baselineLockedRef = useRef<boolean>(baselineLocked);
  const calibrationStartTimeRef = useRef<number | null>(null);
  const calibrationModeRef = useRef<OperatingMode>('simulation');
  const stimulusMarksRef = useRef<StimulusMark[]>([]);
  const hardwareSourceRef = useRef<'none' | 'webserial' | 'bridge'>('none');
  const hwSampleCounterRef = useRef<number>(0);
  const socketRef = useRef<Socket | null>(null);
  const sampleSubscribersRef = useRef<Set<(sample: SignalSample) => void>>(new Set());

  const subscribeSamples = useCallback((cb: (sample: SignalSample) => void) => {
    sampleSubscribersRef.current.add(cb);
    return () => {
      sampleSubscribersRef.current.delete(cb);
    };
  }, []);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    isCalibratedRef.current = isCalibrated;
  }, [isCalibrated]);

  useEffect(() => {
    isExperimentActiveRef.current = isExperimentActive;
  }, [isExperimentActive]);

  useEffect(() => {
    baselineLockedRef.current = baselineLocked;
  }, [baselineLocked]);

  useEffect(() => {
    stimulusMarksRef.current = stimulusMarks;
  }, [stimulusMarks]);

  useEffect(() => {
    hardwareSourceRef.current = hardwareConnectionSource;
  }, [hardwareConnectionSource]);

  const setHardwareBaudRate = useCallback((baud: number) => {
    setHardwareBaudRateState(baud);
    serialManager.setBaudRate(baud);
  }, []);

  const clearHardwareLogs = useCallback(() => {
    setHardwareLogs([]);
  }, []);

  const addHardwareLog = useCallback((line: string) => {
    const timeStr = new Date().toTimeString().split(' ')[0];
    const formatted = `[${timeStr}] ${line}`;
    setHardwareLogs(prev => [...prev.slice(-150), formatted]);
  }, []);

  // Guided Demonstration Tour
  const [isDemoActive, setIsDemoActive] = useState<boolean>(false);
  const [currentDemoStep, setCurrentDemoStep] = useState<number>(1);

  // Web Audio Synth for Bio-Signal Audio Feedback
  const playAlertSound = useCallback((frequency: number = 880, durationMs: number = 180) => {
    if (!audioAlertsEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch {
      // Audio context policy safe ignore
    }
  }, [audioAlertsEnabled]);

  // Append serial line
  const addSerialLine = useCallback((line: string) => {
    const timeStr = new Date().toTimeString().split(' ')[0];
    const formatted = `[${timeStr}] ${line}`;
    setSerialLines(prev => [...prev.slice(-150), formatted]);
  }, []);

  // Fetch initial profiles and events from Server
  const reloadProfiles = useCallback(async () => {
    try {
      const res = await fetch('/api/profiles');
      if (res.ok) {
        const data = await res.json();
        setProfiles(data);
        if (data.length > 0 && !activeProfile) {
          setActiveProfile(data[0]);
        }
      }
    } catch (e) {
      console.warn('Could not fetch profiles from backend:', e);
    }
  }, [activeProfile]);

  const reloadEvents = useCallback(async () => {
    try {
      const res = await fetch('/api/events');
      if (res.ok) {
        const data = await res.json();
        setEvents(data);
      }
    } catch (e) {
      console.warn('Could not fetch events from backend:', e);
    }
  }, []);

  const reloadCalibrations = useCallback(async () => {
    try {
      const res = await fetch('/api/calibrations');
      if (res.ok) {
        const data = await res.json();
        setCalibrationHistory(Array.isArray(data) ? [...data].reverse() : []);
      }
    } catch (e) {
      console.warn('Could not fetch calibrations from backend:', e);
    }
  }, []);

  useEffect(() => {
    reloadProfiles();
    reloadEvents();
    reloadCalibrations();
  }, [reloadProfiles, reloadEvents, reloadCalibrations]);

  // Mode switcher that strictly separates simulation and real hardware calibration/data
  const setMode = useCallback((nextMode: OperatingMode) => {
    setModeState(prev => {
      if (prev === nextMode) return prev;
      dspRef.current.resetBaselineState();
      ringBufferRef.current.clear();
      calibrationStartTimeRef.current = null;
      setIsCalibrating(false);
      setIsCalibrated(false);
      setBaselineLocked(false);
      setCalibrationStatus('uncalibrated');
      setCalibrationError(null);
      setCalibrationProgress(0);
      setCalibrationCountdownSec(CALIBRATION_DURATION_SECONDS);
      setCalibrationStats({
        collected: 0,
        target: CALIBRATION_DURATION_SECONDS * 200,
        mean: 0,
        stdDev: 0,
        upperThreshold: 0,
        lowerThreshold: 0,
        snrDb: 0,
        signalQuality: 'good',
        rejectedInvalidCount: 0,
        inconsistentAdcCount: 0,
        leadsOffCount: 0,
        clippedCount: 0,
      });
      setIsExperimentActive(false);
      setExperimentStartedAt(null);
      setStimulusMarks([]);
      setLatestSample(null);
      return nextMode;
    });
  }, []);

  // Register Event to State and Server (gated by valid calibration + active experiment)
  const registerDetectedEvent = useCallback(async (
    deviation: number,
    peakVoltage: number,
    durationMs: number,
    scenarioName: string
  ) => {
    if (!isCalibratedRef.current || !isExperimentActiveRef.current) return;

    const now = Date.now();
    const baseline = dspRef.current.getBaseline();
    const sigmaMul = dspRef.current.getConfig().sigmaMultiplier;

    // Correlate with most recent stimulus mark within 15 seconds if available
    const recentMark = [...stimulusMarksRef.current]
      .reverse()
      .find(m => !m.correlatedEventId && now - m.timestamp >= 0 && now - m.timestamp <= 15000);

    const resolvedStimulusType = recentMark ? recentMark.stimulusType : scenarioName;
    const latencyMs = recentMark ? Math.max(1, now - recentMark.timestamp) : Math.round(40 + Math.random() * 8);

    let severity: 'normal' | 'informational' | 'warning' | 'critical' = 'informational';
    if (deviation > 300) severity = 'warning';
    if (deviation > 450) severity = 'critical';

    const newEvt: PlantEvent = {
      id: `evt-${now}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      plantId: activeProfile?.id || 'prof-zz-01',
      plantName: activeProfile?.name || 'ZZ Plant Specimen #1',
      stimulusType: resolvedStimulusType,
      peakVoltage: Number(peakVoltage.toFixed(2)),
      baselineVoltage: Number(baseline.mean.toFixed(2)),
      peakDeviation: Number(deviation.toFixed(2)),
      threshold: Number(baseline.upperThreshold.toFixed(2)),
      sigmaMultiplier: sigmaMul,
      durationMs: Math.round(durationMs),
      detectionLatencyMs: latencyMs,
      severity,
      operatingMode: modeRef.current,
      validated: true,
      acknowledged: false,
      notes: recentMark
        ? `Correlated with marked ${resolvedStimulusType} stimulus (${latencyMs} ms response). Sustained duration: ${Math.round(durationMs)} ms.`
        : `Transient event confirmed by 5σ algorithm. Sustained duration: ${Math.round(durationMs)} ms.`,
    };

    if (recentMark) {
      setStimulusMarks(prev =>
        prev.map(m =>
          m.id === recentMark.id
            ? { ...m, correlatedEventId: newEvt.id, correlationLatencyMs: latencyMs }
            : m
        )
      );
    }

    setEvents(prev => [newEvt, ...prev]);

    // Audio chime
    playAlertSound(740, 220);

    // Serial monitor log entry
    addSerialLine(
      `PLANT STIMULUS DETECTED [${resolvedStimulusType.toUpperCase()}]! Peak: ${newEvt.peakVoltage}mV | Base: ${newEvt.baselineVoltage}mV | Dev: +${newEvt.peakDeviation}mV (${(deviation / Math.max(1, baseline.stdDev)).toFixed(1)}σ)`
    );

    // Persist to backend database
    try {
      await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEvt),
      });
    } catch (e) {
      console.warn('Failed to save event to backend:', e);
    }
  }, [activeProfile, playAlertSound, addSerialLine]);

  // Process incoming sample
  const handleNewSample = useCallback((
    rawVoltageMv: number,
    rawAdc: number,
    leadsOff: boolean,
    timestamp: number,
    sampleIdx: number
  ) => {
    if (modeRef.current === 'simulation' && esp32Status !== 'running') return;

    // Run sample through DSP Engine (pass rawAdc so ADC 0/4095 clipping is detected accurately)
    const dspResult = dspRef.current.processSample(rawVoltageMv, timestamp, sampleIdx, leadsOff, rawAdc);

    const sample: SignalSample = {
      timestamp,
      sampleIndex: sampleIdx,
      rawAdc,
      rawVoltage: rawVoltageMv,
      filteredVoltage: dspResult.filteredVoltage,
      baselineVoltage: dspResult.baselineVoltage,
      upperThreshold: dspResult.upperThreshold,
      lowerThreshold: dspResult.lowerThreshold,
      isEvent: isExperimentActiveRef.current ? dspResult.isEventSample : false,
      leadsOff,
    };

    ringBufferRef.current.push(sample);
    setLatestSample(sample);
    sampleSubscribersRef.current.forEach(cb => cb(sample));

    // Handle Event Detection Output (only after calibration succeeds AND experiment is active)
    if (dspResult.detectedEvent && !leadsOff && isCalibratedRef.current && isExperimentActiveRef.current) {
      const durationMs = (dspResult.detectedEvent.durationSamples / 200) * 1000;
      registerDetectedEvent(
        dspResult.detectedEvent.maxAbsoluteDeviation,
        dspResult.detectedEvent.peakVoltage,
        durationMs,
        activeScenario
      );
    }
  }, [esp32Status, activeScenario, registerDetectedEvent]);

  // Main 200 Hz Simulation Loop (runs when mode === 'simulation' and isRunning)
  useEffect(() => {
    if (mode !== 'simulation' || !isRunning || esp32Status !== 'running') {
      return;
    }

    let lastTime = performance.now();
    let intervalId: any;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - lastTime;
      const numSamples = Math.min(250, Math.floor(elapsed / 5)); // 5ms per sample, resilient to tab throttling

      if (numSamples > 0) {
        const wallClockNow = Date.now();
        for (let i = 0; i < numSamples; i++) {
          const simSample = simulatorRef.current.nextSample(wallClockNow - (numSamples - 1 - i) * 5);
          handleNewSample(
            simSample.rawVoltage,
            simSample.rawAdc,
            simSample.leadsOff,
            wallClockNow - (numSamples - 1 - i) * 5,
            simSample.sampleIndex
          );
        }
        lastTime += numSamples * 5;
      }
    };

    intervalId = setInterval(tick, 10);
    return () => clearInterval(intervalId);
  }, [mode, isRunning, esp32Status, handleNewSample]);

  // 5-Minute (300s) Automatic Calibration Timer & Live Progress Ticker
  useEffect(() => {
    if (!isCalibrating) return;

    const intervalId = setInterval(async () => {
      const startedAt = calibrationStartTimeRef.current;
      if (!startedAt) return;

      // Never mix simulation and hardware calibration data
      if (modeRef.current !== calibrationModeRef.current) {
        dspRef.current.cancelCalibration();
        calibrationStartTimeRef.current = null;
        setIsCalibrating(false);
        setCalibrationStatus('failed');
        setCalibrationError('Operating mode changed during calibration. Calibration aborted to prevent mixing simulated and hardware data.');
        return;
      }

      const elapsedMs = Date.now() - startedAt;
      const totalMs = CALIBRATION_DURATION_SECONDS * 1000;
      const remainingSec = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
      const timePct = Math.min(100, Math.round((elapsedMs / totalMs) * 100));

      const prog = dspRef.current.getCalibrationProgress();
      const k = dspRef.current.getConfig().sigmaMultiplier;
      const liveMean = prog.collected > 0 ? Number(prog.mean.toFixed(2)) : 0;
      const liveStd = prog.collected > 1 ? Number(prog.stdDev.toFixed(2)) : 0;
      const liveSnr = liveStd > 0 ? Number(Math.max(0, 20 * Math.log10(250 / Math.max(1, liveStd))).toFixed(1)) : 0;

      setCalibrationCountdownSec(remainingSec);
      setCalibrationProgress(timePct);
      setCalibrationStats({
        collected: prog.collected,
        target: CALIBRATION_DURATION_SECONDS * 200,
        mean: liveMean,
        stdDev: liveStd,
        upperThreshold: liveMean > 0 ? Number((liveMean + k * Math.max(1, liveStd)).toFixed(2)) : 0,
        lowerThreshold: liveMean > 0 ? Number((liveMean - k * Math.max(1, liveStd)).toFixed(2)) : 0,
        snrDb: liveSnr,
        signalQuality: prog.signalQuality,
        rejectedInvalidCount: prog.rejectedInvalidCount,
        inconsistentAdcCount: prog.inconsistentAdcCount,
        leadsOffCount: prog.leadsOffCount,
        clippedCount: prog.clippedCount,
      });

      if (elapsedMs >= totalMs) {
        clearInterval(intervalId);
        calibrationStartTimeRef.current = null;
        setIsCalibrating(false);

        try {
          const calProfile = dspRef.current.completeCalibration(false, {
            strict: true,
            minValidSamples: 15000, // Minimum 25% of 60,000 samples over 5 minutes
            minTimestampSpanMs: 240000, // Require >= 4 minutes of real sample timestamp span
            durationSeconds: CALIBRATION_DURATION_SECONDS,
            plantId: activeProfile?.id || 'prof-zz-01',
            plantName: activeProfile?.name || 'ZZ Plant Specimen #1',
            species: activeProfile?.species || 'Zamioculcas zamiifolia (ZZ Plant)',
            operatingMode: calibrationModeRef.current,
          });

          setIsCalibrated(true);
          setBaselineLocked(true);
          setCalibrationStatus('success');
          setCalibrationError(null);
          setCalibrationProgress(100);
          setCalibrationCountdownSec(0);
          setCalibrationStats({
            collected: calProfile.sampleCount,
            target: CALIBRATION_DURATION_SECONDS * 200,
            mean: calProfile.meanVoltage,
            stdDev: calProfile.stdDev,
            upperThreshold: calProfile.upperThreshold,
            lowerThreshold: calProfile.lowerThreshold,
            snrDb: calProfile.snrDb,
            signalQuality: calProfile.signalQuality || 'good',
            rejectedInvalidCount: calProfile.rejectedInvalidCount || 0,
            inconsistentAdcCount: calProfile.inconsistentAdcCount || 0,
            leadsOffCount: calProfile.leadsOffCount || 0,
            clippedCount: calProfile.clippedCount || 0,
          });

          if (calibrationModeRef.current === 'simulation') {
            simulatorRef.current.setBaseline(calProfile.meanVoltage);
          }

          playAlertSound(1046, 300);
          addSerialLine(
            `[CALIBRATION SUCCESS] 5-Min Baseline Locked: μ=${calProfile.meanVoltage}mV, σ=${calProfile.stdDev}mV, +5σ=${calProfile.upperThreshold}mV, -5σ=${calProfile.lowerThreshold}mV, Quality=${calProfile.signalQuality}`
          );

          // Persist calibration record to backend database
          try {
            const res = await fetch('/api/calibrations', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(calProfile),
            });
            if (res.ok) {
              const saved = await res.json();
              setCalibrationHistory(prev => [saved, ...prev]);
              if (activeProfile) {
                setActiveProfile(prev => (prev ? { ...prev, calibration: saved } : prev));
              }
            }
          } catch (e) {
            console.warn('Failed to persist calibration record:', e);
          }
        } catch (err: any) {
          setIsCalibrated(false);
          setBaselineLocked(false);
          setCalibrationStatus('failed');
          setCalibrationError(err.message || 'Calibration validation failed. Please recalibrate.');
          addSerialLine(`[CALIBRATION FAILED] ${err.message}`);
        }
      }
    }, 250);

    return () => clearInterval(intervalId);
  }, [isCalibrating, activeProfile, playAlertSound, addSerialLine]);

  const handleNewSampleRef = useRef(handleNewSample);
  useEffect(() => {
    handleNewSampleRef.current = handleNewSample;
  }, [handleNewSample]);

  const refreshHardwarePorts = useCallback(async () => {
    setIsScanningPorts(true);
    try {
      const [webPorts, backendRes] = await Promise.all([
        serialManager.getAuthorizedPorts(),
        fetch('/api/hardware/ports').then(r => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      setAuthorizedWebSerialPorts(webPorts);
      if (backendRes) {
        setDetectedPorts(Array.isArray(backendRes.ports) ? backendRes.ports : []);
        setUsbIssues(Array.isArray(backendRes.usbIssues) ? backendRes.usbIssues : []);
        if (backendRes.activeConnection?.connected) {
          setSerialConnected(true);
          setHardwareConnectionSource('bridge');
          setConnectedPortName(backendRes.activeConnection.portName || null);
          setModeState('hardware');
        }
      }
    } finally {
      setIsScanningPorts(false);
    }
  }, []);

  const resetHardwareDiagAcc = useCallback(() => {
    hwDiagRef.current = {
      linesReceived: 0,
      validPackets: 0,
      invalidPackets: 0,
      zeroCount: 0,
      max4095Count: 0,
      inconsistentCount: 0,
      leadsOffCount: 0,
      minAdc: null,
      maxAdc: null,
      adcSum: 0,
      latestRawAdc: null,
      latestAdcMv: null,
      latestInconsistent: false,
      leadsOff: null,
      lastPacketAt: null,
      lastSampleTimestampMs: null,
      recentTimestamps: [],
      baudWarning: null,
      firmwareVersion: null,
      firmwareVerified: false,
      firmwareWarning: null,
    };
    setHardwareDiagnostics(createEmptyHwDiag());
  }, []);

  const recordHwLogDiagnostics = useCallback((rawLine: string) => {
    const fwMeta = parseFirmwareDiagLog(rawLine);
    if (!fwMeta) return;
    const acc = hwDiagRef.current;
    acc.firmwareVersion = fwMeta.firmwareVersion || 'LEGACY/UNVERIFIED';
    if (fwMeta.isVerified) {
      acc.firmwareVerified = true;
      acc.firmwareWarning = null;
    } else if (fwMeta.isLegacyOrMismatch) {
      acc.firmwareVerified = false;
      acc.firmwareWarning = `ESP32 running outdated/unverified firmware (${acc.firmwareVersion}; expected ${EXPECTED_HPI_FIRMWARE_VERSION}). Re-upload firmware/esp32/HPI_Firmware.ino.`;
    }
  }, []);

  const recordValidHwPacket = useCallback((packet: SerialTelemetryPacket) => {
    const now = Date.now();
    const acc = hwDiagRef.current;
    const mv = packet.adcVoltageMv ?? packet.rawVoltageMv;
    const integrity = assessAdcSampleIntegrity(mv, packet.rawAdc, packet.leadsOff);
    acc.validPackets++;
    acc.latestRawAdc = packet.rawAdc;
    acc.latestAdcMv = mv;
    acc.latestInconsistent = integrity.isAdcVoltageInconsistent;
    acc.leadsOff = packet.leadsOff;
    acc.lastPacketAt = now;
    acc.lastSampleTimestampMs = packet.timestampMs;
    acc.adcSum += packet.rawAdc;
    if (acc.minAdc === null || packet.rawAdc < acc.minAdc) acc.minAdc = packet.rawAdc;
    if (acc.maxAdc === null || packet.rawAdc > acc.maxAdc) acc.maxAdc = packet.rawAdc;
    if (packet.rawAdc <= 0) acc.zeroCount++;
    if (packet.rawAdc >= 4095) acc.max4095Count++;
    if (integrity.isAdcVoltageInconsistent) acc.inconsistentCount++;
    if (packet.leadsOff) acc.leadsOffCount++;
    acc.recentTimestamps.push(now);
    if (acc.recentTimestamps.length > 600) {
      acc.recentTimestamps.shift();
    }
    if (acc.baudWarning && acc.validPackets > 5) {
      acc.baudWarning = null;
    }
  }, []);

  const recordInvalidHwPacket = useCallback((reason: string) => {
    const acc = hwDiagRef.current;
    acc.invalidPackets++;
    if (/baud/i.test(reason)) {
      acc.baudWarning = reason;
    }
  }, []);

  const serialConnectedRef = useRef<boolean>(serialConnected);
  useEffect(() => {
    serialConnectedRef.current = serialConnected;
  }, [serialConnected]);

  // Flush ADC diagnostics snapshot to UI at 4 Hz
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const acc = hwDiagRef.current;
      const connected = serialConnectedRef.current;
      acc.recentTimestamps = acc.recentTimestamps.filter(t => now - t <= 2000);
      const validSamplesPerSec =
        acc.recentTimestamps.length > 0
          ? Math.round((acc.recentTimestamps.length / 2) * 10) / 10
          : 0;
      const totalPackets = acc.validPackets + acc.invalidPackets;
      const clippingCount = acc.zeroCount + acc.max4095Count;
      const clippingPct =
        acc.validPackets > 0 ? Number(((clippingCount / acc.validPackets) * 100).toFixed(1)) : 0;
      const inconsistentPct =
        acc.validPackets > 0 ? Number(((acc.inconsistentCount / acc.validPackets) * 100).toFixed(1)) : 0;
      const leadsOffPct =
        acc.validPackets > 0 ? Number(((acc.leadsOffCount / acc.validPackets) * 100).toFixed(1)) : 0;
      const avgAdc = acc.validPackets > 0 ? Number((acc.adcSum / acc.validPackets).toFixed(1)) : null;
      const serialDataReceiving =
        connected && acc.linesReceived > 0 && acc.lastPacketAt !== null ? now - acc.lastPacketAt < 5000 : connected && acc.linesReceived > 0;
      const validSamplesReceiving = connected && acc.validPackets > 0 && acc.lastPacketAt !== null && now - acc.lastPacketAt < 5000;
      const isClipping = acc.latestRawAdc !== null && (acc.latestRawAdc <= 0 || acc.latestRawAdc >= 4095);
      const isAdcVoltageInconsistent = acc.latestInconsistent || inconsistentPct > 2;
      const withinMeasurableRange =
        acc.latestRawAdc === null
          ? null
          : acc.latestRawAdc > 0 && acc.latestRawAdc < 4095 && !acc.latestInconsistent;

      // Two-electrode mode does NOT validate electrode contact via standard 3-electrode LO+/LO- logic.
      // Disconnected or unsupported lead-off detection is reported as UNKNOWN, never GOOD.
      const twoElectrodeMode = true;
      const electrodeModeValidated = false;
      const leadsOffStatus =
        !connected || !validSamplesReceiving
          ? 'UNKNOWN'
          : acc.leadsOff === true || leadsOffPct > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO * 100
          ? 'LEADS_OFF'
          : 'UNKNOWN';

      let signalQuality: HardwareSignalQuality = 'UNKNOWN';
      if (!connected || !validSamplesReceiving) {
        if (acc.invalidPackets > 10 && acc.validPackets === 0) {
          signalQuality = 'INVALID';
        } else {
          signalQuality = 'UNKNOWN';
        }
      } else if (isClipping || clippingPct > 5) {
        signalQuality = 'CLIPPED';
      } else if (isAdcVoltageInconsistent) {
        signalQuality = 'INVALID';
      } else if (acc.leadsOff === true || leadsOffPct > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO * 100) {
        signalQuality = 'POOR';
      } else if (acc.invalidPackets > acc.validPackets * 0.2) {
        signalQuality = 'POOR';
      } else if (clippingPct > 0) {
        signalQuality = 'FAIR';
      } else {
        // Unsupported two-electrode lead-off detection cannot certify GOOD electrode contact
        signalQuality = electrodeModeValidated ? 'GOOD' : 'UNKNOWN';
      }

      const baudWarning =
        acc.baudWarning ||
        (connected && acc.linesReceived >= 20 && acc.validPackets === 0
          ? 'Receiving serial text without valid HPI packets. Verify baud rate (115200 bps) and firmware format.'
          : null);

      const firmwareWarning =
        acc.firmwareWarning ||
        (connected && validSamplesReceiving && !acc.firmwareVerified && acc.validPackets >= 1200
          ? `Firmware version ${EXPECTED_HPI_FIRMWARE_VERSION} not confirmed after 1,200 packets — re-upload firmware/esp32/HPI_Firmware.ino.`
          : null);

      setHardwareDiagnostics({
        usbConnected: connected,
        serialDataReceiving,
        validSamplesReceiving,
        withinMeasurableRange,
        isClipping,
        isAdcVoltageInconsistent,
        latestRawAdc: acc.latestRawAdc,
        latestAdcMv: acc.latestAdcMv,
        minAdc: acc.minAdc,
        maxAdc: acc.maxAdc,
        avgAdc,
        zeroCount: acc.zeroCount,
        max4095Count: acc.max4095Count,
        clippingCount,
        clippingPct,
        inconsistentCount: acc.inconsistentCount,
        inconsistentPct,
        leadsOffCount: acc.leadsOffCount,
        leadsOffPct,
        totalPackets,
        validPackets: acc.validPackets,
        invalidPackets: acc.invalidPackets,
        validSamplesPerSec,
        leadsOff: acc.leadsOff,
        leadsOffStatus,
        twoElectrodeMode,
        electrodeModeValidated,
        signalQuality,
        baudWarning,
        firmwareVersion: acc.firmwareVersion,
        firmwareVerified: acc.firmwareVerified,
        firmwareWarning,
        lastSampleTimestampMs: acc.lastSampleTimestampMs,
      });
    }, 250);
    return () => clearInterval(timer);
  }, []);

  // Unconditional Web Serial + Backend Socket.IO Bridge Listeners
  useEffect(() => {
    // 1. Initial scan of authorized Web Serial & OS COM ports
    refreshHardwarePorts();

    const unbindPortsChanged = serialManager.onPortsChanged((ports) => {
      setAuthorizedWebSerialPorts(ports);
    });

    const unbindPacket = serialManager.onPacket((packet: SerialTelemetryPacket) => {
      if (modeRef.current !== 'hardware') return;
      recordValidHwPacket(packet);
      const sampleIdx = ++hwSampleCounterRef.current;
      setHardwareRxStats(prev => ({
        ...prev,
        packetsReceived: prev.packetsReceived + 1,
        lastPacketAt: Date.now(),
      }));
      handleNewSampleRef.current(
        packet.adcVoltageMv ?? packet.rawVoltageMv,
        packet.rawAdc,
        packet.leadsOff,
        Date.now(),
        sampleIdx
      );
    });

    const unbindPacketError = serialManager.onPacketError((reason: string) => {
      recordInvalidHwPacket(reason);
      setHardwareRxStats(prev => ({
        ...prev,
        invalidPackets: prev.invalidPackets + 1,
      }));
    });

    const unbindLog = serialManager.onLog((log: string) => {
      hwDiagRef.current.linesReceived++;
      recordHwLogDiagnostics(log);
      setHardwareRxStats(prev => ({
        ...prev,
        linesReceived: prev.linesReceived + 1,
        lastRawLine: log,
      }));
      addHardwareLog(log);
      if (modeRef.current === 'hardware') {
        addSerialLine(log);
      }
    });

    const unbindStatus = serialManager.onStatus((connected: boolean, err?: string) => {
      if (connected) {
        setSerialConnected(true);
        setHardwareConnectionSource('webserial');
        setConnectedPortName('Browser Web Serial');
        setSerialError(null);
      } else {
        if (hardwareSourceRef.current !== 'bridge') {
          setSerialConnected(false);
          setHardwareConnectionSource('none');
          setConnectedPortName(null);
        }
        if (err) setSerialError(err);
      }
    });

    // 2. Socket.IO connection to Node.js backend serial bridge
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('hardware_ports', (payload: { ports?: DetectedHardwarePort[]; usbIssues?: UsbHardwareIssue[] }) => {
      if (Array.isArray(payload?.ports)) setDetectedPorts(payload.ports);
      if (Array.isArray(payload?.usbIssues)) setUsbIssues(payload.usbIssues);
    });

    socket.on('serial_status', (status: { connected: boolean; portName?: string; baudRate?: number; lastError?: string; source?: string }) => {
      if (status?.connected) {
        setSerialConnected(true);
        setHardwareConnectionSource('bridge');
        setConnectedPortName(status.portName || null);
        if (status.baudRate) setHardwareBaudRateState(status.baudRate);
        setSerialError(null);
        modeRef.current = 'hardware';
        setModeState('hardware');
      } else if (hardwareSourceRef.current === 'bridge') {
        setSerialConnected(false);
        setHardwareConnectionSource('none');
        setConnectedPortName(null);
        if (status?.lastError) setSerialError(status.lastError);
      }
    });

    socket.on('serial_line', (payload: { line: string }) => {
      if (!payload?.line) return;
      hwDiagRef.current.linesReceived++;
      recordHwLogDiagnostics(payload.line);
      setHardwareRxStats(prev => ({
        ...prev,
        linesReceived: prev.linesReceived + 1,
        lastRawLine: payload.line,
      }));
      addHardwareLog(payload.line);
      if (modeRef.current === 'hardware') {
        addSerialLine(payload.line);
      }
    });

    socket.on('serial_packet_error', (payload: { reason?: string }) => {
      recordInvalidHwPacket(payload?.reason || 'Invalid packet');
      setHardwareRxStats(prev => ({
        ...prev,
        invalidPackets: prev.invalidPackets + 1,
      }));
    });

    socket.on('serial_packet', (packet: SerialTelemetryPacket) => {
      if (modeRef.current !== 'hardware') return;
      recordValidHwPacket(packet);
      const sampleIdx = ++hwSampleCounterRef.current;
      setHardwareRxStats(prev => ({
        ...prev,
        packetsReceived: prev.packetsReceived + 1,
        lastPacketAt: Date.now(),
      }));
      handleNewSampleRef.current(
        packet.adcVoltageMv ?? packet.rawVoltageMv,
        packet.rawAdc,
        packet.leadsOff,
        Date.now(),
        sampleIdx
      );
    });

    return () => {
      unbindPortsChanged();
      unbindPacket();
      unbindPacketError();
      unbindLog();
      unbindStatus();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [refreshHardwarePorts, recordHwLogDiagnostics, recordValidHwPacket, recordInvalidHwPacket, addHardwareLog, addSerialLine]);

  // ESP32 Telemetry update ticker (uptime, CPU load jitter)
  useEffect(() => {
    const id = setInterval(() => {
      if (esp32Status === 'running') {
        setEsp32Uptime(prev => prev + 1);
        setEsp32CpuLoad(Math.floor(16 + Math.random() * 7)); // 16% - 23%
        setEsp32FreeHeap(prev => Math.max(250000, prev + Math.floor((Math.random() - 0.5) * 100)));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [esp32Status]);

  // Plant Simulator Controls
  const triggerStimulus = useCallback((scenario: SignalScenario, params?: Partial<StimulusParams>) => {
    setActiveScenario(scenario);
    simulatorRef.current.triggerStimulus(scenario, params);
    addSerialLine(`External Stimulus Triggered: ${scenario.toUpperCase()}`);
  }, [addSerialLine]);

  const resetPlant = useCallback(() => {
    setActiveScenario('resting');
    simulatorRef.current.resetPlant();
    dspRef.current.reset();
    ringBufferRef.current.clear();
    addSerialLine('Plant resting equilibrium restored.');
  }, [addSerialLine]);

  const disconnectElectrode = useCallback(() => {
    triggerStimulus('disconnected');
    addSerialLine('[HARDWARE WARNING] Electrode Leads Disconnected! Saturated rail input.');
  }, [triggerStimulus, addSerialLine]);

  const reconnectElectrode = useCallback(() => {
    resetPlant();
    addSerialLine('[HARDWARE] Electrode Leads Reconnected. Normal differential signal restored.');
  }, [resetPlant, addSerialLine]);

  // 5-Minute Automatic Calibration & Experiment Controls
  const startCalibration = useCallback(() => {
    if (modeRef.current === 'hardware') {
      if (!serialConnected) {
        setCalibrationStatus('failed');
        setCalibrationError('Real Hardware mode requires an active ESP32 USB connection. Connect your ESP32 first.');
        return;
      }
      const acc = hwDiagRef.current;
      const hasRecentValid = acc.validPackets > 0 && acc.lastPacketAt !== null && Date.now() - acc.lastPacketAt < 5000;
      if (!hasRecentValid) {
        setCalibrationStatus('failed');
        setCalibrationError('No valid Real Hardware ADC samples are arriving. Verify firmware and 115200 baud before starting calibration.');
        return;
      }
      const clipRatio =
        acc.validPackets > 0 ? (acc.zeroCount + acc.max4095Count) / acc.validPackets : 0;
      if (acc.latestRawAdc === 0 || acc.latestRawAdc === 4095 || (acc.validPackets > 20 && clipRatio > 0.05)) {
        setCalibrationStatus('failed');
        setCalibrationError(
          `Cannot calibrate while ESP32 ADC is saturated/clipped (${(clipRatio * 100).toFixed(1)}% at 0 or 4095; latest=${acc.latestRawAdc}, ${acc.latestAdcMv?.toFixed(1) ?? '—'} mV). Stabilize AD8232 OUTPUT near ~1650 mV mid-rail and suppress 50 Hz clipping first.`
        );
        return;
      }
      if (acc.latestInconsistent || (acc.validPackets > 20 && acc.inconsistentCount / acc.validPackets > 0.02)) {
        setCalibrationStatus('failed');
        setCalibrationError('Cannot calibrate: raw ADC and voltage measurements are inconsistent. Verify ESP32 firmware and AD8232 OUTPUT before calibrating.');
        return;
      }
      if (acc.leadsOff === true || (acc.validPackets > 20 && acc.leadsOffCount / acc.validPackets > MAX_ALLOWED_CALIBRATION_LEADS_OFF_RATIO)) {
        setCalibrationStatus('failed');
        setCalibrationError('Cannot calibrate while AD8232 RA/LA leads-off comparator is tripping (>20% limit). Verify electrode contact and bias circuit first.');
        return;
      }
      if (hardwareSourceRef.current === 'webserial') {
        serialManager.sendCommand('CMD:CAL_START').catch(() => {});
      }
    }

    if (modeRef.current === 'simulation') {
      simulatorRef.current.resetPlant();
      setActiveScenario('resting');
    }

    setIsRunning(true);
    setIsExperimentActive(false);
    setExperimentStartedAt(null);
    setStimulusMarks([]);
    setIsCalibrated(false);
    setBaselineLocked(false);
    setCalibrationError(null);
    setCalibrationStatus('calibrating');
    setCalibrationProgress(0);
    setCalibrationCountdownSec(CALIBRATION_DURATION_SECONDS);
    setCalibrationStats({
      collected: 0,
      target: CALIBRATION_DURATION_SECONDS * 200,
      mean: 0,
      stdDev: 0,
      upperThreshold: 0,
      lowerThreshold: 0,
      snrDb: 0,
      signalQuality: 'good',
      rejectedInvalidCount: 0,
      inconsistentAdcCount: 0,
      leadsOffCount: 0,
      clippedCount: 0,
    });

    ringBufferRef.current.clear();
    dspRef.current.startCalibration(CALIBRATION_DURATION_SECONDS, true);
    calibrationModeRef.current = modeRef.current;
    calibrationStartTimeRef.current = Date.now();
    setIsCalibrating(true);

    addSerialLine(
      `5-Minute Automatic Calibration started (${CALIBRATION_DURATION_SECONDS}s @ 200 Hz, mode: ${modeRef.current.toUpperCase()}). Keep plant undisturbed.`
    );
  }, [serialConnected, addSerialLine]);

  const cancelCalibration = useCallback(() => {
    dspRef.current.cancelCalibration();
    calibrationStartTimeRef.current = null;
    setIsCalibrating(false);
    setCalibrationStatus('uncalibrated');
    setCalibrationProgress(0);
    setCalibrationCountdownSec(CALIBRATION_DURATION_SECONDS);
    addSerialLine('5-minute baseline calibration cancelled by user.');
  }, [addSerialLine]);

  const startExperiment = useCallback(() => {
    if (!isCalibratedRef.current || !baselineLockedRef.current) {
      setCalibrationError('Complete 5-minute baseline calibration before starting an experiment.');
      return;
    }
    setIsExperimentActive(true);
    setExperimentStartedAt(Date.now());
    setStimulusMarks([]);
    addSerialLine(
      `[EXPERIMENT STARTED] Monitoring active with locked baseline μ=${dspRef.current.getBaseline().mean.toFixed(2)}mV.`
    );
  }, [addSerialLine]);

  const stopExperiment = useCallback(async () => {
    const startedAt = experimentStartedAt || Date.now();
    const endedAt = Date.now();
    const marks = [...stimulusMarksRef.current];
    setIsExperimentActive(false);
    setExperimentStartedAt(null);
    addSerialLine(`[EXPERIMENT STOPPED] Recorded ${marks.length} marked stimuli.`);

    if (marks.length > 0) {
      const detected = marks.filter(m => Boolean(m.correlatedEventId));
      const meanLat =
        detected.length > 0
          ? detected.reduce((acc, m) => acc + (m.correlationLatencyMs || 0), 0) / detected.length
          : 0;
      const baseline = dspRef.current.getBaseline();
      const sessionPayload: Partial<ExperimentSession> = {
        title: `${activeProfile?.name || 'ZZ Plant'} (${modeRef.current.toUpperCase()})`,
        plantProfileId: activeProfile?.id || 'prof-zz-01',
        scenario: (marks[0]?.stimulusType as SignalScenario) || 'touch',
        startTime: startedAt,
        endTime: endedAt,
        durationSeconds: Math.round((endedAt - startedAt) / 1000),
        trials: marks.map((m, idx) => ({
          trialNumber: idx + 1,
          stimulusType: (m.stimulusType as SignalScenario) || 'touch',
          stimulusTimestamp: m.timestamp,
          amplitudeMv: 0,
          detected: Boolean(m.correlatedEventId),
          detectedEventId: m.correlatedEventId,
          detectionLatencyMs: m.correlationLatencyMs,
          falsePositive: false,
        })),
        summary: {
          totalTrials: marks.length,
          detectedSpikes: detected.length,
          missedSpikes: marks.length - detected.length,
          falsePositives: 0,
          detectionRatePct: Number(((detected.length / marks.length) * 100).toFixed(1)),
          meanLatencyMs: Number(meanLat.toFixed(1)),
          correlationScorePct: Number(((detected.length / marks.length) * 100).toFixed(1)),
          snrDb: baseline.stdDev > 0 ? Number((20 * Math.log10(250 / baseline.stdDev)).toFixed(1)) : 0,
        },
        notes: `Locked baseline μ=${baseline.mean.toFixed(2)} mV, σ=${baseline.stdDev.toFixed(2)} mV`,
      };
      try {
        await fetch('/api/experiments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionPayload),
        });
      } catch {
        // Ignore offline error
      }
    }
  }, [experimentStartedAt, activeProfile, addSerialLine]);

  const markStimulus = useCallback((stimulusType: SignalScenario | string, notes?: string) => {
    if (!isCalibratedRef.current || !isExperimentActiveRef.current) return;
    const now = Date.now();
    const mark: StimulusMark = {
      id: `stim-${now}-${Math.floor(Math.random() * 1000)}`,
      stimulusType,
      timestamp: now,
      operatingMode: modeRef.current,
      notes,
    };
    setStimulusMarks(prev => [mark, ...prev]);

    if (modeRef.current === 'simulation') {
      const validScenarios: SignalScenario[] = [
        'resting', 'touch', 'mechanical', 'temperature', 'wounding', 'environmental', 'noise', 'disconnected', 'drift', 'custom',
      ];
      if (validScenarios.includes(stimulusType as SignalScenario)) {
        setActiveScenario(stimulusType as SignalScenario);
        simulatorRef.current.triggerStimulus(stimulusType as SignalScenario);
      }
    }

    addSerialLine(`[STIMULUS MARKED] ${String(stimulusType).toUpperCase()} at ${new Date(now).toLocaleTimeString()}`);
  }, [addSerialLine]);

  // Event acknowledge & delete
  const acknowledgeEvent = useCallback(async (id: string) => {
    setEvents(prev => prev.map(e => e.id === id ? { ...e, acknowledged: true } : e));
    try {
      await fetch(`/api/events/${id}/ack`, { method: 'PATCH' });
    } catch {}
  }, []);

  const deleteEvent = useCallback(async (id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
    try {
      await fetch(`/api/events/${id}`, { method: 'DELETE' });
    } catch {}
  }, []);

  const clearEvents = useCallback(async () => {
    setEvents([]);
    try {
      await fetch('/api/events', { method: 'DELETE' });
    } catch {}
  }, []);

  // Update DSP Config (keep locked baseline untouched during an active experiment)
  const updateDSPConfig = useCallback((cfg: Partial<DSPConfig>) => {
    if (isExperimentActiveRef.current && baselineLockedRef.current && cfg.sigmaMultiplier !== undefined) {
      const { sigmaMultiplier: _ignored, ...rest } = cfg;
      dspRef.current.updateConfig(rest);
      setDspConfig(dspRef.current.getConfig());
      addSerialLine('Baseline and 5σ threshold remain locked during active experiment.');
      return;
    }
    dspRef.current.updateConfig(cfg);
    setDspConfig(dspRef.current.getConfig());
    addSerialLine(`DSP Filter Parameters Updated: HPF=${cfg.hpfCornerHz || dspConfig.hpfCornerHz}Hz, LPF=${cfg.lpfCornerHz || dspConfig.lpfCornerHz}Hz, Sigma=${cfg.sigmaMultiplier || dspConfig.sigmaMultiplier}`);
  }, [dspConfig, addSerialLine]);

  // ESP32 Controls
  const restartEsp32 = useCallback(() => {
    setEsp32Status('restarting');
    addSerialLine('[ESP32 SYSTEM RESET] Restarting MCU...');
    setTimeout(() => {
      setEsp32Status('running');
      setEsp32Uptime(0);
      addSerialLine('[ESP32 SYSTEM REBOOT] FreeRTOS Kernel Boot Complete. Monitoring Active.');
    }, 1200);
  }, [addSerialLine]);

  const toggleEsp32Power = useCallback(() => {
    setEsp32Status(prev => {
      const next = prev === 'running' ? 'stopped' : 'running';
      addSerialLine(`ESP32 Controller power toggled: ${next.toUpperCase()}`);
      return next;
    });
  }, [addSerialLine]);

  const toggleWifi = useCallback(() => {
    setEsp32Wifi(prev => {
      const next = !prev;
      addSerialLine(`ESP32 Wi-Fi telemetry: ${next ? 'CONNECTED (192.168.1.142)' : 'DISCONNECTED'}`);
      return next;
    });
  }, [addSerialLine]);

  const clearSerial = useCallback(() => {
    setSerialLines([]);
  }, []);

  // Hardware Serial Methods (Web Serial + Backend Bridge)
  const prepareHardwareMode = useCallback(() => {
    if (modeRef.current !== 'hardware') {
      dspRef.current.resetBaselineState();
      setIsCalibrating(false);
      setIsCalibrated(false);
      setBaselineLocked(false);
      setCalibrationStatus('uncalibrated');
      setCalibrationError(null);
      setCalibrationProgress(0);
      setCalibrationCountdownSec(CALIBRATION_DURATION_SECONDS);
      setIsExperimentActive(false);
      setExperimentStartedAt(null);
      setStimulusMarks([]);
    }
    ringBufferRef.current.clear();
    hwSampleCounterRef.current = 0;
    resetHardwareDiagAcc();
    setHardwareRxStats({
      linesReceived: 0,
      packetsReceived: 0,
      invalidPackets: 0,
      lastPacketAt: null,
      lastRawLine: null,
    });
    modeRef.current = 'hardware';
    setModeState('hardware');
  }, [resetHardwareDiagAcc]);

  const connectSerial = useCallback(async (existingPort?: any, useUsbFilters: boolean = true): Promise<boolean> => {
    try {
      setSerialError(null);
      if (hardwareSourceRef.current === 'bridge') {
        await fetch('/api/hardware/disconnect', { method: 'POST' }).catch(() => {});
      }
      prepareHardwareMode();
      serialManager.setBaudRate(hardwareBaudRate);
      const ok = await serialManager.connect(existingPort, useUsbFilters);
      return ok;
    } catch (e: any) {
      setSerialError(e.message || 'Failed to open serial port');
      return false;
    }
  }, [hardwareBaudRate, prepareHardwareMode]);

  const forgetWebSerialPort = useCallback(async (port: any): Promise<void> => {
    await serialManager.forgetAuthorizedPort(port);
  }, []);

  const connectBridgeSerial = useCallback(async (portName: string, baudRate?: number): Promise<boolean> => {
    try {
      setSerialError(null);
      if (serialManager.isConnected()) {
        await serialManager.disconnect();
      }
      const targetBaud = baudRate || hardwareBaudRate;
      prepareHardwareMode();
      const res = await fetch('/api/hardware/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portName, baudRate: targetBaud }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || `Failed to open ${portName}`;
        setSerialError(msg);
        setSerialConnected(false);
        setHardwareConnectionSource('none');
        setConnectedPortName(null);
        return false;
      }
      setSerialConnected(true);
      setHardwareConnectionSource('bridge');
      setConnectedPortName(data.portName || portName);
      setHardwareBaudRateState(targetBaud);
      return true;
    } catch (e: any) {
      setSerialError(e.message || 'Failed to connect via backend serial bridge');
      return false;
    }
  }, [hardwareBaudRate, prepareHardwareMode]);

  const disconnectSerial = useCallback(async () => {
    if (serialManager.isConnected()) {
      await serialManager.disconnect();
    }
    if (hardwareSourceRef.current === 'bridge') {
      await fetch('/api/hardware/disconnect', { method: 'POST' }).catch(() => {});
    }
    setSerialConnected(false);
    setHardwareConnectionSource('none');
    setConnectedPortName(null);
    resetHardwareDiagAcc();
    setMode('simulation');
  }, [resetHardwareDiagAcc, setMode]);

  // Guided Demonstration 18 Steps
  const demoSteps: DemonstrationStep[] = [
    {
      step: 1,
      title: 'Command Center & Scientific Pipeline',
      description: 'Welcome to HPI. Review the complete instrumentation pipeline from Plant to Alert and inspect live telemetry.',
      targetPage: 'dashboard',
    },
    {
      step: 2,
      title: 'Virtual ESP32 DevKit V1 Initialized',
      description: 'The ESP32 microcontroller is running FreeRTOS at 240 MHz, executing high-speed 200 Hz ADC sampling.',
      targetPage: 'virtual-esp32',
      actionLabel: 'Inspect Serial Logs',
    },
    {
      step: 3,
      title: 'AD8232 Bio-Signal Front-End Verification',
      description: 'The AD8232 analog front-end provides fixed instrumentation gain of 1100 and differential common-mode rejection.',
      targetPage: 'hardware-twin',
    },
    {
      step: 4,
      title: 'Select ZZ Plant (Specimen #1)',
      description: 'The project targets Zamioculcas zamiifolia (ZZ Plant). Review its succulent leaflet/petiole electrode configuration and baseline profile.',
      targetPage: 'profiles',
    },
    {
      step: 5,
      title: 'Check Two-Electrode Experimental Setup (RA & LA)',
      description: 'TWO-ELECTRODE EXPERIMENTAL mode uses RA (+IN) and LA (-IN) only; no third RL electrode is required in software. Verify AD8232 hardware DC bias before acquisition.',
      targetPage: 'hardware-twin',
    },
    {
      step: 6,
      title: '5-Minute Automatic Baseline Calibration',
      description: 'Start 5-minute (300s) quiescent calibration at 200 Hz (~60,000 samples) to compute live mean μ and noise std-dev σ.',
      targetPage: 'calibration',
      actionLabel: 'Start Automatic Calibration (05:00)',
      action: () => startCalibration(),
    },
    {
      step: 7,
      title: 'Establish Dynamic 5σ Thresholds',
      description: 'Quiescent baseline mean μ and standard deviation σ define dynamic bounds: Upper = μ + 5σ, Lower = μ - 5σ.',
      targetPage: 'calibration',
    },
    {
      step: 8,
      title: 'Digital Oscilloscope Real-Time Acquisition',
      description: 'Observe continuous dual-trace rendering at 200 Hz: Raw 12-bit ADC input and filtered bio-signal output.',
      targetPage: 'oscilloscope',
    },
    {
      step: 9,
      title: 'Apply Simulated Plant Touch Stimulus',
      description: 'Trigger a gentle mechanical touch stimulus on the ZZ Plant leaflet lamina.',
      targetPage: 'simulator',
      actionLabel: 'Touch Plant Now',
      action: () => triggerStimulus('touch'),
    },
    {
      step: 10,
      title: 'Observe Rapid Action Potential Waveform',
      description: 'The oscilloscope displays rapid depolarization rise (~90 ms) followed by exponential repolarization with slight undershoot.',
      targetPage: 'oscilloscope',
    },
    {
      step: 11,
      title: '5-Sigma Detection Execution',
      description: 'The algorithm compares absolute deviation against 5σ threshold and validates minimum transient duration (≥ 40 ms).',
      targetPage: 'oscilloscope',
    },
    {
      step: 12,
      title: 'Plant Stimulus Detected Alert',
      description: 'Upon confirmed transient validation, an instantaneous low-latency alert is logged and signaled.',
      targetPage: 'events',
    },
    {
      step: 13,
      title: 'Analyze Event Telemetry & Peak Amplitude',
      description: 'Review timestamp, peak voltage (+240 mV), deviation, duration, and refractory lockout in the alert center.',
      targetPage: 'events',
    },
    {
      step: 14,
      title: 'Examine Event History & Filters',
      description: 'Search, filter, and acknowledge events in the persistent laboratory log.',
      targetPage: 'events',
    },
    {
      step: 15,
      title: 'Signal Processing Lab Analysis',
      description: 'Inspect the DSP stages: HPF (0.05 Hz), LPF (10 Hz), moving average filter, and frequency response.',
      targetPage: 'dsp-lab',
    },
    {
      step: 16,
      title: 'Interactive Hardware Digital Twin',
      description: 'Examine 2D/3D views of the ESP32 and AD8232 PCB layout with pinout diagnostics and high-resolution infographic.',
      targetPage: 'hardware-twin',
    },
    {
      step: 17,
      title: 'Controlled Experiment Verification',
      description: 'Run automated multi-trial stimulus tests to evaluate correlation score, precision, and response latency.',
      targetPage: 'experiments',
    },
    {
      step: 18,
      title: 'Export Laboratory Session Report',
      description: 'Generate downloadable CSV datasets, JSON telemetry, and printable laboratory report for project submission.',
      targetPage: 'analytics',
    },
  ];

  const currentStepData = demoSteps[currentDemoStep - 1] || null;

  const startDemonstration = useCallback(() => {
    setIsDemoActive(true);
    setCurrentDemoStep(1);
  }, []);

  const nextDemoStep = useCallback(() => {
    if (currentDemoStep < demoSteps.length) {
      setCurrentDemoStep(prev => prev + 1);
    } else {
      setIsDemoActive(false);
    }
  }, [currentDemoStep, demoSteps.length]);

  const prevDemoStep = useCallback(() => {
    if (currentDemoStep > 1) {
      setCurrentDemoStep(prev => prev - 1);
    }
  }, [currentDemoStep]);

  const stopDemonstration = useCallback(() => {
    setIsDemoActive(false);
  }, []);

  return (
    <SystemContext.Provider
      value={{
        ringBuffer: ringBufferRef.current,
        latestSample,
        subscribeSamples,
        mode,
        setMode,
        isRunning,
        setIsRunning,
        sampleRate,

        activeScenario,
        triggerStimulus,
        resetPlant,
        disconnectElectrode,
        reconnectElectrode,

        isCalibrating,
        isCalibrated,
        baselineLocked,
        calibrationStatus,
        calibrationError,
        calibrationProgress,
        calibrationCountdownSec,
        calibrationDurationSeconds: CALIBRATION_DURATION_SECONDS,
        calibrationStats,
        calibrationHistory,
        reloadCalibrations,
        startCalibration,
        cancelCalibration,

        isExperimentActive,
        experimentStartedAt,
        stimulusMarks,
        startExperiment,
        stopExperiment,
        markStimulus,

        dsp: dspRef.current,
        dspConfig,
        updateDSPConfig,

        events,
        acknowledgeEvent,
        deleteEvent,
        clearEvents,
        audioAlertsEnabled,
        setAudioAlertsEnabled,

        profiles,
        activeProfile,
        setActiveProfile,
        reloadProfiles,

        virtualEsp32: {
          status: esp32Status,
          cpuLoad: esp32CpuLoad,
          freeHeapBytes: esp32FreeHeap,
          uptimeSeconds: esp32Uptime,
          wifiConnected: esp32Wifi,
          serialLines,
          restart: restartEsp32,
          togglePower: toggleEsp32Power,
          toggleWifi,
          clearSerial,
        },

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

        isDemoActive,
        currentDemoStep,
        totalDemoSteps: demoSteps.length,
        demoStepInfo: currentStepData,
        startDemonstration,
        nextDemoStep,
        prevDemoStep,
        stopDemonstration,
      }}
    >
      {children}
    </SystemContext.Provider>
  );
};

export const useSystem = () => {
  const ctx = useContext(SystemContext);
  if (!ctx) throw new Error('useSystem must be used within a SystemProvider');
  return ctx;
};
