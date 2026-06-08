const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { initDb } = require('./models/db');
const dishesRoutes = require('./routes/dishes');
const menuRoutes = require('./routes/menu');
const restaurantsRoutes = require('./routes/restaurants');
const qrRoutes = require('./routes/qr');

const app = express();
const PORT = process.env.PORT || 3000;

initDb();

app.set('trust proxy', true);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.use(express.static(path.join(__dirname, '../public')));
app.use('/vendor/model-viewer', express.static(path.join(__dirname, '../node_modules/@google/model-viewer/dist')));

app.get('/', (req, res) => res.redirect('/menu?restaurant=la-cucina-verde&table=1'));
app.get('/menu', (req, res) => res.sendFile(path.join(__dirname, '../public/menu.html')));
app.get('/order', (req, res) => res.sendFile(path.join(__dirname, '../public/order.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, '../public/dashboard.html')));
app.get('/api/config', (req, res) => {
  const fallbackBaseUrl = `${req.protocol}://${req.get('host')}`;
  res.json({
    success: true,
    data: {
      public_base_url: process.env.PUBLIC_BASE_URL || fallbackBaseUrl
    }
  });
});

app.use('/api/menu', menuRoutes);
app.use('/api/dishes', dishesRoutes);
app.use('/api/restaurants', restaurantsRoutes);
app.use('/api/qr', qrRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'API route not found' });
});

app.use((err, req, res, next) => {
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    res.status(409).json({ success: false, error: 'A record with those unique fields already exists' });
    return;
  }
  const status = err.status || 500;
  res.status(status).json({ success: false, error: err.message || 'Internal server error' });
});

const server = app.listen(PORT, () => {
  console.log(`MenuAR server running at http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set PORT to a free port, e.g. PORT=3001 npm run dev.`);
    process.exit(1);
  }
  throw err;
});

module.exports = app;
