// ==========================================
// HPI - High Performance Real-Time Oscilloscope Canvas
// Dual-trace rendering (Raw ADC vs Filtered Bio-Signal),
// Dynamic 5-sigma threshold lines, baseline marker,
// interactive crosshair cursor, zoom & timebase scaling.
// ==========================================

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { SignalRingBuffer } from '../../services/dataStorage/ringBuffer';
import { SignalSample } from '../../types';

interface OscilloscopeCanvasProps {
  ringBuffer: SignalRingBuffer;
  timeWindowSeconds: number; // 1, 5, 10, 30, 60
  voltageZoom: number;       // 1.0 = normal, 2.0 = 2x zoom, etc.
  showRaw: boolean;
  showFiltered: boolean;
  showThresholds: boolean;
  showGrid: boolean;
  isPaused: boolean;
  isFrozen: boolean;
}

export const OscilloscopeCanvas: React.FC<OscilloscopeCanvasProps> = ({
  ringBuffer,
  timeWindowSeconds,
  voltageZoom,
  showRaw,
  showFiltered,
  showThresholds,
  showGrid,
  isPaused,
  isFrozen,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Frozen snapshot buffer when freeze is toggled
  const frozenSamplesRef = useRef<SignalSample[]>([]);

  // Interactive Cursor Readout
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [cursorReadout, setCursorReadout] = useState<{
    timeRelMs: number;
    voltageMv: number;
    rawVoltageMv: number;
    adcCount: number;
  } | null>(null);

  // Render loop using requestAnimationFrame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animFrameId: number;

    const render = () => {
      // Handle high-DPI retina displays
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = rect.width;
      const height = rect.height;

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background - deep scientific oscilloscope screen
      ctx.fillStyle = '#070b12';
      ctx.fillRect(0, 0, width, height);

      // Samples to draw
      let samples: SignalSample[];
      if (isFrozen) {
        if (frozenSamplesRef.current.length === 0) {
          frozenSamplesRef.current = ringBuffer.getWindowSeconds(timeWindowSeconds);
        }
        samples = frozenSamplesRef.current;
      } else {
        frozenSamplesRef.current = [];
        samples = ringBuffer.getWindowSeconds(timeWindowSeconds);
      }

      // Latest baseline and threshold parameters
      const latest = samples.length > 0 ? samples[samples.length - 1] : ringBuffer.getLatest();
      const hasCalibratedBounds = Boolean(latest && latest.upperThreshold > latest.lowerThreshold);
      const baselineMv = latest ? latest.baselineVoltage : 1650;
      const upperThreshMv = latest ? latest.upperThreshold : baselineMv;
      const lowerThreshMv = latest ? latest.lowerThreshold : baselineMv;

      // Coordinate transformation:
      // Center baseline at canvas height / 2.
      // Normal scale: +-800 mV span across height. Zoom expands around baseline.
      const visibleSpanMv = 1200 / voltageZoom; // in mV
      const mvToY = (v: number) => {
        const delta = v - baselineMv;
        const normalized = delta / (visibleSpanMv / 2);
        return (height / 2) - (normalized * (height / 2));
      };

      // 1. Draw Grid
      if (showGrid) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#141d2e';

        // Vertical time divisions (10 divisions)
        const timeDivs = 10;
        for (let i = 0; i <= timeDivs; i++) {
          const x = (i / timeDivs) * width;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();

          // Time labels
          ctx.fillStyle = '#334155';
          ctx.font = '10px JetBrains Mono, monospace';
          const tSec = ((i - timeDivs) * (timeWindowSeconds / timeDivs)).toFixed(1);
          ctx.fillText(`${tSec}s`, x + 3, height - 6);
        }

        // Horizontal voltage divisions (8 divisions)
        const voltDivs = 8;
        for (let i = 0; i <= voltDivs; i++) {
          const y = (i / voltDivs) * height;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();

          // Voltage labels
          const vAtY = baselineMv + ((height / 2 - y) / (height / 2)) * (visibleSpanMv / 2);
          ctx.fillStyle = '#334155';
          ctx.font = '9px JetBrains Mono, monospace';
          ctx.fillText(`${Math.round(vAtY)}mV`, 4, y - 3);
        }

        // Center crosshair axis
        ctx.strokeStyle = '#1e293b';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 2. Baseline Indicator Line
      const baselineY = mvToY(baselineMv);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, baselineY);
      ctx.lineTo(width, baselineY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#10b981';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillText(
        hasCalibratedBounds ? `LOCKED BASELINE: ${baselineMv.toFixed(1)} mV` : `LIVE SIGNAL CENTER: ${baselineMv.toFixed(1)} mV`,
        width - 195,
        baselineY - 5
      );

      // 3. Dynamic Threshold Lines (+5σ and -5σ)
      if (showThresholds && hasCalibratedBounds) {
        const upperY = mvToY(upperThreshMv);
        const lowerY = mvToY(lowerThreshMv);

        ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)'; // Amber
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);

        // Upper threshold
        ctx.beginPath();
        ctx.moveTo(0, upperY);
        ctx.lineTo(width, upperY);
        ctx.stroke();

        // Lower threshold
        ctx.beginPath();
        ctx.moveTo(0, lowerY);
        ctx.lineTo(width, lowerY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#f59e0b';
        ctx.font = '9px JetBrains Mono, monospace';
        ctx.fillText(`+5σ THRESHOLD (${upperThreshMv.toFixed(1)} mV)`, width - 190, upperY - 4);
        ctx.fillText(`-5σ THRESHOLD (${lowerThreshMv.toFixed(1)} mV)`, width - 190, lowerY + 12);
      }

      // 4. Draw Waveforms
      const n = samples.length;
      if (n >= 2) {
        const xStep = width / (n - 1);

        // Trace A: Raw ADC Signal (pale blue-cyan, thinner)
        if (showRaw) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'; // Sky blue
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let i = 0; i < n; i++) {
            const x = i * xStep;
            const y = mvToY(samples[i].rawVoltage);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Trace B: Filtered Bio-Signal (bright emerald green with subtle glow)
        if (showFiltered) {
          ctx.strokeStyle = '#10b981'; // Emerald
          ctx.lineWidth = 2.0;
          ctx.shadowColor = 'rgba(16, 185, 129, 0.4)';
          ctx.shadowBlur = 6;
          ctx.beginPath();

          for (let i = 0; i < n; i++) {
            const x = i * xStep;
            const y = mvToY(samples[i].filteredVoltage);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.shadowBlur = 0; // Reset shadow

          // Highlight Event Transient Spikes with Red/Amber Glow Marker
          for (let i = 0; i < n; i++) {
            if (samples[i].isEvent) {
              const x = i * xStep;
              const y = mvToY(samples[i].filteredVoltage);
              ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
              ctx.beginPath();
              ctx.arc(x, y, 3, 0, 2 * Math.PI);
              ctx.fill();
            }
          }
        }
      }

      // 5. Interactive Cursor Crosshair & Tooltip
      if (cursorPos && n >= 2) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);

        // Vertical crosshair
        ctx.beginPath();
        ctx.moveTo(cursorPos.x, 0);
        ctx.lineTo(cursorPos.x, height);
        ctx.stroke();

        // Horizontal crosshair
        ctx.beginPath();
        ctx.moveTo(0, cursorPos.y);
        ctx.lineTo(width, cursorPos.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Find nearest sample
        const sampleIdx = Math.max(0, Math.min(n - 1, Math.round((cursorPos.x / width) * (n - 1))));
        const hovered = samples[sampleIdx];
        if (hovered) {
          const x = sampleIdx * (width / (n - 1));
          const y = mvToY(hovered.filteredVoltage);

          // Dot on signal
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, 2 * Math.PI);
          ctx.fill();

          // Tooltip box
          const tooltipText = `${hovered.filteredVoltage.toFixed(1)} mV | Raw: ${hovered.rawVoltage.toFixed(1)} mV | ADC: ${hovered.rawAdc}`;
          ctx.font = '10px JetBrains Mono, monospace';
          const textWidth = ctx.measureText(tooltipText).width;
          const boxX = Math.min(width - textWidth - 20, Math.max(10, cursorPos.x + 10));
          const boxY = Math.max(25, cursorPos.y - 15);

          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1;
          ctx.fillRect(boxX - 5, boxY - 14, textWidth + 10, 20);
          ctx.strokeRect(boxX - 5, boxY - 14, textWidth + 10, 20);

          ctx.fillStyle = '#f8fafc';
          ctx.fillText(tooltipText, boxX, boxY);
        }
      }

      // Watermark / Mode Indicator in corner
      ctx.fillStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.fillText(
        `TIMEBASE: ${timeWindowSeconds}s | 200 Hz | ZOOM: ${voltageZoom.toFixed(1)}x ${isFrozen ? '[FROZEN]' : isPaused ? '[PAUSED]' : '[LIVE]'}`,
        12,
        20
      );

      ctx.restore();

      if (!isPaused && !isFrozen) {
        animFrameId = requestAnimationFrame(render);
      }
    };

    animFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameId);
  }, [
    ringBuffer,
    timeWindowSeconds,
    voltageZoom,
    showRaw,
    showFiltered,
    showThresholds,
    showGrid,
    isPaused,
    isFrozen,
    cursorPos,
  ]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setCursorPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleMouseLeave = () => {
    setCursorPos(null);
    setCursorReadout(null);
  };

  return (
    <div ref={containerRef} className="w-full h-full relative rounded-lg overflow-hidden border border-[#1e293b] bg-[#070b12]">
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="w-full h-full block cursor-crosshair"
      />
    </div>
  );
};
