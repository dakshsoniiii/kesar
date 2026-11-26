// ==========================================
// HPI - Backend Server Entrypoint
// Express.js + Socket.IO Server for Telemetry,
// Calibration, and Event Persistence
// ==========================================

import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import apiRoutes from './routes/api.js';
import { serialBridge } from './services/serialBridge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

const PORT = process.env.PORT || 3001;
app.set('io', io);

// Middleware
app.use(cors());
app.use(express.json());

// Assets route for PCB Infographic and documents
app.use('/assets', express.static(path.resolve(__dirname, '../assets')));

// API Routes
app.use('/api', apiRoutes);

// Socket.IO real-time communication
io.on('connection', async (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);

  // Send immediate hardware status & port snapshot on connect
  socket.emit('serial_status', serialBridge.getStatus());
  try {
    const snapshot = await serialBridge.scanPorts();
    socket.emit('hardware_ports', snapshot);
  } catch {
    // Ignore initial scan error
  }

  socket.on('disconnect', () => {
    console.log(`[SOCKET] Client disconnected: ${socket.id}`);
  });

  // Client requests a synthetic stimulus trigger
  socket.on('trigger_stimulus', (data) => {
    // Broadcast to other clients or dashboard listeners
    io.emit('stimulus_triggered', data);
  });

  // Forward confirmed events across connected instances
  socket.on('plant_event', (eventData) => {
    io.emit('event_detected', eventData);
  });
});

// Start background USB / COM port watcher
serialBridge.startWatcher(io);

const shutdown = async () => {
  serialBridge.stopWatcher();
  await serialBridge.disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Serve frontend in production build if dist exists
const distPath = path.resolve(__dirname, '../dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/assets') || req.path.startsWith('/socket.io')) {
    return next();
  }
  const indexPath = path.join(distPath, 'index.html');
  res.sendFile(indexPath, (err) => {
    if (err) {
      res.status(200).send('HPI Backend API Running on port ' + PORT);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[HPI SERVER] Running on http://localhost:${PORT}`);
  console.log(`[HPI SERVER] REST API: http://localhost:${PORT}/api/status`);
});
