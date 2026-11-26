import React, { useState, useEffect, useRef } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { SignalScenario, ExperimentTrial } from '../../types';
import { DiagnosticComparisonPanel } from '../../components/experiments/DiagnosticComparisonPanel';
import {
  FlaskConical,
  Play,
  Square,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Lock,
  Sparkles,
  Zap,
  Scissors,
  Radio,
  Scale,
} from 'lucide-react';

interface ExperimentsPageProps {
  setActiveTab?: (tab: string) => void;
}

export const ExperimentsPage: React.FC<ExperimentsPageProps> = ({ setActiveTab }) => {
  const {
    mode,
    activeProfile,
    isCalibrated,
    baselineLocked,
    calibrationStats,
    isExperimentActive,
    experimentStartedAt,
    stimulusMarks,
    startExperiment,
    stopExperiment,
    markStimulus,
    events,
    triggerStimulus,
    resetPlant,
  } = useSystem();

  const [stimulusNotes, setStimulusNotes] = useState<string>('');
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const [currentTrial, setCurrentTrial] = useState<number>(0);
  const [totalTrials, setTotalTrials] = useState<number>(5);
  const [trialIntervalSec, setTrialIntervalSec] = useState<number>(4);
  const [scenario, setScenario] = useState<SignalScenario>('touch');
  const [trials, setTrials] = useState<ExperimentTrial[]>([]);

  const timerRef = useRef<any>(null);

  const startAutoTrials = () => {
    if (!isCalibrated) return;
    if (!isExperimentActive) startExperiment();
    setTrials([]);
    setCurrentTrial(0);
    setAutoRunning(true);
    if (mode === 'simulation') resetPlant();
  };

  const stopAutoTrials = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setAutoRunning(false);
  };

  useEffect(() => {
    if (!autoRunning) return;

    timerRef.current = setInterval(() => {
      setCurrentTrial(prev => {
        const next = prev + 1;
        if (next > totalTrials) {
          stopAutoTrials();
          return prev;
        }

        const now = Date.now();
        markStimulus(scenario, `Automated trial #${next}`);
        if (mode === 'simulation') {
          triggerStimulus(scenario);
        }

        const newTrial: ExperimentTrial = {
          trialNumber: next,
          stimulusType: scenario,
          stimulusTimestamp: now,
          amplitudeMv: 0,
          detected: false,
          falsePositive: false,
        };

        setTrials(curr => [...curr, newTrial]);
        return next;
      });
    }, trialIntervalSec * 1000);

    return () => clearInterval(timerRef.current);
  }, [autoRunning, totalTrials, trialIntervalSec, scenario, mode, markStimulus, triggerStimulus]);

  // Synchronize automated trial table with real correlated stimulusMarks
  const syncedTrials = trials.map(tr => {
    const match = stimulusMarks.find(
      m => m.stimulusType === tr.stimulusType && Math.abs(m.timestamp - tr.stimulusTimestamp) < 500
    );
    const matchedEvt = match?.correlatedEventId
      ? events.find(e => e.id === match.correlatedEventId)
      : undefined;
    return {
      ...tr,
      detected: Boolean(match?.correlatedEventId),
      detectionLatencyMs: match?.correlationLatencyMs,
      amplitudeMv: matchedEvt ? matchedEvt.peakDeviation : tr.amplitudeMv,
    };
  });

  const detectedMarks = stimulusMarks.filter(m => Boolean(m.correlatedEventId)).length;
  const correlationPct =
    stimulusMarks.length > 0 ? ((detectedMarks / stimulusMarks.length) * 100).toFixed(1) : '0.0';
  const avgLatency =
    detectedMarks > 0
      ? (
          stimulusMarks
            .filter(m => Boolean(m.correlatedEventId))
            .reduce((acc, m) => acc + (m.correlationLatencyMs || 0), 0) / detectedMarks
        ).toFixed(1)
      : '—';

  const stimulusButtons: {
    type: SignalScenario;
    label: string;
    icon: any;
    cls: string;
  }[] = [
    { type: 'touch', label: 'Hand / Touch (Artifact Caution)', icon: Sparkles, cls: 'bg-amber-600 hover:bg-amber-500' },
    { type: 'mechanical', label: 'Mechanical Pen Contact', icon: Zap, cls: 'bg-cyan-600 hover:bg-cyan-500' },
    { type: 'wounding', label: 'Wounding', icon: Scissors, cls: 'bg-red-600 hover:bg-red-500' },
    { type: 'environmental', label: 'Environmental', icon: Radio, cls: 'bg-purple-600 hover:bg-purple-500' },
  ];

  const handleMarkStimulus = (type: SignalScenario) => {
    markStimulus(type, stimulusNotes.trim() || undefined);
    setStimulusNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              EXPERIMENT MODE &amp; STIMULUS CORRELATION
            </h1>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#151c2e] text-cyan-300 border border-[#23324d] uppercase">
              {mode === 'hardware' ? 'Real Hardware' : 'Simulation'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Monitors <strong className="text-slate-200">{activeProfile?.name || 'ZZ Plant Specimen #1'}</strong> using the locked 5-minute baseline, marks stimuli, and correlates timestamps with confirmed 5σ events.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          {isExperimentActive ? (
            <button
              onClick={async () => {
                stopAutoTrials();
                await stopExperiment();
              }}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-semibold transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop &amp; Save Experiment</span>
            </button>
          ) : (
            <button
              onClick={startExperiment}
              disabled={!isCalibrated}
              className={`flex items-center gap-1.5 px-5 py-2.5 rounded-lg font-semibold transition-all ${
                isCalibrated
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Experiment</span>
            </button>
          )}
        </div>
      </div>

      {/* 5-Stage Diagnostic Experiment Comparison (30s Baseline -> 10s Hand -> 60s Rec -> 10s Pen -> 60s Rec) */}
      <DiagnosticComparisonPanel />

      {/* Prerequisite Gate: Calibration Required */}
      {!isCalibrated && (
        <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3 text-amber-200">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-mono text-amber-100 block">
                5-MINUTE BASELINE CALIBRATION REQUIRED BEFORE STARTING EXPERIMENT
              </strong>
              <p className="mt-0.5 text-amber-200/90">
                Stimulus/event detection is disabled until a 5-minute quiescent baseline calibration completes and passes signal validation in {mode === 'hardware' ? 'Real Hardware' : 'Simulation'} mode.
              </p>
            </div>
          </div>
          {setActiveTab && (
            <button
              onClick={() => setActiveTab('calibration')}
              className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-semibold"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Go to 5-Min Calibration</span>
            </button>
          )}
        </div>
      )}

      {/* Locked Baseline Summary Bar */}
      {isCalibrated && (
        <div className="bg-[#0d121e] border border-emerald-500/30 rounded-xl p-4 grid grid-cols-2 md:grid-cols-5 gap-3 font-mono text-xs">
          <div>
            <span className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
              <Lock className="w-3 h-3 text-emerald-400" /> Baseline Status
            </span>
            <span className="text-emerald-400 font-bold mt-0.5 block">
              {baselineLocked ? 'LOCKED' : 'READY'}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase block">Mean (μ)</span>
            <span className="text-slate-100 font-bold mt-0.5 block">{calibrationStats.mean.toFixed(2)} mV</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase block">Std Dev (σ)</span>
            <span className="text-cyan-400 font-bold mt-0.5 block">{calibrationStats.stdDev.toFixed(2)} mV</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase block">Upper (+5σ)</span>
            <span className="text-amber-400 font-bold mt-0.5 block">{calibrationStats.upperThreshold.toFixed(2)} mV</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase block">Lower (-5σ)</span>
            <span className="text-amber-400 font-bold mt-0.5 block">{calibrationStats.lowerThreshold.toFixed(2)} mV</span>
          </div>
        </div>
      )}

      {/* Mark Stimulus Panel (Live Manual Marking & Timestamp Correlation) */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
          <div>
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              MARK STIMULUS TYPE &amp; RECORD TIMESTAMP
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isExperimentActive
                ? `Experiment active since ${experimentStartedAt ? new Date(experimentStartedAt).toLocaleTimeString() : 'now'}. Click a stimulus button right as you stimulate the ZZ plant to correlate timestamps with detected 5σ events.`
                : 'Click "Start Experiment" above to unlock stimulus marking and real-time event correlation.'}
            </p>
          </div>
          <span
            className={`text-[10px] font-mono px-2.5 py-1 rounded-full font-bold ${
              isExperimentActive
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {isExperimentActive ? 'MONITORING ACTIVE' : 'STANDBY'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {stimulusButtons.map(btn => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.type}
                onClick={() => handleMarkStimulus(btn.type)}
                disabled={!isExperimentActive}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed ${btn.cls}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>Mark: {btn.label}</span>
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={stimulusNotes}
          onChange={e => setStimulusNotes(e.target.value)}
          disabled={!isExperimentActive}
          placeholder="Optional observation note before marking stimulus (e.g. gentle brush on upper leaflet)..."
          className="w-full bg-[#0d121e] border border-[#1e293b] rounded-lg px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 disabled:opacity-50"
        />
      </div>

      {/* Quantitative Summary Results */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono">
        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[10px] text-slate-400 uppercase">Marked Stimuli</span>
          <div className="my-2 text-2xl font-bold text-slate-100">{stimulusMarks.length}</div>
          <span className="text-[10px] text-slate-500">
            {isExperimentActive ? 'Recording timestamps' : 'Standby'}
          </span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[10px] text-slate-400 uppercase">Correlated Events</span>
          <div className="my-2 text-2xl font-bold text-emerald-400">{detectedMarks}</div>
          <span className="text-[10px] text-slate-400">Rate: {correlationPct}%</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[10px] text-slate-400 uppercase">Total Events Logged</span>
          <div className="my-2 text-2xl font-bold text-cyan-400">{events.length}</div>
          <span className="text-[10px] text-slate-400">Saved to local DB</span>
        </div>

        <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4">
          <span className="text-[10px] text-slate-400 uppercase">Mean Response Latency</span>
          <div className="my-2 text-2xl font-bold text-purple-400">
            {avgLatency === '—' ? '—' : `${avgLatency} ms`}
          </div>
          <span className="text-[10px] text-slate-500">Stimulus → 5σ detection</span>
        </div>
      </div>

      {/* Marked Stimulus & Event Correlation Log */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-[#1e293b] flex justify-between items-center text-xs font-mono">
          <span className="text-slate-300 font-semibold uppercase">
            STIMULUS TIMESTAMPS &amp; EVENT CORRELATION LOG
          </span>
          <span className="text-slate-500">{stimulusMarks.length} Marked</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="bg-[#0d121e] border-b border-[#1e293b] text-slate-400 text-[10px] uppercase">
                <th className="py-2.5 px-4">Stimulus Type</th>
                <th className="py-2.5 px-4">Marked Time</th>
                <th className="py-2.5 px-4">Mode</th>
                <th className="py-2.5 px-4">Correlated Event</th>
                <th className="py-2.5 px-4">Latency</th>
                <th className="py-2.5 px-4">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#151c2e] text-slate-300">
              {stimulusMarks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 italic">
                    No stimuli marked yet. Start an experiment and click a stimulus button above when applying a stimulus.
                  </td>
                </tr>
              ) : (
                stimulusMarks.map(mark => (
                  <tr key={mark.id} className="hover:bg-[#151c2e]">
                    <td className="py-2.5 px-4 uppercase font-bold text-slate-100">
                      {mark.stimulusType}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300">
                      {new Date(mark.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-4 uppercase text-cyan-300">{mark.operatingMode}</td>
                    <td className="py-2.5 px-4">
                      {mark.correlatedEventId ? (
                        <span className="text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {mark.correlatedEventId}
                        </span>
                      ) : (
                        <span className="text-slate-500 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" /> Waiting / No 5σ spike
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-amber-300">
                      {mark.correlationLatencyMs ? `${mark.correlationLatencyMs} ms` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-400">{mark.notes || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Optional Automated Multi-Trial Bench (Simulation / Repeatability) */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1e293b] pb-3">
          <div>
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-200 font-semibold">
              AUTOMATED REPEATABILITY BENCH (REQUIRES CALIBRATION)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Runs repeated scheduled stimulus marks and correlates them with real 5σ DSP detections.
            </p>
          </div>

          {autoRunning ? (
            <button
              onClick={stopAutoTrials}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-white font-mono text-xs font-semibold"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Auto Trials</span>
            </button>
          ) : (
            <button
              onClick={startAutoTrials}
              disabled={!isCalibrated}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run Automated Trials ({currentTrial}/{totalTrials})</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Stimulus Modality:</label>
            <select
              value={scenario}
              onChange={e => setScenario(e.target.value as SignalScenario)}
              disabled={autoRunning}
              className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200"
            >
              <option value="touch">Touch</option>
              <option value="mechanical">Mechanical Pen Contact</option>
              <option value="wounding">Wounding</option>
            </select>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Total Trials:</label>
            <input
              type="number"
              min="2"
              max="20"
              value={totalTrials}
              onChange={e => setTotalTrials(Math.max(2, parseInt(e.target.value, 10) || 5))}
              disabled={autoRunning}
              className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200"
            />
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Interval (seconds):</label>
            <input
              type="number"
              min="3"
              max="15"
              value={trialIntervalSec}
              onChange={e => setTrialIntervalSec(Math.max(3, parseInt(e.target.value, 10) || 4))}
              disabled={autoRunning}
              className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200"
            />
          </div>
        </div>

        {syncedTrials.length > 0 && (
          <div className="overflow-x-auto border border-[#1e293b] rounded-lg">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="bg-[#0d121e] border-b border-[#1e293b] text-slate-400 text-[10px] uppercase">
                  <th className="py-2 px-3">Trial</th>
                  <th className="py-2 px-3">Modality</th>
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">DSP Outcome</th>
                  <th className="py-2 px-3">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151c2e] text-slate-300">
                {syncedTrials.map(tr => (
                  <tr key={tr.trialNumber}>
                    <td className="py-2 px-3">#{tr.trialNumber}</td>
                    <td className="py-2 px-3 uppercase">{tr.stimulusType}</td>
                    <td className="py-2 px-3">{new Date(tr.stimulusTimestamp).toLocaleTimeString()}</td>
                    <td className="py-2 px-3">
                      {tr.detected ? (
                        <span className="text-emerald-400 font-bold">DETECTED</span>
                      ) : (
                        <span className="text-slate-500">PENDING / NONE</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-cyan-400">
                      {tr.detectionLatencyMs ? `${tr.detectionLatencyMs} ms` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
