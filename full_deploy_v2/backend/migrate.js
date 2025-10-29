const Database = require('better-sqlite3');
const db = new Database(process.env.DB_FILE || './marketplace.db');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT UNIQUE,
  password TEXT,
  role TEXT,
  bio TEXT,
  avatar TEXT,
  location TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  parent_id INTEGER
);
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id INTEGER,
  title TEXT,
  description TEXT,
  price REAL,
  category_id INTEGER,
  image TEXT,
  auction INTEGER DEFAULT 0,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS bids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id INTEGER,
  bidder_id INTEGER,
  amount REAL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS watchlist (
  user_id INTEGER,
  listing_id INTEGER,
  created_at TEXT,
  PRIMARY KEY (user_id, listing_id)
);
`);

console.log('migrations completed');
