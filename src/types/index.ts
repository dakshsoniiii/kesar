// ==========================================
// HPI - Human Plant Interaction Device
// System TypeScript Type Definitions
// ==========================================

export type OperatingMode = 'simulation' | 'hardware';

export type SystemStatus = 'idle' | 'calibrating' | 'running' | 'paused' | 'error';

export type SignalScenario = 
  | 'resting'
  | 'touch'
  | 'mechanical'
  | 'temperature'
  | 'wounding'
  | 'environmental'
  | 'noise'
  | 'disconnected'
  | 'drift'
  | 'custom';

export interface SignalSample {
  timestamp: number;      // High-precision millisecond timestamp
  sampleIndex: number;    // Monotonically increasing sample index
  rawAdc: number;         // 12-bit integer: 0 - 4095
  rawVoltage: number;     // Millivolts: 0 - 3300 mV
  filteredVoltage: number;// Conditioned voltage after HPF + LPF + MA in mV
  baselineVoltage: number;// Current baseline reference in mV
  upperThreshold: number; // Baseline + k * sigma
  lowerThreshold: number; // Baseline - k * sigma
  isEvent: boolean;       // True if this sample is part of a validated event
  leadsOff: boolean;      // True if electrodes disconnected (LO+ or LO-)
}

export type SignalQualityLevel = 'excellent' | 'good' | 'fair' | 'poor';

export interface CalibrationProfile {
  id: string;
  plantId?: string;
  plantName?: string;
  species?: string;
  timestamp: number;
  isAccelerated: boolean; // Explicit flag: true if accelerated demo
  sampleCount: number;
  durationSeconds: number;
  meanVoltage: number;    // Quiescent baseline mean in mV
  stdDev: number;         // Quiescent baseline standard deviation (sigma) in mV
  sigmaMultiplier: number;// Default 5.0
  upperThreshold: number;
  lowerThreshold: number;
  noiseFloorRms: number;  // Estimated RMS noise in mV
  snrDb: number;          // Estimated SNR in dB
  operatingMode?: OperatingMode;
  signalQuality?: SignalQualityLevel;
  rejectedInvalidCount?: number;
  inconsistentAdcCount?: number;
  leadsOffCount?: number;
  clippedCount?: number;
  status: 'valid' | 'invalid' | 'in_progress' | 'failed';
  notes: string;
}

export interface StimulusMark {
  id: string;
  stimulusType: SignalScenario | string;
  timestamp: number;
  operatingMode: OperatingMode;
  notes?: string;
  correlatedEventId?: string;
  correlationLatencyMs?: number;
}

export type EventSeverity = 'normal' | 'informational' | 'warning' | 'critical';

export interface PlantEvent {
  id: string;
  timestamp: number;
  plantId: string;
  plantName: string;
  stimulusType: SignalScenario | string;
  peakVoltage: number;        // Peak voltage during transient in mV
  baselineVoltage: number;    // Baseline at detection in mV
  peakDeviation: number;      // |peakVoltage - baselineVoltage| in mV
  threshold: number;          // Threshold value in mV
  sigmaMultiplier: number;    // e.g. 5.0
  durationMs: number;         // Transient duration in milliseconds
  detectionLatencyMs: number; // Latency from stimulus onset to confirmation
  severity: EventSeverity;
  operatingMode: OperatingMode;
  validated: boolean;
  acknowledged: boolean;
  notes?: string;
}

export interface PlantProfile {
  id: string;
  name: string;
  species: string;            // e.g. Zamioculcas zamiifolia (ZZ Plant)
  variety?: string;
  location: string;
  plantingDate: string;
  healthStatus: 'healthy' | 'stressed' | 'dormant' | 'flowering';
  electrodePlacement: {
    electrode1: string;       // Upper leaf
    electrode2: string;       // Lower leaf / stem
    reference: string;        // Soil root zone
    material: string;         // High-grade stainless steel
  };
  calibration: CalibrationProfile | null;
  totalEvents: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExperimentTrial {
  trialNumber: number;
  stimulusType: SignalScenario;
  stimulusTimestamp: number;
  amplitudeMv: number;
  detected: boolean;
  detectedEventId?: string;
  detectionLatencyMs?: number;
  falsePositive: boolean;
}

export interface ExperimentSession {
  id: string;
  title: string;
  plantProfileId: string;
  scenario: SignalScenario;
  startTime: number;
  endTime?: number;
  durationSeconds: number;
  trials: ExperimentTrial[];
  summary: {
    totalTrials: number;
    detectedSpikes: number;
    missedSpikes: number;
    falsePositives: number;
    detectionRatePct: number;
    meanLatencyMs: number;
    correlationScorePct: number;
    snrDb: number;
  };
  notes: string;
}

export interface DSPConfig {
  samplingFrequency: number;  // 200 Hz
  hpfCornerHz: number;        // 0.05 Hz
  lpfCornerHz: number;        // 10.0 Hz
  movingAverageWindow: number;// 5 samples
  mainsRejectionHz: number;   // 50 Hz notch
  sigmaMultiplier: number;    // 5.0
  minTransientDurationMs: number; // 40 ms (validation against noise spikes)
  maxTransientDurationMs: number; // 15000 ms (validation against baseline shifts)
  refractoryPeriodMs: number; // 1500 ms lockout
}

export interface SystemTelemetry {
  uptimeSeconds: number;
  samplingRateActual: number;
  adcResolutionBits: number;
  currentRawVoltage: number;
  currentFilteredVoltage: number;
  currentBaselineVoltage: number;
  currentStdDev: number;
  currentSnrDb: number;
  noiseLevelMv: number;
  totalSamplesProcessed: number;
  totalStimulusDetected: number;
  falsePositiveCount: number;
  virtualEsp32Status: 'running' | 'stopped' | 'restarting' | 'error';
  virtualAd8232Status: 'normal' | 'leads_off' | 'saturated' | 'shutdown';
  activeProfile: PlantProfile;
  serialConnected: boolean;
  activeMode: OperatingMode;
}

export interface DetectedHardwarePort {
  portName: string;
  friendlyName: string;
  manufacturer: string;
  vendorId: string | null;
  productId: string | null;
  deviceId: string;
  status: string;
  errorCode: number;
  isBluetooth: boolean;
  isUsbSerial: boolean;
  category: 'usb-serial' | 'serial' | 'bluetooth';
}

export interface UsbHardwareIssue {
  name: string;
  manufacturer: string;
  vendorId: string | null;
  productId: string | null;
  deviceId: string;
  status: string;
  errorCode: number;
  driverName?: string | null;
  driverUrl?: string | null;
  hint: string;
}

export interface HardwareRxStats {
  linesReceived: number;
  packetsReceived: number;
  invalidPackets: number;
  lastPacketAt: number | null;
  lastRawLine: string | null;
}

export type HardwareSignalQuality = 'UNKNOWN' | 'GOOD' | 'FAIR' | 'POOR' | 'CLIPPED' | 'INVALID';
export type HardwareLeadsOffStatus = 'UNKNOWN' | 'LEADS_OFF';

export interface HardwareAdcDiagnostics {
  usbConnected: boolean;
  serialDataReceiving: boolean;
  validSamplesReceiving: boolean;
  withinMeasurableRange: boolean | null;
  isClipping: boolean;
  isAdcVoltageInconsistent: boolean;
  latestRawAdc: number | null;
  latestAdcMv: number | null;
  minAdc: number | null;
  maxAdc: number | null;
  avgAdc: number | null;
  zeroCount: number;
  max4095Count: number;
  clippingCount: number;
  clippingPct: number;
  inconsistentCount: number;
  inconsistentPct: number;
  leadsOffCount: number;
  leadsOffPct: number;
  totalPackets: number;
  validPackets: number;
  invalidPackets: number;
  validSamplesPerSec: number;
  leadsOff: boolean | null;
  leadsOffStatus: HardwareLeadsOffStatus;
  twoElectrodeMode: boolean;
  electrodeModeValidated: boolean;
  signalQuality: HardwareSignalQuality;
  baudWarning: string | null;
  firmwareVersion: string | null;
  firmwareVerified: boolean;
  firmwareWarning: string | null;
  lastSampleTimestampMs: number | null;
}
