import React from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { Compass, ChevronRight, ChevronLeft, X, Sparkles, ArrowUpRight } from 'lucide-react';

interface GuidedDemoDrawerProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const GuidedDemoDrawer: React.FC<GuidedDemoDrawerProps> = ({ activeTab, setActiveTab }) => {
  const {
    isDemoActive,
    currentDemoStep,
    totalDemoSteps,
    demoStepInfo,
    nextDemoStep,
    prevDemoStep,
    stopDemonstration,
  } = useSystem();

  if (!isDemoActive || !demoStepInfo) return null;

  const handleAction = () => {
    if (demoStepInfo.targetPage && activeTab !== demoStepInfo.targetPage) {
      setActiveTab(demoStepInfo.targetPage);
    }
    if (demoStepInfo.action) {
      demoStepInfo.action();
    }
  };

  const handleNavigateToTarget = () => {
    if (demoStepInfo.targetPage) {
      setActiveTab(demoStepInfo.targetPage);
    }
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[95%] max-w-4xl bg-[#111726]/95 backdrop-blur-md border border-purple-500/40 rounded-xl shadow-[0_10px_35px_rgba(0,0,0,0.8),0_0_20px_rgba(168,85,247,0.25)] p-4 text-slate-100 transition-all duration-300 animate-in fade-in slide-in-from-bottom-5">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        {/* Step Badge & Info */}
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40">
              <Compass className="w-3 h-3 text-purple-400" />
              EXAMINER DEMO — STEP {currentDemoStep} OF {totalDemoSteps}
            </span>
            <span className="text-xs font-semibold text-emerald-400 font-mono">
              {demoStepInfo.title}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {demoStepInfo.description}
          </p>
        </div>

        {/* Buttons & Actions */}
        <div className="flex items-center gap-2 self-end md:self-center shrink-0">
          {/* Target Page Jump if not already on it */}
          {demoStepInfo.targetPage && activeTab !== demoStepInfo.targetPage && (
            <button
              onClick={handleNavigateToTarget}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-colors"
            >
              <span>View Module</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400" />
            </button>
          )}

          {/* Contextual Action Button */}
          {demoStepInfo.actionLabel && (
            <button
              onClick={handleAction}
              className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-medium shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{demoStepInfo.actionLabel}</span>
            </button>
          )}

          {/* Prev Button */}
          <button
            onClick={prevDemoStep}
            disabled={currentDemoStep <= 1}
            className="p-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-300 disabled:opacity-40 disabled:hover:bg-slate-800/80 transition-colors"
            title="Previous Step"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Next Button */}
          <button
            onClick={() => {
              nextDemoStep();
              // Automatically switch to target page of next step
              const nextIndex = currentDemoStep; // 0-based index of next item
              // Handled by context
            }}
            className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-medium shadow-[0_0_12px_rgba(168,85,247,0.3)] transition-all"
          >
            <span>{currentDemoStep === totalDemoSteps ? 'Finish Tour' : 'Next'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          {/* Close Tour */}
          <button
            onClick={stopDemonstration}
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors ml-1"
            title="Exit Guided Tour"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
