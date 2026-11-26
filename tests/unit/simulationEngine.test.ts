import { describe, it, expect, beforeEach } from 'vitest';
import { PlantSignalSimulator } from '../../src/services/simulationEngine/signalSimulator';

describe('PlantSignalSimulator', () => {
  let sim: PlantSignalSimulator;

  beforeEach(() => {
    sim = new PlantSignalSimulator(200);
    sim.setBaseline(1650);
    sim.setNoiseFloor(10);
  });

  it('generates resting signal centered around baseline', () => {
    const samples = [];
    for (let i = 0; i < 100; i++) {
      const s = sim.nextSample(Date.now() + i * 5);
      samples.push(s.rawVoltage);
    }
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    expect(avg).toBeGreaterThan(1600);
    expect(avg).toBeLessThan(1700);
  });

  it('generates transient spike when touch stimulus is triggered', () => {
    sim.triggerStimulus('touch');
    const voltages = [];
    for (let i = 0; i < 200; i++) {
      const s = sim.nextSample(Date.now() + i * 5);
      voltages.push(s.rawVoltage);
    }
    const maxVoltage = Math.max(...voltages);
    // Touch default amplitude is +240 mV above 1650 mV baseline (~1890 mV)
    expect(maxVoltage).toBeGreaterThan(1800);
  });

  it('correctly simulates electrode disconnection (leads-off)', () => {
    sim.triggerStimulus('disconnected');
    expect(sim.isDisconnected()).toBe(true);

    const s = sim.nextSample(Date.now());
    expect(s.leadsOff).toBe(true);
    // Rail saturation near 3300 mV
    expect(s.rawVoltage).toBeGreaterThan(3200);
  });

  it('resets plant state to resting', () => {
    sim.triggerStimulus('disconnected');
    expect(sim.isDisconnected()).toBe(true);

    sim.resetPlant();
    expect(sim.isDisconnected()).toBe(false);
    expect(sim.getScenario()).toBe('resting');
  });
});
