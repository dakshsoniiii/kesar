import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { PlantEvent, EventSeverity } from '../../types';
import {
  Bell,
  Search,
  CheckCircle2,
  Trash2,
  Download,
  AlertTriangle,
  Info,
  Clock,
  ShieldAlert,
  Filter,
  Check,
} from 'lucide-react';

export const EventCenterPage: React.FC = () => {
  const {
    events,
    acknowledgeEvent,
    deleteEvent,
    clearEvents,
    activeProfile,
  } = useSystem();

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('all');

  const filteredEvents = events.filter((e) => {
    const matchesSearch =
      e.stimulusType.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (e.plantName && e.plantName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      e.id.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesSeverity = severityFilter === 'all' || e.severity === severityFilter;
    return matchesSearch && matchesSeverity;
  });

  const getSeverityBadge = (severity: EventSeverity) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'warning':
        return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'informational':
        return 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30';
      default:
        return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              EVENT DETECTION & ALERT CENTER
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Confirmed plant bio-electrical transient spikes validated by 5σ thresholding, duration gating, and refractory lockout.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 font-mono text-xs">
          <a
            href="/api/export/csv"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
          <button
            onClick={clearEvents}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Event Log</span>
          </button>
        </div>
      </div>

      {/* Scientific Integrity Warning */}
      <div className="bg-[#0d121e] border border-amber-500/30 rounded-xl p-4 flex items-start gap-3 text-amber-300 text-xs">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-amber-200">Physiological Interpretation Caution: </strong>
          A confirmed electrical depolarization spike indicates cellular ion channel excitation resulting from mechanical, thermal, or wounding stimulus. It must not be equated with a definitive agronomic diagnosis of drought, disease, or nutrient deficiency without supplementary physiological validation.
        </p>
      </div>

      {/* Search and Filters Bar */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 font-mono text-xs">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search events by stimulus, specimen, or event ID..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full bg-[#0d121e] border border-[#1e293b] rounded-lg pl-9 pr-4 py-2 text-slate-200 placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Severity Filter */}
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={severityFilter}
            onChange={e => setSeverityFilter(e.target.value)}
            className="bg-[#0d121e] border border-[#1e293b] rounded-lg px-3 py-2 text-slate-200 text-xs"
          >
            <option value="all">All Severities</option>
            <option value="informational">Informational</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      {/* Event List Table */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="bg-[#0d121e] border-b border-[#1e293b] text-slate-400 text-[10px] uppercase">
                <th className="py-3 px-4">Event ID</th>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Stimulus Type</th>
                <th className="py-3 px-4">Peak Voltage</th>
                <th className="py-3 px-4">Peak Deviation</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Latency</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#151c2e] text-slate-300">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 italic">
                    No confirmed events found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((evt) => (
                  <tr
                    key={evt.id}
                    className={`transition-colors hover:bg-[#151c2e] ${
                      !evt.acknowledged ? 'bg-emerald-500/5' : ''
                    }`}
                  >
                    <td className="py-3 px-4 text-slate-400 font-medium">{evt.id}</td>
                    <td className="py-3 px-4 text-slate-300">
                      {new Date(evt.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-100 uppercase">
                        {evt.stimulusType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-cyan-400 font-bold">
                      {evt.peakVoltage.toFixed(1)} mV
                    </td>
                    <td className="py-3 px-4 text-amber-400 font-bold">
                      +{evt.peakDeviation.toFixed(1)} mV
                    </td>
                    <td className="py-3 px-4 text-slate-300">{evt.durationMs} ms</td>
                    <td className="py-3 px-4 text-emerald-400">{evt.detectionLatencyMs} ms</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${getSeverityBadge(
                          evt.severity
                        )}`}
                      >
                        {evt.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      {!evt.acknowledged && (
                        <button
                          onClick={() => acknowledgeEvent(evt.id)}
                          className="p-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 transition-colors"
                          title="Acknowledge Alert"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => deleteEvent(evt.id)}
                        className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        title="Delete Event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
