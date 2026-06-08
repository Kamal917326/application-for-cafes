const express = require('express');
const multer = require('multer');
const path = require('path');
const {
  db,
  mapDish,
  normalizeBoolean,
  setDishAllergens,
  success,
  error
} = require('../models/db');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads')),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '-');
    cb(null, `${Date.now()}-${safeName}`);
  }
});
const upload = multer({ storage });
const uploadFields = upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'ar_model', maxCount: 1 }
]);

router.get('/', (req, res, next) => {
  try {
    const restaurantId = Number(req.query.restaurant_id);
    if (!restaurantId) throw error('restaurant_id is required');

    const rows = db.prepare(`
      SELECT d.*, c.name AS category_name
      FROM dishes d
      LEFT JOIN categories c ON c.id = d.category_id
      WHERE d.restaurant_id = ?
      ORDER BY c.sort_order, d.sort_order, d.name
    `).all(restaurantId);

    res.json(success(rows.map(mapDish)));
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const row = db.prepare(`
      SELECT d.*, c.name AS category_name
      FROM dishes d
      LEFT JOIN categories c ON c.id = d.category_id
      WHERE d.id = ?
    `).get(req.params.id);
    if (!row) throw error('Dish not found', 404);
    res.json(success(mapDish(row)));
  } catch (err) {
    next(err);
  }
});

router.post('/', uploadFields, (req, res, next) => {
  try {
    const body = req.body || {};
    const restaurantId = Number(body.restaurant_id);
    if (!restaurantId) throw error('restaurant_id is required');
    if (!body.name) throw error('Dish name is required');

    const categoryId = getCategoryId(restaurantId, body.category_id, body.category);
    const imageUrl = fileUrl(req.files, 'image') || body.image_url || '';
    const arModelUrl = fileUrl(req.files, 'ar_model') || body.ar_model_url || '';

    const info = db.prepare(`
      INSERT INTO dishes (
        restaurant_id, category_id, name, description, price, currency, emoji,
        image_url, ar_model_url, calories, protein_g, carbs_g, fat_g, fiber_g,
        quantity_g, is_vegetarian, is_vegan, is_gluten_free, spice_level,
        is_active, sort_order
      ) VALUES (
        @restaurant_id, @category_id, @name, @description, @price, @currency, @emoji,
        @image_url, @ar_model_url, @calories, @protein_g, @carbs_g, @fat_g, @fiber_g,
        @quantity_g, @is_vegetarian, @is_vegan, @is_gluten_free, @spice_level,
        @is_active, @sort_order
      )
    `).run({
      restaurant_id: restaurantId,
      category_id: categoryId,
      name: body.name,
      description: body.description || '',
      price: Number(body.price || 0),
      currency: body.currency || 'GBP',
      emoji: body.emoji || '🍽️',
      image_url: imageUrl,
      ar_model_url: arModelUrl,
      calories: Number(body.calories || 0),
      protein_g: Number(body.protein_g || body.protein || 0),
      carbs_g: Number(body.carbs_g || 0),
      fat_g: Number(body.fat_g || 0),
      fiber_g: Number(body.fiber_g || 0),
      quantity_g: Number(body.quantity_g || 0),
      is_vegetarian: normalizeBoolean(body.is_vegetarian),
      is_vegan: normalizeBoolean(body.is_vegan),
      is_gluten_free: normalizeBoolean(body.is_gluten_free),
      spice_level: Number(body.spice_level || 0),
      is_active: body.is_active === undefined ? 1 : normalizeBoolean(body.is_active),
      sort_order: Number(body.sort_order || 0)
    });

    setDishAllergens(info.lastInsertRowid, body.allergens || body.allergen_names);
    res.status(201).json(success(getDish(info.lastInsertRowid)));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', uploadFields, (req, res, next) => {
  try {
    const dish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(req.params.id);
    if (!dish) throw error('Dish not found', 404);

    const body = req.body || {};
    const restaurantId = Number(body.restaurant_id || dish.restaurant_id);
    const categoryId = getCategoryId(restaurantId, body.category_id ?? dish.category_id, body.category);
    const imageUrl = fileUrl(req.files, 'image') || (body.image_url ?? dish.image_url);
    const arModelUrl = fileUrl(req.files, 'ar_model') || (body.ar_model_url ?? dish.ar_model_url);

    db.prepare(`
      UPDATE dishes SET
        restaurant_id = @restaurant_id,
        category_id = @category_id,
        name = @name,
        description = @description,
        price = @price,
        currency = @currency,
        emoji = @emoji,
        image_url = @image_url,
        ar_model_url = @ar_model_url,
        calories = @calories,
        protein_g = @protein_g,
        carbs_g = @carbs_g,
        fat_g = @fat_g,
        fiber_g = @fiber_g,
        quantity_g = @quantity_g,
        is_vegetarian = @is_vegetarian,
        is_vegan = @is_vegan,
        is_gluten_free = @is_gluten_free,
        spice_level = @spice_level,
        is_active = @is_active,
        sort_order = @sort_order,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `).run({
      id: dish.id,
      restaurant_id: restaurantId,
      category_id: categoryId,
      name: body.name ?? dish.name,
      description: body.description ?? dish.description,
      price: Number(body.price ?? dish.price),
      currency: body.currency ?? dish.currency,
      emoji: body.emoji ?? dish.emoji,
      image_url: imageUrl,
      ar_model_url: arModelUrl,
      calories: Number(body.calories ?? dish.calories),
      protein_g: Number(body.protein_g ?? body.protein ?? dish.protein_g),
      carbs_g: Number(body.carbs_g ?? dish.carbs_g),
      fat_g: Number(body.fat_g ?? dish.fat_g),
      fiber_g: Number(body.fiber_g ?? dish.fiber_g),
      quantity_g: Number(body.quantity_g ?? dish.quantity_g),
      is_vegetarian: body.is_vegetarian === undefined ? dish.is_vegetarian : normalizeBoolean(body.is_vegetarian),
      is_vegan: body.is_vegan === undefined ? dish.is_vegan : normalizeBoolean(body.is_vegan),
      is_gluten_free: body.is_gluten_free === undefined ? dish.is_gluten_free : normalizeBoolean(body.is_gluten_free),
      spice_level: Number(body.spice_level ?? dish.spice_level),
      is_active: body.is_active === undefined ? dish.is_active : normalizeBoolean(body.is_active),
      sort_order: Number(body.sort_order ?? dish.sort_order)
    });

    if (body.allergens !== undefined || body.allergen_names !== undefined) {
      setDishAllergens(dish.id, body.allergens || body.allergen_names);
    }

    res.json(success(getDish(dish.id)));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const info = db.prepare('DELETE FROM dishes WHERE id = ?').run(req.params.id);
    if (!info.changes) throw error('Dish not found', 404);
    res.json(success({ id: Number(req.params.id), deleted: true }));
  } catch (err) {
    next(err);
  }
});

function getDish(id) {
  const row = db.prepare(`
    SELECT d.*, c.name AS category_name
    FROM dishes d
    LEFT JOIN categories c ON c.id = d.category_id
    WHERE d.id = ?
  `).get(id);
  return mapDish(row);
}

function getCategoryId(restaurantId, categoryId, categoryName) {
  if (categoryId) return Number(categoryId);
  if (!categoryName) return null;
  const existing = db.prepare(`
    SELECT id FROM categories WHERE restaurant_id = ? AND lower(name) = lower(?)
  `).get(restaurantId, categoryName);
  if (existing) return existing.id;
  const maxOrder = db.prepare(`
    SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM categories WHERE restaurant_id = ?
  `).get(restaurantId);
  return db.prepare(`
    INSERT INTO categories (restaurant_id, name, sort_order) VALUES (?, ?, ?)
  `).run(restaurantId, categoryName, maxOrder.next_order).lastInsertRowid;
}

function fileUrl(files, fieldName) {
  const file = files && files[fieldName] && files[fieldName][0];
  return file ? `/uploads/${file.filename}` : '';
}

module.exports = router;
