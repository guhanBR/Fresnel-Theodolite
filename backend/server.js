require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const { initDatabase, isDatabaseConnected } = require('./config/database');
const playerRoutes = require('./routes/playerRoutes');
const scoreRoutes = require('./routes/scoreRoutes');
const levelRoutes = require('./routes/levelRoutes');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: '64kb' }));

// Health check for frontend MySQL / localStorage auto-detection
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'fresnel-theodolite',
    database: isDatabaseConnected() ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// REST API routes
app.use('/api/players', playerRoutes);
app.use('/api/scores', scoreRoutes);
app.use('/api/levels', levelRoutes);

// Static frontend & shared assets
const frontendDir = path.join(__dirname, '..', 'frontend');
const assetsDir = path.join(__dirname, '..', 'assets');
app.use('/assets', express.static(assetsDir));
app.use(express.static(frontendDir));

// Fallback to SPA index.html for unknown non-API routes
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// Central error handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(err.statusCode || 500).json({ error: err.message || 'Unexpected server error' });
});

async function start() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`[Server] Fresnel Theodolite running at http://localhost:${PORT}`);
  });
}

start();
