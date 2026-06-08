const express = require('express');
const { db, slugify, success, error } = require('../models/db');

const router = express.Router();

router.get('/', (req, res, next) => {
  try {
    const restaurants = db.prepare(`
      SELECT * FROM restaurants ORDER BY created_at DESC, name
    `).all();
    res.json(success(restaurants));
  } catch (err) {
    next(err);
  }
});

router.post('/', (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.name) throw error('Restaurant name is required');
    const slug = body.slug ? slugify(body.slug) : slugify(body.name);
    if (!slug) throw error('A valid slug is required');

    const info = db.prepare(`
      INSERT INTO restaurants (name, slug, address, phone, logo_url, theme_color)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      body.name,
      slug,
      body.address || '',
      body.phone || '',
      body.logo_url || '',
      body.theme_color || '#ffd166'
    );

    const restaurantId = info.lastInsertRowid;
    const tableCount = Number(body.table_count || 0);
    if (tableCount > 0) {
      const insertTable = db.prepare(`
        INSERT INTO tables (restaurant_id, table_number, label, qr_code_url) VALUES (?, ?, ?, ?)
      `);
      for (let table = 1; table <= tableCount; table += 1) {
        insertTable.run(restaurantId, table, `Table ${table}`, '');
      }
    }

    const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId);
    res.status(201).json(success(restaurant));
  } catch (err) {
    next(err);
  }
});

router.get('/:id/analytics', (req, res, next) => {
  try {
    const restaurantId = Number(req.params.id);
    const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId);
    if (!restaurant) throw error('Restaurant not found', 404);

    const days = Math.max(1, Math.min(Number(req.query.days || 7), 365));
    const sinceModifier = `-${days} days`;
    const totals = db.prepare(`
      SELECT
        COUNT(CASE WHEN event_type = 'menu_open' THEN 1 END) AS menu_views,
        COUNT(CASE WHEN event_type = 'dish_view' THEN 1 END) AS dish_views,
        COUNT(CASE WHEN event_type = 'ar_view' THEN 1 END) AS ar_views,
        COUNT(CASE WHEN event_type = 'add_to_order' THEN 1 END) AS add_to_order
      FROM menu_views
      WHERE restaurant_id = ? AND viewed_at >= datetime('now', ?)
    `).get(restaurantId, sinceModifier);

    const today = db.prepare(`
      SELECT
        COUNT(CASE WHEN event_type = 'menu_open' THEN 1 END) AS menu_views_today,
        COUNT(CASE WHEN event_type = 'ar_view' THEN 1 END) AS ar_views_today
      FROM menu_views
      WHERE restaurant_id = ? AND date(viewed_at) = date('now')
    `).get(restaurantId);

    const topDishes = db.prepare(`
      SELECT d.id, d.name, d.emoji,
        COUNT(CASE WHEN mv.event_type = 'dish_view' THEN 1 END) AS views,
        COUNT(CASE WHEN mv.event_type = 'ar_view' THEN 1 END) AS ar_views,
        COUNT(CASE WHEN mv.event_type = 'add_to_order' THEN 1 END) AS adds
      FROM dishes d
      LEFT JOIN menu_views mv
        ON mv.dish_id = d.id
        AND mv.viewed_at >= datetime('now', ?)
      WHERE d.restaurant_id = ?
      GROUP BY d.id
      ORDER BY adds DESC, views DESC, d.name
      LIMIT 10
    `).all(sinceModifier, restaurantId);

    const daily = db.prepare(`
      SELECT date(viewed_at) AS day,
        COUNT(CASE WHEN event_type = 'menu_open' THEN 1 END) AS menu_views,
        COUNT(CASE WHEN event_type = 'ar_view' THEN 1 END) AS ar_views,
        COUNT(CASE WHEN event_type = 'add_to_order' THEN 1 END) AS add_to_order
      FROM menu_views
      WHERE restaurant_id = ? AND viewed_at >= datetime('now', ?)
      GROUP BY date(viewed_at)
      ORDER BY day
    `).all(restaurantId, sinceModifier);

    const dishCount = db.prepare(`
      SELECT COUNT(*) AS total_dishes FROM dishes WHERE restaurant_id = ?
    `).get(restaurantId);

    res.json(success({
      restaurant,
      days,
      total_dishes: dishCount.total_dishes,
      totals,
      today,
      top_dishes: topDishes,
      top_ordered_dish: topDishes[0] || null,
      daily
    }));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
