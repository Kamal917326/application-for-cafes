const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '../../data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'menuar.sqlite'));
db.pragma('foreign_keys = ON');

const EU_ALLERGENS = [
  ['Cereals containing gluten', '🌾'],
  ['Crustaceans', '🦐'],
  ['Eggs', '🥚'],
  ['Fish', '🐟'],
  ['Peanuts', '🥜'],
  ['Soybeans', '🫘'],
  ['Milk', '🥛'],
  ['Nuts', '🌰'],
  ['Celery', '🥬'],
  ['Mustard', '🌭'],
  ['Sesame', '⚪'],
  ['Sulphur dioxide and sulphites', '🍷'],
  ['Lupin', '🌸'],
  ['Molluscs', '🦪']
];

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS restaurants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      address TEXT,
      phone TEXT,
      logo_url TEXT,
      theme_color TEXT DEFAULT '#ffd166',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dishes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id INTEGER NOT NULL,
      category_id INTEGER,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL DEFAULT 0,
      currency TEXT DEFAULT 'GBP',
      emoji TEXT DEFAULT '🍽️',
      image_url TEXT,
      ar_model_url TEXT,
      calories INTEGER DEFAULT 0,
      protein_g REAL DEFAULT 0,
      carbs_g REAL DEFAULT 0,
      fat_g REAL DEFAULT 0,
      fiber_g REAL DEFAULT 0,
      quantity_g INTEGER DEFAULT 0,
      is_vegetarian INTEGER DEFAULT 0,
      is_vegan INTEGER DEFAULT 0,
      is_gluten_free INTEGER DEFAULT 0,
      spice_level INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS allergens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      icon TEXT
    );

    CREATE TABLE IF NOT EXISTS dish_allergens (
      dish_id INTEGER NOT NULL,
      allergen_id INTEGER NOT NULL,
      PRIMARY KEY (dish_id, allergen_id),
      FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE,
      FOREIGN KEY (allergen_id) REFERENCES allergens(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id INTEGER NOT NULL,
      table_number INTEGER NOT NULL,
      label TEXT,
      qr_code_url TEXT,
      UNIQUE (restaurant_id, table_number),
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS menu_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      restaurant_id INTEGER NOT NULL,
      table_id INTEGER,
      dish_id INTEGER,
      event_type TEXT NOT NULL CHECK (event_type IN ('menu_open', 'dish_view', 'ar_view', 'add_to_order')),
      viewed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
      FOREIGN KEY (table_id) REFERENCES tables(id) ON DELETE SET NULL,
      FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE SET NULL
    );
  `);

  seedAllergens();
  seedSampleRestaurant();
}

function seedAllergens() {
  const insert = db.prepare('INSERT OR IGNORE INTO allergens (name, icon) VALUES (?, ?)');
  const tx = db.transaction(() => {
    EU_ALLERGENS.forEach(([name, icon]) => insert.run(name, icon));
  });
  tx();
}

function seedSampleRestaurant() {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM restaurants').get();
  if (existing.count > 0) return;

  const tx = db.transaction(() => {
    const restaurantInfo = db.prepare(`
      INSERT INTO restaurants (name, slug, address, phone, logo_url, theme_color)
      VALUES (@name, @slug, @address, @phone, @logo_url, @theme_color)
    `).run({
      name: 'La Cucina Verde',
      slug: 'la-cucina-verde',
      address: '24 Olive Grove, London',
      phone: '+44 20 7946 0824',
      logo_url: '',
      theme_color: '#ffd166'
    });

    const restaurantId = restaurantInfo.lastInsertRowid;
    const categoryInsert = db.prepare(`
      INSERT INTO categories (restaurant_id, name, sort_order) VALUES (?, ?, ?)
    `);
    const categories = ['Starters', 'Mains', 'Pasta', 'Desserts'];
    const categoryIds = {};
    categories.forEach((name, index) => {
      categoryIds[name] = categoryInsert.run(restaurantId, name, index + 1).lastInsertRowid;
    });

    const dishInsert = db.prepare(`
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
    `);

    const samples = [
      {
        category: 'Starters',
        name: 'Burrata Caprese',
        description: 'Creamy burrata with heritage tomatoes, basil oil, and aged balsamic.',
        price: 9.5,
        emoji: '🍅',
        calories: 310,
        protein_g: 14,
        carbs_g: 12,
        fat_g: 24,
        fiber_g: 3,
        quantity_g: 220,
        is_vegetarian: 1,
        is_vegan: 0,
        is_gluten_free: 1,
        spice_level: 0,
        sort_order: 1,
        allergens: ['Milk']
      },
      {
        category: 'Mains',
        name: 'Tuscan Herb Chicken',
        description: 'Grilled free-range chicken with rosemary potatoes and lemon greens.',
        price: 18.75,
        emoji: '🍗',
        calories: 640,
        protein_g: 45,
        carbs_g: 38,
        fat_g: 32,
        fiber_g: 6,
        quantity_g: 420,
        is_vegetarian: 0,
        is_vegan: 0,
        is_gluten_free: 1,
        spice_level: 1,
        sort_order: 1,
        allergens: []
      },
      {
        category: 'Pasta',
        name: 'Truffle Tagliatelle',
        description: 'Fresh egg pasta tossed with wild mushrooms, parmesan, and black truffle.',
        price: 16.25,
        emoji: '🍝',
        calories: 720,
        protein_g: 22,
        carbs_g: 88,
        fat_g: 30,
        fiber_g: 7,
        quantity_g: 360,
        is_vegetarian: 1,
        is_vegan: 0,
        is_gluten_free: 0,
        spice_level: 0,
        sort_order: 1,
        allergens: ['Cereals containing gluten', 'Eggs', 'Milk']
      },
      {
        category: 'Desserts',
        name: 'Pistachio Tiramisu',
        description: 'Espresso-soaked savoiardi layered with mascarpone and pistachio crumb.',
        price: 8.25,
        emoji: '🍰',
        calories: 460,
        protein_g: 9,
        carbs_g: 48,
        fat_g: 25,
        fiber_g: 2,
        quantity_g: 180,
        is_vegetarian: 1,
        is_vegan: 0,
        is_gluten_free: 0,
        spice_level: 0,
        sort_order: 1,
        allergens: ['Cereals containing gluten', 'Eggs', 'Milk', 'Nuts']
      }
    ];

    samples.forEach((dish) => {
      const dishId = dishInsert.run({
        restaurant_id: restaurantId,
        category_id: categoryIds[dish.category],
        name: dish.name,
        description: dish.description,
        price: dish.price,
        currency: 'GBP',
        emoji: dish.emoji,
        image_url: '',
        ar_model_url: '',
        calories: dish.calories,
        protein_g: dish.protein_g,
        carbs_g: dish.carbs_g,
        fat_g: dish.fat_g,
        fiber_g: dish.fiber_g,
        quantity_g: dish.quantity_g,
        is_vegetarian: dish.is_vegetarian,
        is_vegan: dish.is_vegan,
        is_gluten_free: dish.is_gluten_free,
        spice_level: dish.spice_level,
        is_active: 1,
        sort_order: dish.sort_order
      }).lastInsertRowid;
      setDishAllergens(dishId, dish.allergens);
    });

    const tableInsert = db.prepare(`
      INSERT INTO tables (restaurant_id, table_number, label, qr_code_url)
      VALUES (?, ?, ?, ?)
    `);
    for (let table = 1; table <= 12; table += 1) {
      tableInsert.run(restaurantId, table, `Table ${table}`, '');
    }
  });

  tx();
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizeBoolean(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

function getOrCreateAllergen(name) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return null;
  const existing = db.prepare('SELECT id FROM allergens WHERE lower(name) = lower(?)').get(cleanName);
  if (existing) return existing.id;
  return db.prepare('INSERT INTO allergens (name, icon) VALUES (?, ?)').run(cleanName, '⚠️').lastInsertRowid;
}

function parseAllergenInput(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input.map((value) => String(value).trim()).filter(Boolean);
  return String(input)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function setDishAllergens(dishId, allergens) {
  const cleanAllergens = parseAllergenInput(allergens);
  const deleteStmt = db.prepare('DELETE FROM dish_allergens WHERE dish_id = ?');
  const insertStmt = db.prepare('INSERT OR IGNORE INTO dish_allergens (dish_id, allergen_id) VALUES (?, ?)');
  deleteStmt.run(dishId);
  cleanAllergens.forEach((allergen) => {
    const allergenId = Number(allergen) || getOrCreateAllergen(allergen);
    if (allergenId) insertStmt.run(dishId, allergenId);
  });
}

function getDishAllergens(dishId) {
  return db.prepare(`
    SELECT a.id, a.name, a.icon
    FROM allergens a
    JOIN dish_allergens da ON da.allergen_id = a.id
    WHERE da.dish_id = ?
    ORDER BY a.name
  `).all(dishId);
}

function mapDish(row) {
  if (!row) return null;
  return {
    ...row,
    price: Number(row.price),
    protein_g: Number(row.protein_g || 0),
    carbs_g: Number(row.carbs_g || 0),
    fat_g: Number(row.fat_g || 0),
    fiber_g: Number(row.fiber_g || 0),
    is_vegetarian: Boolean(row.is_vegetarian),
    is_vegan: Boolean(row.is_vegan),
    is_gluten_free: Boolean(row.is_gluten_free),
    is_active: Boolean(row.is_active),
    allergens: getDishAllergens(row.id)
  };
}

function success(data) {
  return { success: true, data };
}

function error(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = {
  db,
  initDb,
  slugify,
  normalizeBoolean,
  setDishAllergens,
  getDishAllergens,
  mapDish,
  success,
  error
};
