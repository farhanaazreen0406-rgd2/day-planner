require('dotenv').config();
const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const cors = require('cors');

const { getDb } = require('./db/database');
const { ensureDemoAccount } = require('./db/seedDemo');
const { startBackgroundCron } = require('./services/telegramNotifier');

const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const focusRoutes = require('./routes/focus');
const habitRoutes = require('./routes/habits');
const analyticsRoutes = require('./routes/analytics');

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

// Initialize SQLite schema & pre-seed Demo Portfolio Account
getDb();
ensureDemoAccount(false);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'FlowDay Smart Day Planner API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/focus', focusRoutes);
app.use('/api/habits', habitRoutes);
app.use('/api/analytics', analyticsRoutes);

// Serve built React frontend in production mode
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

if (require.main === module) {
  startBackgroundCron();
  app.listen(PORT, () => {
    console.log(`[FlowDay API] Running on http://localhost:${PORT}`);
  });
}

module.exports = app;
