import React from 'react';
import {
  LayoutDashboard,
  Activity,
  Zap,
  Sliders,
  Scale,
  Cpu,
  Terminal,
  Radio,
  Bell,
  BarChart3,
  Leaf,
  FlaskConical,
  Settings,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { useSystem } from '../../contexts/SystemContext';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isCollapsed,
  setIsCollapsed,
}) => {
  const { events, isCalibrating, virtualEsp32, serialConnected, detectedPorts, usbIssues } = useSystem();
  const unacknowledgedEvents = events.filter(e => !e.acknowledged).length;
  const usbPortsDetected = detectedPorts.filter(p => p.isUsbSerial).length;

  const navItems = [
    { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard, badge: null },
    { id: 'oscilloscope', label: 'Digital Oscilloscope', icon: Activity, badge: '200Hz' },
    { id: 'simulator', label: 'Signal Simulator', icon: Zap, badge: null },
    { id: 'dsp-lab', label: 'Signal Processing Lab', icon: Sliders, badge: null },
    { id: 'calibration', label: 'Calibration Center', icon: Scale, badge: isCalibrating ? 'CAL' : null },
    { id: 'hardware-twin', label: 'Hardware Digital Twin', icon: Cpu, badge: '2D/3D' },
    { id: 'virtual-esp32', label: 'Virtual ESP32 DevKit', icon: Terminal, badge: virtualEsp32.status === 'running' ? 'ON' : 'OFF' },
    {
      id: 'connection',
      label: 'Live Hardware (Serial)',
      icon: Radio,
      badge: serialConnected
        ? 'LIVE'
        : usbPortsDetected > 0
        ? `${usbPortsDetected} USB`
        : usbIssues.length > 0
        ? 'DRIVER'
        : null,
    },
    { id: 'events', label: 'Event Detection & Alerts', icon: Bell, badge: unacknowledgedEvents > 0 ? `${unacknowledgedEvents}` : null },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3, badge: null },
    { id: 'profiles', label: 'Plant Profiles', icon: Leaf, badge: null },
    { id: 'experiments', label: 'Experiment Laboratory', icon: FlaskConical, badge: null },
    { id: 'settings', label: 'System Settings', icon: Settings, badge: null },
  ];

  return (
    <aside
      className={`bg-[#0d121e] border-r border-[#1e293b] flex flex-col justify-between transition-all duration-300 z-30 select-none ${
        isCollapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Top Nav Section */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
        <div className="flex items-center justify-between px-2 mb-2">
          {!isCollapsed && (
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              INSTRUMENTATION
            </span>
          )}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-[#1a233a] ml-auto transition-colors"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group relative ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#151c2e] border border-transparent'
              }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-transform ${
                  isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-300'
                }`}
              />

              {!isCollapsed && (
                <span className="truncate tracking-wide text-left flex-1">{item.label}</span>
              )}

              {item.badge && !isCollapsed && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                    item.id === 'events' && unacknowledgedEvents > 0
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse'
                      : 'bg-[#1b253b] text-slate-300 border border-[#2b3a58]'
                  }`}
                >
                  {item.badge}
                </span>
              )}

              {/* Indicator Dot for collapsed mode badge */}
              {isCollapsed && item.badge && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400"></span>
              )}
            </button>
          );
        })}
      </div>

      {/* University & Department Accreditation Footer */}
      {!isCollapsed && (
        <div className="p-3 border-t border-[#1e293b] bg-[#090d16]/80 text-[11px] text-slate-500 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-400 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Medi-Caps University</span>
          </div>
          <p className="text-[10px] text-slate-500 leading-tight">
            Dept. of Electronics Engineering — B.Tech Final Year Capstone Project
          </p>
        </div>
      )}
    </aside>
  );
};
