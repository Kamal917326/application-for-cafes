const express = require('express');
const QRCode = require('qrcode');
const { db, success, error } = require('../models/db');

const router = express.Router();

router.get('/generate', async (req, res, next) => {
  try {
    const restaurantId = Number(req.query.restaurant_id);
    const tableNumber = Number(req.query.table);
    if (!restaurantId) throw error('restaurant_id is required');
    if (!tableNumber) throw error('table is required');

    const restaurant = getRestaurant(restaurantId);
    const table = ensureTable(restaurantId, tableNumber);
    const menuUrl = buildMenuUrl(req, restaurant.slug, table.table_number);

    if (req.query.format === 'png') {
      const buffer = await QRCode.toBuffer(menuUrl, {
        type: 'png',
        width: 640,
        margin: 2,
        color: { dark: '#1a1a2e', light: '#ffffff' }
      });
      res.type('png').send(buffer);
      return;
    }

    const dataUrl = await QRCode.toDataURL(menuUrl, {
      width: 640,
      margin: 2,
      color: { dark: '#1a1a2e', light: '#ffffff' }
    });
    db.prepare('UPDATE tables SET qr_code_url = ? WHERE id = ?').run(dataUrl, table.id);
    res.json(success({ table, menu_url: menuUrl, qr_code_url: dataUrl }));
  } catch (err) {
    next(err);
  }
});

router.post('/generate-batch', async (req, res, next) => {
  try {
    const restaurantId = Number(req.body.restaurant_id);
    if (!restaurantId) throw error('restaurant_id is required');
    const restaurant = getRestaurant(restaurantId);
    const tableCount = Number(req.body.table_count || 0);
    if (tableCount > 0) {
      for (let table = 1; table <= tableCount; table += 1) {
        ensureTable(restaurantId, table);
      }
    }

    const tables = db.prepare(`
      SELECT * FROM tables WHERE restaurant_id = ? ORDER BY table_number
    `).all(restaurantId);

    const codes = [];
    for (const table of tables) {
      const menuUrl = buildMenuUrl(req, restaurant.slug, table.table_number);
      const dataUrl = await QRCode.toDataURL(menuUrl, {
        width: 640,
        margin: 2,
        color: { dark: '#1a1a2e', light: '#ffffff' }
      });
      db.prepare('UPDATE tables SET qr_code_url = ? WHERE id = ?').run(dataUrl, table.id);
      codes.push({ table, menu_url: menuUrl, qr_code_url: dataUrl });
    }

    res.json(success(codes));
  } catch (err) {
    next(err);
  }
});

function getRestaurant(restaurantId) {
  const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId);
  if (!restaurant) throw error('Restaurant not found', 404);
  return restaurant;
}

function ensureTable(restaurantId, tableNumber) {
  const existing = db.prepare(`
    SELECT * FROM tables WHERE restaurant_id = ? AND table_number = ?
  `).get(restaurantId, tableNumber);
  if (existing) return existing;
  const info = db.prepare(`
    INSERT INTO tables (restaurant_id, table_number, label, qr_code_url) VALUES (?, ?, ?, ?)
  `).run(restaurantId, tableNumber, `Table ${tableNumber}`, '');
  return db.prepare('SELECT * FROM tables WHERE id = ?').get(info.lastInsertRowid);
}

function buildMenuUrl(req, slug, tableNumber) {
  const explicitBase = req.query.base_url || req.body.base_url;
  const baseUrl = normalizeBaseUrl(explicitBase || process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`);
  const url = new URL('/menu', baseUrl);
  url.searchParams.set('restaurant', slug);
  url.searchParams.set('table', tableNumber);
  return url.toString();
}

function normalizeBaseUrl(value) {
  const url = new URL(value);
  return url.origin;
}

module.exports = router;
