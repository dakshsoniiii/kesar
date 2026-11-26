// ==========================================
// HPI - Express REST API Routes
// Exposes CRUD, exports, and status endpoints.
// ==========================================

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../services/db.js';
import { serialBridge } from '../services/serialBridge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIRMWARE_INO_PATH = path.resolve(__dirname, '../../firmware/esp32/HPI_Firmware.ino');

const router = express.Router();
const startTime = Date.now();

// System Status & Telemetry Metadata
router.get('/status', (req, res) => {
  res.json({
    name: 'Human Plant Interaction Device (HPI)',
    version: '1.0.0',
    institution: 'Medi-Caps University, Indore — Department of Electronics Engineering',
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    status: 'online',
    samplingRateTarget: 200,
    adcResolutionBits: 12,
    analogFrontEnd: 'AD8232 (G=1100, 0.05 - 10 Hz bandpass)',
    microcontroller: 'ESP32 DevKit V1 (ESP-WROOM-32)',
    operatingModes: ['simulation', 'hardware'],
  });
});

// --- Plant Profiles CRUD ---
router.get('/profiles', (req, res) => {
  res.json(db.getProfiles());
});

router.get('/profiles/:id', (req, res) => {
  const profile = db.getProfileById(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  res.json(profile);
});

router.post('/profiles', (req, res) => {
  if (!req.body.name || !req.body.species) {
    return res.status(400).json({ error: 'Name and species are required' });
  }
  const created = db.createProfile(req.body);
  res.status(201).json(created);
});

router.put('/profiles/:id', (req, res) => {
  const updated = db.updateProfile(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Profile not found' });
  res.json(updated);
});

router.delete('/profiles/:id', (req, res) => {
  const success = db.deleteProfile(req.params.id);
  if (!success) return res.status(404).json({ error: 'Profile not found' });
  res.json({ success: true, message: 'Profile deleted' });
});

// --- Event Management ---
router.get('/events', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 200;
  res.json(db.getEvents(limit));
});

router.post('/events', (req, res) => {
  const created = db.addEvent(req.body);
  res.status(201).json(created);
});

router.patch('/events/:id/ack', (req, res) => {
  const acked = db.acknowledgeEvent(req.params.id);
  if (!acked) return res.status(404).json({ error: 'Event not found' });
  res.json(acked);
});

router.delete('/events/:id', (req, res) => {
  const success = db.deleteEvent(req.params.id);
  if (!success) return res.status(404).json({ error: 'Event not found' });
  res.json({ success: true, message: 'Event deleted' });
});

router.delete('/events', (req, res) => {
  db.clearEvents();
  res.json({ success: true, message: 'All events cleared' });
});

// --- Calibrations ---
router.get('/calibrations', (req, res) => {
  res.json(db.getCalibrations());
});

router.post('/calibrations', (req, res) => {
  const saved = db.saveCalibration(req.body);
  if (req.body?.plantId) {
    db.updateProfile(req.body.plantId, { calibration: saved });
  }
  res.status(201).json(saved);
});

// --- Experiments ---
router.get('/experiments', (req, res) => {
  res.json(db.getExperiments());
});

router.post('/experiments', (req, res) => {
  const saved = db.saveExperiment(req.body);
  res.status(201).json(saved);
});

// --- Settings ---
router.get('/settings', (req, res) => {
  res.json(db.getSettings());
});

router.put('/settings', (req, res) => {
  res.json(db.updateSettings(req.body));
});

// --- Hardware USB & Serial Bridge ---
router.get('/hardware/ports', async (req, res) => {
  const result = await serialBridge.scanPorts();
  res.json({
    ...result,
    activeConnection: serialBridge.getStatus(),
  });
});

router.get('/hardware/status', (req, res) => {
  res.json(serialBridge.getStatus());
});

router.post('/hardware/connect', async (req, res) => {
  const { portName, baudRate } = req.body || {};
  if (!portName) {
    return res.status(400).json({ error: 'portName is required (e.g., COM3)' });
  }
  try {
    const io = req.app.get('io');
    const status = await serialBridge.connect(portName, baudRate || 115200, io);
    res.json(status);
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

router.post('/hardware/disconnect', async (req, res) => {
  const status = await serialBridge.disconnect();
  res.json(status);
});

router.get('/firmware/ino', (req, res) => {
  try {
    const content = fs.readFileSync(FIRMWARE_INO_PATH, 'utf8');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="HPI_Firmware.ino"');
    res.send(content);
  } catch (err) {
    res.status(404).json({ error: 'Firmware source file not found.' });
  }
});

// --- CSV and JSON Export ---
router.get('/export/csv', (req, res) => {
  const events = db.getEvents(1000);
  const headers = [
    'Event ID',
    'Timestamp ISO',
    'Plant ID',
    'Plant Name',
    'Stimulus Type',
    'Peak Voltage (mV)',
    'Baseline Voltage (mV)',
    'Peak Deviation (mV)',
    'Threshold (mV)',
    'Sigma Multiplier',
    'Duration (ms)',
    'Latency (ms)',
    'Severity',
    'Mode',
    'Validated'
  ];

  const rows = events.map(e => [
    e.id,
    new Date(e.timestamp).toISOString(),
    e.plantId || 'N/A',
    `"${(e.plantName || '').replace(/"/g, '""')}"`,
    e.stimulusType,
    e.peakVoltage?.toFixed(2) || '0.00',
    e.baselineVoltage?.toFixed(2) || '0.00',
    e.peakDeviation?.toFixed(2) || '0.00',
    e.threshold?.toFixed(2) || '0.00',
    e.sigmaMultiplier || 5.0,
    e.durationMs || 0,
    e.detectionLatencyMs || 0,
    e.severity || 'normal',
    e.operatingMode || 'simulation',
    e.validated ? 'TRUE' : 'FALSE'
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="hpi_events_dataset.csv"');
  res.send(csvContent);
});

router.get('/export/json', (req, res) => {
  const exportData = {
    exportedAt: new Date().toISOString(),
    system: {
      name: 'Human Plant Interaction Device (HPI)',
      version: '1.0.0',
      university: 'Medi-Caps University, Indore',
      department: 'Department of Electronics Engineering',
    },
    profiles: db.getProfiles(),
    events: db.getEvents(1000),
    experiments: db.getExperiments(),
    calibrations: db.getCalibrations(),
    disclaimer: 'SIMULATION AND LABORATORY DATASET — Generated by HPI Digital Twin System.',
  };

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="hpi_session_data.json"');
  res.json(exportData);
});

export default router;
