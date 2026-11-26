import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import {
  DIAGNOSTIC_PROTOCOL_STAGES,
  DIAGNOSTIC_TOTAL_DURATION_SEC,
  DiagnosticStageId,
  DiagnosticStageSample,
  DiagnosticComparisonReport,
  analyzeDiagnosticComparison,
  buildComparisonSummaryCsv,
  buildDiagnosticSamplesCsv,
} from '../../services/signalProcessing/diagnosticComparison';
import {
  Activity,
  Play,
  Square,
  Download,
  AlertTriangle,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Zap,
} from 'lucide-react';

function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getStageForElapsedSec(elapsedSec: number): {
  index: number;
  stageElapsedMs: number;
  stageRemainingSec: number;
} {
  let cumulative = 0;
  for (let i = 0; i < DIAGNOSTIC_PROTOCOL_STAGES.length; i++) {
    const dur = DIAGNOSTIC_PROTOCOL_STAGES[i].durationSeconds;
    if (elapsedSec < cumulative + dur) {
      return {
        index: i,
        stageElapsedMs: (elapsedSec - cumulative) * 1000,
        stageRemainingSec: Math.max(0, Math.ceil(cumulative + dur - elapsedSec)),
      };
    }
    cumulative += dur;
  }
  const lastIdx = DIAGNOSTIC_PROTOCOL_STAGES.length - 1;
  return {
    index: lastIdx,
    stageElapsedMs: DIAGNOSTIC_PROTOCOL_STAGES[lastIdx].durationSeconds * 1000,
    stageRemainingSec: 0,
  };
}

export const DiagnosticComparisonPanel: React.FC = () => {
  const {
    mode,
    serialConnected,
    hardwareDiagnostics,
    activeProfile,
    latestSample,
    subscribeSamples,
  } = useSystem();

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [stageRemainingSec, setStageRemainingSec] = useState<number>(
    DIAGNOSTIC_PROTOCOL_STAGES[0].durationSeconds
  );
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(0);
  const [recordedCount, setRecordedCount] = useState<number>(0);
  const [report, setReport] = useState<DiagnosticComparisonReport | null>(null);
  const [recordedSamples, setRecordedSamples] = useState<DiagnosticStageSample[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recordingRef = useRef<boolean>(false);
  const startWallMsRef = useRef<number>(0);
  const samplesRef = useRef<DiagnosticStageSample[]>([]);
  const recordingModeRef = useRef(mode);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopAndAnalyze = useCallback(() => {
    recordingRef.current = false;
    setIsRecording(false);
    const captured = [...samplesRef.current];
    setRecordedSamples(captured);
    if (captured.length === 0) {
      setErrorMsg('No samples were recorded. Verify sensor streaming before starting the protocol.');
      return;
    }
    const analysis = analyzeDiagnosticComparison(captured, {
      operatingMode: recordingModeRef.current,
      plantId: activeProfile?.id || 'prof-zz-01',
      plantName: activeProfile?.name || 'ZZ Plant Specimen #1',
    });
    setReport(analysis);
  }, [activeProfile]);

  const startDiagnosticProtocol = () => {
    setErrorMsg(null);
    if (mode === 'hardware' && (!serialConnected || !hardwareDiagnostics.validSamplesReceiving)) {
      setErrorMsg(
        'Real Hardware mode selected, but no valid ESP32 ADC samples are arriving. Connect ESP32 on Live Hardware (Serial) first.'
      );
      return;
    }

    samplesRef.current = [];
    setRecordedSamples([]);
    setReport(null);
    setRecordedCount(0);
    setActiveStageIdx(0);
    setTotalElapsedSec(0);
    setStageRemainingSec(DIAGNOSTIC_PROTOCOL_STAGES[0].durationSeconds);
    recordingModeRef.current = mode;
    startWallMsRef.current = Date.now();
    recordingRef.current = true;
    setIsRecording(true);
  };

  // Subscribe to all 200 Hz incoming samples while protocol is recording (never alters DSP baseline)
  useEffect(() => {
    if (!isRecording) return;

    const unbind = subscribeSamples((sample) => {
      if (!recordingRef.current) return;
      const elapsedMs = Date.now() - startWallMsRef.current;
      const elapsedSec = elapsedMs / 1000;
      if (elapsedSec >= DIAGNOSTIC_TOTAL_DURATION_SEC) return;

      const { index, stageElapsedMs } = getStageForElapsedSec(elapsedSec);
      const stageCfg = DIAGNOSTIC_PROTOCOL_STAGES[index];

      samplesRef.current.push({
        timestampMs: sample.timestamp,
        elapsedMs,
        stageElapsedMs,
        stage: stageCfg.id,
        rawAdc: sample.rawAdc,
        rawVoltageMv: sample.rawVoltage,
        filteredVoltageMv: sample.filteredVoltage,
        leadsOff: sample.leadsOff,
      });
    });

    return () => unbind();
  }, [isRecording, subscribeSamples]);

  // Protocol stage timer (200 ms tick)
  useEffect(() => {
    if (!isRecording) return;

    const timer = setInterval(() => {
      if (!recordingRef.current) return;
      const elapsedMs = Date.now() - startWallMsRef.current;
      const elapsedSec = elapsedMs / 1000;

      if (elapsedSec >= DIAGNOSTIC_TOTAL_DURATION_SEC) {
        clearInterval(timer);
        setTotalElapsedSec(DIAGNOSTIC_TOTAL_DURATION_SEC);
        setStageRemainingSec(0);
        stopAndAnalyze();
        return;
      }

      const { index, stageRemainingSec: rem } = getStageForElapsedSec(elapsedSec);
      setActiveStageIdx(index);
      setStageRemainingSec(rem);
      setTotalElapsedSec(Math.floor(elapsedSec));
      setRecordedCount(samplesRef.current.length);
    }, 200);

    return () => clearInterval(timer);
  }, [isRecording, stopAndAnalyze]);

  // Dual-Trace Chart: Display Raw ADC Voltage and Filtered Signal together
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const samples = isRecording ? samplesRef.current : recordedSamples;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(300, rect.width);
    const height = Math.max(180, rect.height);
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, width, height);

    const totalMs = DIAGNOSTIC_TOTAL_DURATION_SEC * 1000;
    // Draw stage shaded regions
    const stageColors: Record<DiagnosticStageId, string> = {
      baseline: 'rgba(16, 185, 129, 0.06)',
      hand_touch: 'rgba(245, 158, 11, 0.14)',
      recovery_1: 'rgba(56, 189, 248, 0.05)',
      mechanical_pen: 'rgba(168, 85, 247, 0.14)',
      recovery_2: 'rgba(56, 189, 248, 0.05)',
    };

    let cumSec = 0;
    for (const st of DIAGNOSTIC_PROTOCOL_STAGES) {
      const x1 = (cumSec / DIAGNOSTIC_TOTAL_DURATION_SEC) * width;
      const w = (st.durationSeconds / DIAGNOSTIC_TOTAL_DURATION_SEC) * width;
      ctx.fillStyle = stageColors[st.id];
      ctx.fillRect(x1, 0, w, height);
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(x1, 0);
      ctx.lineTo(x1, height);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '9px JetBrains Mono, monospace';
      ctx.fillText(st.label.split(' ')[0].toUpperCase(), x1 + 4, 12);
      cumSec += st.durationSeconds;
    }

    if (samples.length >= 2) {
      // Downsample evenly to max ~1200 points for smooth canvas rendering
      const step = Math.max(1, Math.floor(samples.length / 1200));
      let minMv = Infinity;
      let maxMv = -Infinity;
      for (let i = 0; i < samples.length; i += step) {
        const s = samples[i];
        if (s.rawVoltageMv < minMv) minMv = s.rawVoltageMv;
        if (s.rawVoltageMv > maxMv) maxMv = s.rawVoltageMv;
        if (s.filteredVoltageMv < minMv) minMv = s.filteredVoltageMv;
        if (s.filteredVoltageMv > maxMv) maxMv = s.filteredVoltageMv;
      }
      const pad = Math.max(15, (maxMv - minMv) * 0.15);
      const yMin = minMv - pad;
      const yMax = maxMv + pad;
      const yRange = Math.max(1, yMax - yMin);
      const toX = (ms: number) => Math.min(width, Math.max(0, (ms / totalMs) * width));
      const toY = (mv: number) => height - 18 - ((mv - yMin) / yRange) * (height - 36);

      // Raw ADC trace (Sky Blue)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < samples.length; i += step) {
        const s = samples[i];
        const x = toX(s.elapsedMs);
        const y = toY(s.rawVoltageMv);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Filtered Signal trace (Emerald)
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < samples.length; i += step) {
        const s = samples[i];
        const x = toX(s.elapsedMs);
        const y = toY(s.filteredVoltageMv);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillText(`Range: ${minMv.toFixed(1)} – ${maxMv.toFixed(1)} mV`, 8, height - 6);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillText(
        'Start the 5-stage diagnostic comparison to record Raw ADC + Filtered Signal side-by-side.',
        14,
        height / 2
      );
    }

    ctx.restore();
  }, [isRecording, totalElapsedSec, recordedSamples]);

  const currentStage = DIAGNOSTIC_PROTOCOL_STAGES[activeStageIdx];
  const progressPct = Math.min(
    100,
    Math.round((totalElapsedSec / DIAGNOSTIC_TOTAL_DURATION_SEC) * 100)
  );

  return (
    <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1e293b] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            <h2 className="text-base font-bold font-mono text-slate-100">
              DIAGNOSTIC EXPERIMENT COMPARISON (HAND TOUCH vs MECHANICAL PEN)
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
              NO FLAME / NO ARTIFICIAL GAIN
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            5-stage timed comparison (30s Untouched → 10s Hand Touch → 60s Recovery → 10s Pen Contact → 60s Recovery). Preserves raw hardware readings without changing baseline or thresholds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {isRecording ? (
            <button
              onClick={stopAndAnalyze}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-semibold transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop &amp; Analyze Now</span>
            </button>
          ) : (
            <button
              onClick={startDiagnosticProtocol}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow-[0_0_12px_rgba(6,182,212,0.3)] transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start 5-Stage Diagnostic (02:50)</span>
            </button>
          )}

          {report && (
            <>
              <button
                onClick={() =>
                  downloadCsvFile(
                    `hpi_diagnostic_comparison_summary_${report.id}.csv`,
                    buildComparisonSummaryCsv(report)
                  )
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Comparison CSV</span>
              </button>
              <button
                onClick={() =>
                  downloadCsvFile(
                    `hpi_diagnostic_samples_${report.id}.csv`,
                    buildDiagnosticSamplesCsv(report, recordedSamples)
                  )
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Raw + Filtered CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-500/15 border border-red-500/40 rounded-lg p-3 text-xs text-red-200 flex items-center gap-2 font-mono">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 5-Stage Timeline Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 font-mono text-xs">
        {DIAGNOSTIC_PROTOCOL_STAGES.map((st, idx) => {
          const isCurrent = isRecording && activeStageIdx === idx;
          const isDone = (isRecording && activeStageIdx > idx) || (!isRecording && report !== null);
          return (
            <div
              key={st.id}
              className={`rounded-lg border p-3 space-y-1 transition-all ${
                isCurrent
                  ? 'bg-cyan-500/15 border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                  : isDone
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-[#0d121e] border-[#1e293b]'
              }`}
            >
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-slate-400">STAGE {st.order}</span>
                <span className="text-cyan-300 font-bold">{st.durationSeconds}s</span>
              </div>
              <div className="font-bold text-slate-100 leading-tight">{st.label}</div>
              {st.artifactNotice && (
                <div className="text-[9px] text-amber-300">Artifact Caution</div>
              )}
              {isCurrent && (
                <div className="text-[11px] text-cyan-300 font-bold flex items-center gap-1 pt-0.5">
                  <Clock className="w-3 h-3" /> {stageRemainingSec}s left
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Live Recording Instruction & Raw+Filtered Readout */}
      {isRecording && (
        <div className="bg-[#0d121e] border border-cyan-500/40 rounded-lg p-4 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-xs">
            <span className="text-cyan-300 font-bold">
              ACTIVE: Stage {currentStage.order}/5 — {currentStage.label} ({stageRemainingSec}s remaining)
            </span>
            <span className="text-slate-300">
              Samples: <strong>{recordedCount.toLocaleString()}</strong> • Raw ADC:{' '}
              <strong className="text-sky-400">{latestSample?.rawAdc ?? '—'}</strong> ({latestSample ? latestSample.rawVoltage.toFixed(1) : '—'} mV) • Filtered:{' '}
              <strong className="text-emerald-400">{latestSample ? latestSample.filteredVoltage.toFixed(1) : '—'} mV</strong>
            </span>
          </div>
          <p className="text-xs text-slate-200">{currentStage.instruction}</p>
          <div className="h-2.5 w-full bg-[#070b12] rounded-full overflow-hidden border border-[#1e293b]">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-200"
            />
          </div>
        </div>
      )}

      {/* Dual-Trace Chart: Raw ADC Voltage + Filtered Signal Together */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>DUAL-TRACE COMPARISON (RAW ADC vs FILTERED BIO-SIGNAL)</span>
          <span className="flex items-center gap-3">
            <span className="text-sky-400">● Raw ADC Voltage (mV)</span>
            <span className="text-emerald-400">● Filtered Signal (mV)</span>
          </span>
        </div>
        <div className="h-56 w-full rounded-lg overflow-hidden border border-[#1e293b] bg-[#070b12]">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>
      </div>

      {/* Diagnostic Comparison Findings & Hand vs Pen Table */}
      {report && (
        <div className="space-y-4">
          {!report.baselineValid && (
            <div className="bg-red-500/15 border border-red-500/40 rounded-xl p-4 space-y-1.5 text-xs text-red-100">
              <div className="flex items-center gap-2 font-mono font-bold text-red-300">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>INVALID BASELINE — REAL PLANT CALIBRATION &amp; BIOLOGICAL ANALYSIS BLOCKED</span>
              </div>
              <p className="text-[11px] text-red-200">
                Reason: {report.baselineInvalidReason || 'Baseline failed ADC/leads-off integrity checks'}. Saturated (0 / 4095) and ADC/mV-inconsistent samples were excluded from biological metrics and raw readings remain preserved in the CSV export.
              </p>
              <p className="text-[10px] font-mono text-amber-300">
                Two-electrode hardware mode is NOT electrically validated. Do not calibrate on a real plant until AD8232 OUTPUT bias (~1650 mV) and ADC diagnostics are valid.
              </p>
            </div>
          )}

          {/* Artifact & Interference Findings */}
          <div
            className={`rounded-xl border p-4 space-y-2 text-xs ${
              !report.baselineValid
                ? 'bg-red-500/10 border-red-500/30 text-red-100'
                : report.handVsPenComparison.likelyElectricalArtifact
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-100'
                : 'bg-[#0d121e] border-[#23324d] text-slate-200'
            }`}
          >
            <div className={`flex items-center gap-2 font-mono font-bold ${!report.baselineValid ? 'text-red-300' : 'text-amber-300'}`}>
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {!report.baselineValid
                  ? 'DIAGNOSTIC HARDWARE FAULT — BASELINE NOT VALIDATED'
                  : 'DIAGNOSTIC FINDING — HAND-TOUCH LABELED AS POSSIBLE ELECTRICAL ARTIFACT'}
              </span>
            </div>
            <p className="leading-relaxed">{report.handVsPenComparison.summaryFinding}</p>
            <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-300">
              {report.findings.map((f, idx) => (
                <li key={idx}>{f}</li>
              ))}
            </ul>
          </div>

          {/* Hand Touch vs Mechanical Pen Side-by-Side Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
            <div className="bg-[#0d121e] border border-amber-500/30 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-[#1e293b] pb-2">
                <span className="font-bold text-amber-300">HAND-TOUCH STIMULUS (10s)</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/30">
                  POSSIBLE ELECTRICAL ARTIFACT
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>Peak-to-Peak: <strong className="text-slate-100">{report.handVsPenComparison.handPeakToPeakMv.toFixed(2)} mV</strong></div>
                <div>Max Deviation: <strong className="text-slate-100">{report.handVsPenComparison.handMaxDeviationMv.toFixed(2)} mV</strong></div>
                <div>Mean Shift: <strong className="text-slate-100">{report.handVsPenComparison.handMeanShiftMv >= 0 ? '+' : ''}{report.handVsPenComparison.handMeanShiftMv.toFixed(2)} mV</strong></div>
                <div>Std Dev: <strong className="text-slate-100">{report.handVsPenComparison.handStdDevMv.toFixed(2)} mV</strong></div>
                <div>50/60 Hz Hum: <strong className="text-amber-300">{report.handVsPenComparison.handMainsHumMv.toFixed(2)} mV</strong></div>
                <div>Recovery Time: <strong className="text-cyan-300">{report.handVsPenComparison.handRecoveryTimeMs !== null ? `${report.handVsPenComparison.handRecoveryTimeMs} ms` : 'Not recovered (60s)'}</strong></div>
              </div>
            </div>

            <div className="bg-[#0d121e] border border-purple-500/30 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-[#1e293b] pb-2">
                <span className="font-bold text-purple-300">CONTROLLED PEN CONTACT (10s)</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-500/30">
                  MECHANICAL CONTROL
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>Peak-to-Peak: <strong className="text-slate-100">{report.handVsPenComparison.penPeakToPeakMv.toFixed(2)} mV</strong></div>
                <div>Max Deviation: <strong className="text-slate-100">{report.handVsPenComparison.penMaxDeviationMv.toFixed(2)} mV</strong></div>
                <div>Mean Shift: <strong className="text-slate-100">{report.handVsPenComparison.penMeanShiftMv >= 0 ? '+' : ''}{report.handVsPenComparison.penMeanShiftMv.toFixed(2)} mV</strong></div>
                <div>Std Dev: <strong className="text-slate-100">{report.handVsPenComparison.penStdDevMv.toFixed(2)} mV</strong></div>
                <div>50/60 Hz Hum: <strong className="text-purple-300">{report.handVsPenComparison.penMainsHumMv.toFixed(2)} mV</strong></div>
                <div>Recovery Time: <strong className="text-cyan-300">{report.handVsPenComparison.penRecoveryTimeMs !== null ? `${report.handVsPenComparison.penRecoveryTimeMs} ms` : 'Not recovered (60s)'}</strong></div>
              </div>
            </div>
          </div>

          {/* All 5 Stages Detailed Table */}
          <div className="overflow-x-auto border border-[#1e293b] rounded-lg">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="bg-[#0d121e] border-b border-[#1e293b] text-slate-400 text-[10px] uppercase">
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3">Samples</th>
                  <th className="py-2.5 px-3">Raw ADC Min/Max</th>
                  <th className="py-2.5 px-3">Peak-to-Peak</th>
                  <th className="py-2.5 px-3">Max Dev</th>
                  <th className="py-2.5 px-3">Mean Shift</th>
                  <th className="py-2.5 px-3">Std Dev</th>
                  <th className="py-2.5 px-3">50/60Hz Hum</th>
                  <th className="py-2.5 px-3">Recovery</th>
                  <th className="py-2.5 px-3">Diagnostic Label</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151c2e] text-slate-300">
                {report.stages.map(st => (
                  <tr key={st.stage} className="hover:bg-[#151c2e]">
                    <td className="py-2.5 px-3 font-semibold text-slate-100">{st.label}</td>
                    <td className="py-2.5 px-3">
                      <span className={st.validSampleCount === 0 ? 'text-red-400 font-bold' : 'text-slate-100'}>
                        {st.validSampleCount.toLocaleString()} / {st.sampleCount.toLocaleString()}
                      </span>
                      {(st.clippedCount > 0 || st.leadsOffCount > 0) && (
                        <span className="block text-[9px] text-slate-400">
                          0/4095: {st.clippedCount} • LO: {st.leadsOffPct}%
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-sky-300">
                      {st.rawAdcMin !== null ? `${st.rawAdcMin}–${st.rawAdcMax}` : '—'}
                    </td>
                    <td className="py-2.5 px-3">{st.peakToPeakMv.toFixed(2)} mV</td>
                    <td className="py-2.5 px-3 text-amber-300">{st.maxDeviationMv.toFixed(2)} mV</td>
                    <td className="py-2.5 px-3">
                      {st.meanShiftMv >= 0 ? '+' : ''}
                      {st.meanShiftMv.toFixed(2)} mV
                    </td>
                    <td className="py-2.5 px-3">{st.stdDevMv.toFixed(2)} mV</td>
                    <td className="py-2.5 px-3">{st.dominantMainsHumMv.toFixed(2)} mV</td>
                    <td className="py-2.5 px-3 text-cyan-300">
                      {st.stage === 'recovery_1' || st.stage === 'recovery_2'
                        ? st.recoveryTimeMs !== null
                          ? `${st.recoveryTimeMs} ms`
                          : 'Not recovered'
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      <span
                        className={
                          !st.stageValid ||
                          st.artifactClassification.includes('INVALID') ||
                          st.artifactClassification.includes('SATURATED') ||
                          st.artifactClassification.includes('DID NOT RECOVER')
                            ? 'text-red-400 font-semibold'
                            : st.artifactClassification.includes('ARTIFACT') ||
                              st.artifactClassification.includes('INTERFERENCE') ||
                              st.artifactClassification.includes('OFFSET') ||
                              st.artifactClassification.includes('UNEVALUATED')
                            ? 'text-amber-300 font-semibold'
                            : 'text-emerald-300'
                        }
                      >
                        {st.artifactClassification}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
