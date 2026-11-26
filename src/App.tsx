import React, { useState, useEffect } from 'react';
import { SystemProvider, useSystem } from './contexts/SystemContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { GuidedDemoDrawer } from './components/layout/GuidedDemoDrawer';

// Module Pages
import { Dashboard } from './pages/Dashboard/Dashboard';
import { OscilloscopePage } from './pages/Oscilloscope/OscilloscopePage';
import { SignalSimulatorPage } from './pages/SignalSimulator/SignalSimulatorPage';
import { SignalProcessingPage } from './pages/SignalProcessing/SignalProcessingPage';
import { CalibrationPage } from './pages/Calibration/CalibrationPage';
import { HardwareTwinPage } from './pages/HardwareTwin/HardwareTwinPage';
import { VirtualESP32Page } from './pages/VirtualESP32/VirtualESP32Page';
import { HardwareConnectionPage } from './pages/HardwareConnection/HardwareConnectionPage';
import { EventCenterPage } from './pages/EventCenter/EventCenterPage';
import { AnalyticsPage } from './pages/Analytics/AnalyticsPage';
import { PlantProfilesPage } from './pages/PlantProfiles/PlantProfilesPage';
import { ExperimentsPage } from './pages/Experiments/ExperimentsPage';
import { SettingsPage } from './pages/Settings/SettingsPage';

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const { demoStepInfo, isDemoActive } = useSystem();

  // If guided demo is active, automatically follow step target page if user hasn't explicitly navigated away
  useEffect(() => {
    if (isDemoActive && demoStepInfo?.targetPage) {
      setActiveTab(demoStepInfo.targetPage);
    }
  }, [isDemoActive, demoStepInfo]);

  const renderActiveModule = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard setActiveTab={setActiveTab} />;
      case 'oscilloscope':
        return <OscilloscopePage />;
      case 'simulator':
        return <SignalSimulatorPage />;
      case 'dsp-lab':
        return <SignalProcessingPage />;
      case 'calibration':
        return <CalibrationPage setActiveTab={setActiveTab} />;
      case 'hardware-twin':
        return <HardwareTwinPage />;
      case 'virtual-esp32':
        return <VirtualESP32Page />;
      case 'connection':
        return <HardwareConnectionPage />;
      case 'events':
        return <EventCenterPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'profiles':
        return <PlantProfilesPage />;
      case 'experiments':
        return <ExperimentsPage setActiveTab={setActiveTab} />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <Dashboard setActiveTab={setActiveTab} />;
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-[#070b12] text-slate-100 flex flex-col font-sans">
      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isCollapsed={isSidebarCollapsed}
          setIsCollapsed={setIsSidebarCollapsed}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#090d16] relative pb-24">
          <div className="max-w-7xl mx-auto">
            {renderActiveModule()}
          </div>
        </main>
      </div>

      {/* Floating Guided Examiner Tour Drawer */}
      <GuidedDemoDrawer activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <SystemProvider>
      <AppContent />
    </SystemProvider>
  );
};

export default App;
