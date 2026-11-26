// ==========================================
// HPI - Persistent File-Based Local Database Engine
// Provides full CRUD operations for Plant Profiles,
// Events, Calibrations, and Experiments.
// Completely offline, zero external cloud dependencies.
// ==========================================

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

// Initial default seed configured for ZZ Plant (Zamioculcas zamiifolia)
const defaultData = {
  profiles: [
    {
      id: 'prof-zz-01',
      name: 'ZZ Plant Specimen #1',
      species: 'Zamioculcas zamiifolia (ZZ Plant)',
      variety: 'Emerald Palm Succulent Araceae Cultivar',
      location: 'Plant Electrophysiology Lab, Medi-Caps University, Indore',
      plantingDate: '2026-09-15',
      healthStatus: 'healthy',
      electrodePlacement: {
        electrode1: 'Upper Succulent Leaflet Lamina (RA / +IN)',
        electrode2: 'Lower Rachis / Petiole Stem Base (LA / -IN)',
        reference: 'Not Used (Two-Electrode Experimental — RA & LA only)',
        material: 'High-Grade 316L Stainless Steel Needles',
      },
      calibration: null,
      totalEvents: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'prof-zz-02',
      name: 'ZZ Rhizome Stress Test #2',
      species: 'Zamioculcas zamiifolia (ZZ Plant)',
      variety: 'Raven / Dark-Leaf Cultivar',
      location: 'Low-Light Indoor Testbed Alpha',
      plantingDate: '2026-10-01',
      healthStatus: 'stressed',
      electrodePlacement: {
        electrode1: 'Distal Waxy Leaflet Tip (+ Differential)',
        electrode2: 'Basal Tuberous Stem (- Differential)',
        reference: 'Substrate Rhizome Ground Pin',
        material: 'High-Grade 316L Stainless Steel Needles',
      },
      calibration: null,
      totalEvents: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  ],
  events: [],
  calibrations: [],
  experiments: [],
  settings: {
    samplingFrequency: 200,
    hpfCornerHz: 0.05,
    lpfCornerHz: 10.0,
    movingAverageWindow: 5,
    sigmaMultiplier: 5.0,
    theme: 'dark',
    audioAlerts: true,
    autoExportCsv: false,
  }
};

class LocalDatabase {
  constructor() {
    this.ensureDirectory();
    this.load();
  }

  ensureDirectory() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(defaultData, null, 2), 'utf8');
    }
  }

  load() {
    try {
      const content = fs.readFileSync(DB_FILE, 'utf8');
      this.data = JSON.parse(content);
    } catch (err) {
      console.error('[DB] Error loading database, restoring defaults:', err);
      this.data = { ...defaultData };
      this.save();
    }
  }

  save() {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (err) {
      console.error('[DB] Error saving database:', err);
    }
  }

  // --- Profiles ---
  getProfiles() {
    return this.data.profiles;
  }

  getProfileById(id) {
    return this.data.profiles.find(p => p.id === id) || null;
  }

  createProfile(profile) {
    const newProfile = {
      ...profile,
      id: profile.id || `prof-${Date.now()}`,
      totalEvents: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.profiles.push(newProfile);
    this.save();
    return newProfile;
  }

  updateProfile(id, updates) {
    const idx = this.data.profiles.findIndex(p => p.id === id);
    if (idx === -1) return null;
    this.data.profiles[idx] = {
      ...this.data.profiles[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.data.profiles[idx];
  }

  deleteProfile(id) {
    const beforeLen = this.data.profiles.length;
    this.data.profiles = this.data.profiles.filter(p => p.id !== id);
    if (this.data.profiles.length !== beforeLen) {
      this.save();
      return true;
    }
    return false;
  }

  // --- Events ---
  getEvents(limit = 200) {
    return [...this.data.events].reverse().slice(0, limit);
  }

  addEvent(event) {
    const newEvent = {
      ...event,
      id: event.id || `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: event.timestamp || Date.now(),
      validated: event.validated !== undefined ? event.validated : true,
      acknowledged: event.acknowledged !== undefined ? event.acknowledged : false,
    };
    this.data.events.push(newEvent);

    // Update profile event counter
    if (newEvent.plantId) {
      const prof = this.getProfileById(newEvent.plantId);
      if (prof) {
        prof.totalEvents = (prof.totalEvents || 0) + 1;
      }
    }

    this.save();
    return newEvent;
  }

  acknowledgeEvent(id) {
    const evt = this.data.events.find(e => e.id === id);
    if (!evt) return null;
    evt.acknowledged = true;
    this.save();
    return evt;
  }

  deleteEvent(id) {
    const beforeLen = this.data.events.length;
    this.data.events = this.data.events.filter(e => e.id !== id);
    if (this.data.events.length !== beforeLen) {
      this.save();
      return true;
    }
    return false;
  }

  clearEvents() {
    this.data.events = [];
    this.save();
    return true;
  }

  // --- Calibrations ---
  saveCalibration(profile) {
    this.data.calibrations.push(profile);
    this.save();
    return profile;
  }

  getCalibrations() {
    return this.data.calibrations;
  }

  // --- Experiments ---
  getExperiments() {
    return this.data.experiments;
  }

  saveExperiment(experiment) {
    const newExp = {
      ...experiment,
      id: experiment.id || `exp-${Date.now()}`,
      savedAt: new Date().toISOString(),
    };
    this.data.experiments.push(newExp);
    this.save();
    return newExp;
  }

  // --- Settings ---
  getSettings() {
    return this.data.settings;
  }

  updateSettings(settings) {
    this.data.settings = { ...this.data.settings, ...settings };
    this.save();
    return this.data.settings;
  }
}

export const db = new LocalDatabase();
