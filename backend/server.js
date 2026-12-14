require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const activitiesRoutes = require('./routes/activities');
const footprintRoutes = require('./routes/footprint');
const achievementsRoutes = require('./routes/achievements');
const { metricsMiddleware, metricsRouter } = require('./metrics');
const eventsRoutes = require('./routes/events');
const feedbackRoutes = require('./routes/feedback');

const app = express();
app.use(cors({ origin: '*', allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Id'] }));
app.use(express.json());
app.use(metricsMiddleware);

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'ecotrack-backend' }));

app.use('/api/auth', authRoutes);
app.use('/api/activities', activitiesRoutes);
app.use('/api/footprint', footprintRoutes);
app.use('/api/achievements', achievementsRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/metrics', metricsRouter());

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`EcoTrack backend запущен на http://localhost:${PORT}`));
