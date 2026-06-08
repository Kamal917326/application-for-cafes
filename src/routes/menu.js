const express = require('express');
const { db, mapDish, success, error } = require('../models/db');

const router = express.Router();
const VALID_EVENTS = new Set(['menu_open', 'dish_view', 'ar_view', 'add_to_order']);

router.get('/:slug', (req, res, next) => {
  try {
    const restaurant = db.prepare('SELECT * FROM restaurants WHERE slug = ?').get(req.params.slug);
    if (!restaurant) throw error('Restaurant not found', 404);

    const tableNumber = Number(req.query.table);
    const table = tableNumber
      ? db.prepare('SELECT * FROM tables WHERE restaurant_id = ? AND table_number = ?').get(restaurant.id, tableNumber)
      : null;

    trackEvent({
      restaurant_id: restaurant.id,
      table_id: table ? table.id : null,
      dish_id: null,
      event_type: 'menu_open'
    });

    const categories = db.prepare(`
      SELECT id, restaurant_id, name, sort_order
      FROM categories
      WHERE restaurant_id = ?
      ORDER BY sort_order, name
    `).all(restaurant.id);

    const dishes = db.prepare(`
      SELECT d.*, c.name AS category_name
      FROM dishes d
      LEFT JOIN categories c ON c.id = d.category_id
      WHERE d.restaurant_id = ? AND d.is_active = 1
      ORDER BY c.sort_order, d.sort_order, d.name
    `).all(restaurant.id).map(mapDish);

    const categoriesWithDishes = categories.map((category) => ({
      ...category,
      dishes: dishes.filter((dish) => dish.category_id === category.id)
    }));

    res.json(success({
      restaurant,
      table: table || (tableNumber ? { table_number: tableNumber, label: `Table ${tableNumber}` } : null),
      categories: categoriesWithDishes,
      dishes
    }));
  } catch (err) {
    next(err);
  }
});

router.post('/track', (req, res, next) => {
  try {
    const body = req.body || {};
    if (!VALID_EVENTS.has(body.event_type)) throw error('Invalid event_type');

    let restaurantId = Number(body.restaurant_id);
    if (!restaurantId && body.slug) {
      const restaurant = db.prepare('SELECT id FROM restaurants WHERE slug = ?').get(body.slug);
      restaurantId = restaurant ? restaurant.id : 0;
    }
    if (!restaurantId && body.dish_id) {
      const dish = db.prepare('SELECT restaurant_id FROM dishes WHERE id = ?').get(body.dish_id);
      restaurantId = dish ? dish.restaurant_id : 0;
    }
    if (!restaurantId) throw error('restaurant_id, slug, or valid dish_id is required');

    let tableId = Number(body.table_id) || null;
    if (!tableId && body.table) {
      const table = db.prepare(`
        SELECT id FROM tables WHERE restaurant_id = ? AND table_number = ?
      `).get(restaurantId, Number(body.table));
      tableId = table ? table.id : null;
    }

    const info = trackEvent({
      restaurant_id: restaurantId,
      table_id: tableId,
      dish_id: body.dish_id ? Number(body.dish_id) : null,
      event_type: body.event_type
    });

    res.status(201).json(success({ id: info.lastInsertRowid }));
  } catch (err) {
    next(err);
  }
});

function trackEvent({ restaurant_id, table_id, dish_id, event_type }) {
  return db.prepare(`
    INSERT INTO menu_views (restaurant_id, table_id, dish_id, event_type)
    VALUES (?, ?, ?, ?)
  `).run(restaurant_id, table_id || null, dish_id || null, event_type);
}

module.exports = router;
