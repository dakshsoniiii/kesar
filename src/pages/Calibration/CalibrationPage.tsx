import React from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  Scale,
  Play,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Clock,
  Lock,
  Activity,
  History,
  FlaskConical,
  ShieldCheck,
} from 'lucide-react';

interface CalibrationPageProps {
  setActiveTab?: (tab: string) => void;
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CalibrationPage: React.FC<CalibrationPageProps> = ({ setActiveTab }) => {
  const {
    mode,
    setMode,
    serialConnected,
    isCalibrating,
    isCalibrated,
    baselineLocked,
    calibrationStatus,
    calibrationError,
    calibrationProgress,
    calibrationCountdownSec,
    calibrationDurationSeconds,
    calibrationStats,
    calibrationHistory,
    startCalibration,
    cancelCalibration,
    isExperimentActive,
    startExperiment,
    hardwareDiagnostics,
    activeProfile,
    latestSample,
  } = useSystem();

  const leadsOff = latestSample ? latestSample.leadsOff : false;
  const hardwareDisconnected = mode === 'hardware' && !serialConnected;
  const hardwareNoSamples = mode === 'hardware' && serialConnected && !hardwareDiagnostics.validSamplesReceiving;
  const hardwareClipped =
    mode === 'hardware' &&
    (hardwareDiagnostics.isClipping ||
      hardwareDiagnostics.isAdcVoltageInconsistent ||
      hardwareDiagnostics.clippingPct > 5 ||
      hardwareDiagnostics.inconsistentPct > 2);
  const hardwareExcessiveLeadsOff =
    mode === 'hardware' && (leadsOff || hardwareDiagnostics.leadsOffPct > 20);
  const canStartCalibration =
    !isCalibrating &&
    !hardwareDisconnected &&
    !hardwareNoSamples &&
    !hardwareClipped &&
    !hardwareExcessiveLeadsOff;

  const qualityBadgeClass = (quality?: string) => {
    switch (quality) {
      case 'excellent':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case 'good':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
      case 'fair':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      default:
        return 'bg-red-500/20 text-red-300 border-red-500/40';
    }
  };

  const handleStartExperimentClick = () => {
    if (!isCalibrated) return;
    if (!isExperimentActive) {
      startExperiment();
    }
    if (setActiveTab) {
      setActiveTab('experiments');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              5-MINUTE AUTOMATIC BASELINE CALIBRATION
            </h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#151c2e] text-cyan-300 border border-[#23324d] uppercase">
              {mode === 'hardware' ? 'Real Hardware' : 'Simulation Mode'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Collects 5 minutes ({calibrationDurationSeconds}s @ 200 Hz, ~60,000 samples) of live filtered data for{' '}
            <strong className="text-slate-200">{activeProfile?.name || 'ZZ Plant Specimen #1'}</strong> to calculate and lock baseline μ and ±5σ thresholds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCalibrating ? (
            <button
              onClick={cancelCalibration}
              className="flex items-center gap-1.5 text-xs px-4 py-2.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-mono font-semibold transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Cancel Calibration</span>
            </button>
          ) : (
            <button
              onClick={startCalibration}
              disabled={!canStartCalibration}
              className={`flex items-center gap-2 text-xs px-5 py-2.5 rounded-lg font-mono font-semibold transition-all shadow-lg ${
                !canStartCalibration
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)]'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isCalibrated ? 'Recalibrate (05:00)' : 'Start Automatic Calibration'}</span>
            </button>
          )}

          <button
            onClick={handleStartExperimentClick}
            disabled={!isCalibrated || isCalibrating}
            className={`flex items-center gap-2 text-xs px-5 py-2.5 rounded-lg font-mono font-semibold transition-all ${
              isCalibrated && !isCalibrating
                ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-[0_0_15px_rgba(6,182,212,0.3)]'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>{isExperimentActive ? 'Experiment Active' : 'Start Experiment'}</span>
          </button>
        </div>
      </div>

      {/* Hardware Disconnected / Saturation / No-Sample Warnings */}
      {hardwareDisconnected && (
        <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl p-4 flex items-center justify-between gap-3 text-amber-300 text-xs">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <p>
              <strong className="font-semibold text-amber-200">ESP32 Hardware Not Connected: </strong>
              Connect your ESP32 over USB before starting real-hardware baseline calibration.
            </p>
          </div>
          {setActiveTab && (
            <button
              onClick={() => setActiveTab('connection')}
              className="shrink-0 px-3 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-mono font-semibold"
            >
              Go to Hardware Connection
            </button>
          )}
        </div>
      )}

      {hardwareNoSamples && (
        <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl p-4 flex items-center gap-3 text-amber-300 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <p>
            <strong className="font-semibold text-amber-200">Waiting for Valid Real Hardware ADC Samples: </strong>
            USB port is connected, but no valid <code>HPI,...</code> telemetry packets are currently arriving. Verify firmware upload and 115200 baud before calibrating.
          </p>
        </div>
      )}

      {(hardwareClipped || hardwareExcessiveLeadsOff) && (
        <div className="bg-red-500/15 border border-red-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-red-200 text-xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="font-semibold text-red-300 block">
                Real Hardware Calibration Blocked —{' '}
                {hardwareClipped ? `${hardwareDiagnostics.clippingPct}% ADC Clipping` : 'ADC OK'}{' '}
                • {hardwareDiagnostics.leadsOffPct}% Leads-Off (Latest ADC: {hardwareDiagnostics.latestRawAdc}, {hardwareDiagnostics.latestAdcMv?.toFixed(1) ?? '—'} mV)
              </strong>
              <p className="text-red-200/90">
                {hardwareExcessiveLeadsOff && hardwareClipped
                  ? 'Both RA/LA Lead-Off (LO+/LO- HIGH) and 50 Hz rail-to-rail clipping (0 ↔ 4095) are active. Check that the 3.5mm electrode plug is pushed completely in, verify AD8232 10 MΩ DC bias resistors to REFOUT (~1.65 V), unplug the laptop AC charger, and seat RA/LA firmly into succulent ZZ tissue.'
                  : hardwareExcessiveLeadsOff
                  ? 'RA/LA Lead-Off ratio exceeds the 20% limit (two-electrode mode cannot calibrate with open/unbiased inputs). Check the 3.5mm electrode plug and AD8232 RA/LA contact.'
                  : 'GPIO34 is swinging between ADC = 0 (~142 mV ESP32 dead-zone floor) and 4095 peaks (50 Hz saturation without ~1650 mV mid-rail bias). Calibration stays locked until clipping drops below 5% (values strictly inside 1–4094).'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setMode('simulation')}
            className="shrink-0 px-3 py-1.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white font-mono font-semibold transition-colors"
          >
            Test Calibration in Simulation Mode
          </button>
        </div>
      )}

      {/* Calibration Failed Banner */}
      {calibrationStatus === 'failed' && calibrationError && (
        <div className="bg-red-500/15 border border-red-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3 text-red-300">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-mono text-red-200 block">CALIBRATION VALIDATION FAILED</strong>
              <p className="mt-0.5">{calibrationError}</p>
            </div>
          </div>
          <button
            onClick={startCalibration}
            disabled={!canStartCalibration}
            className="shrink-0 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-mono font-semibold"
          >
            Recalibrate
          </button>
        </div>
      )}

      {/* Calibration Successful Banner */}
      {calibrationStatus === 'success' && isCalibrated && (
        <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3 text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="flex items-center gap-2 font-mono font-bold text-emerald-300">
                <span>Baseline Calibration Successful</span>
                {baselineLocked && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40">
                    <Lock className="w-3 h-3" /> BASELINE LOCKED
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-emerald-100/90 font-mono">
                μ = {calibrationStats.mean.toFixed(2)} mV | σ = {calibrationStats.stdDev.toFixed(2)} mV | Upper (+5σ) = {calibrationStats.upperThreshold.toFixed(2)} mV | Lower (-5σ) = {calibrationStats.lowerThreshold.toFixed(2)} mV
              </p>
            </div>
          </div>
          <button
            onClick={handleStartExperimentClick}
            className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-mono font-semibold"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Start Experiment</span>
          </button>
        </div>
      )}

      {/* Live Countdown & Progress Display */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-6 shadow-lg space-y-4">
        {isCalibrating && (
          <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg px-4 py-2.5 text-xs text-cyan-200 font-mono flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Keep the plant undisturbed during the 5-minute calibration — do not apply any touch or external stimulus.</span>
          </div>
        )}

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-[#0d121e] border border-[#23324d] rounded-xl px-4 py-3 text-center min-w-[120px]">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Countdown</span>
              <span className="text-3xl font-bold font-mono text-cyan-400 flex items-center justify-center gap-1.5 mt-0.5">
                <Clock className="w-5 h-5" />
                {formatCountdown(isCalibrating ? calibrationCountdownSec : isCalibrated ? 0 : calibrationDurationSeconds)}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                CALIBRATION STATUS
              </span>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="text-xl font-bold font-mono text-slate-100">
                  {isCalibrating
                    ? `${calibrationProgress}% COLLECTING`
                    : isCalibrated
                    ? 'CALIBRATED & LOCKED'
                    : 'CALIBRATION REQUIRED'}
                </span>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border font-semibold ${qualityBadgeClass(
                    calibrationStats.signalQuality
                  )}`}
                >
                  Quality: {calibrationStats.signalQuality}
                </span>
              </div>
              <div className="text-xs font-mono text-slate-400 mt-1 flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  Live Filtered Signal:{' '}
                  <strong className="text-emerald-300">
                    {latestSample ? `${latestSample.filteredVoltage.toFixed(2)} mV` : 'Waiting...'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="text-left md:text-right font-mono text-xs text-slate-400 space-y-1">
            <div>
              Valid Samples:{' '}
              <span className="text-emerald-400 font-bold">
                {calibrationStats.collected.toLocaleString()}
              </span>{' '}
              / ~{calibrationStats.target.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500">
              Ignored: {calibrationStats.rejectedInvalidCount} invalid • {calibrationStats.inconsistentAdcCount} ADC/mV mismatch • {calibrationStats.leadsOffCount} leads-off • {calibrationStats.clippedCount} clipped (0/4095)
            </div>
          </div>
        </div>

        {/* Visual Progress Bar */}
        <div className="h-4 w-full bg-[#0d121e] rounded-full overflow-hidden border border-[#23324d] p-0.5">
          <div
            style={{ width: `${isCalibrating ? calibrationProgress : isCalibrated ? 100 : 0}%` }}
            className={`h-full rounded-full transition-all duration-200 ${
              isCalibrating
                ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                : isCalibrated
                ? 'bg-emerald-500'
                : 'bg-slate-700'
            }`}
          ></div>
        </div>
      </div>

      {/* Calculated Baseline Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Baseline Mean (μ)</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-emerald-400">
              {calibrationStats.collected > 0 || isCalibrated ? calibrationStats.mean.toFixed(2) : '—'}
            </span>
            {(calibrationStats.collected > 0 || isCalibrated) && (
              <span className="text-xs text-slate-400 font-mono ml-1">mV</span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {isCalibrated ? 'Locked measured mean' : isCalibrating ? 'Live running mean' : 'Pending 5-min calibration'}
          </span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Std Dev (σ)</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-cyan-400">
              {calibrationStats.collected > 1 || isCalibrated ? calibrationStats.stdDev.toFixed(2) : '—'}
            </span>
            {(calibrationStats.collected > 1 || isCalibrated) && (
              <span className="text-xs text-slate-400 font-mono ml-1">mV</span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {isCalibrated ? `SNR: ${calibrationStats.snrDb.toFixed(1)} dB` : 'Noise floor estimate'}
          </span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Upper Threshold (+5σ)</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-amber-400">
              {calibrationStats.collected > 1 || isCalibrated ? calibrationStats.upperThreshold.toFixed(2) : '—'}
            </span>
            {(calibrationStats.collected > 1 || isCalibrated) && (
              <span className="text-xs text-slate-400 font-mono ml-1">mV</span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">μ + 5σ bound</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[11px] font-mono text-slate-400 uppercase">Lower Threshold (-5σ)</span>
          <div className="my-2">
            <span className="text-2xl font-bold font-mono text-amber-400">
              {calibrationStats.collected > 1 || isCalibrated ? calibrationStats.lowerThreshold.toFixed(2) : '—'}
            </span>
            {(calibrationStats.collected > 1 || isCalibrated) && (
              <span className="text-xs text-slate-400 font-mono ml-1">mV</span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">μ - 5σ bound</span>
        </div>
      </div>

      {/* Saved Calibration History */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl overflow-hidden shadow-lg">
        <div className="p-4 border-b border-[#1e293b] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              SAVED CALIBRATION HISTORY
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {calibrationHistory.length} Record{calibrationHistory.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="bg-[#0d121e] border-b border-[#1e293b] text-slate-400 text-[10px] uppercase">
                <th className="py-2.5 px-4">Date &amp; Time</th>
                <th className="py-2.5 px-4">Specimen</th>
                <th className="py-2.5 px-4">Mode</th>
                <th className="py-2.5 px-4">Duration</th>
                <th className="py-2.5 px-4">Valid Samples</th>
                <th className="py-2.5 px-4">Mean (μ)</th>
                <th className="py-2.5 px-4">Std Dev (σ)</th>
                <th className="py-2.5 px-4">Thresholds (±5σ)</th>
                <th className="py-2.5 px-4">Quality</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#151c2e] text-slate-300">
              {calibrationHistory.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 italic">
                    No 5-minute calibration records saved yet. Run automatic calibration above to record the plant&apos;s baseline.
                  </td>
                </tr>
              ) : (
                calibrationHistory.map((cal) => (
                  <tr key={cal.id} className="hover:bg-[#151c2e]">
                    <td className="py-2.5 px-4 text-slate-300">
                      {new Date(cal.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-100">{cal.plantName || 'ZZ Plant Specimen #1'}</div>
                      <div className="text-[10px] text-slate-500">{cal.plantId || 'prof-zz-01'}</div>
                    </td>
                    <td className="py-2.5 px-4 uppercase text-cyan-300">
                      {cal.operatingMode || 'simulation'}
                    </td>
                    <td className="py-2.5 px-4">{Math.round(cal.durationSeconds)}s</td>
                    <td className="py-2.5 px-4 text-emerald-400 font-bold">
                      {cal.sampleCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4">{cal.meanVoltage.toFixed(2)} mV</td>
                    <td className="py-2.5 px-4">{cal.stdDev.toFixed(2)} mV</td>
                    <td className="py-2.5 px-4 text-amber-300">
                      [{cal.lowerThreshold.toFixed(1)}, {cal.upperThreshold.toFixed(1)}] mV
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`text-[10px] uppercase px-2 py-0.5 rounded border font-semibold ${qualityBadgeClass(
                          cal.signalQuality
                        )}`}
                      >
                        {cal.signalQuality || 'good'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
