const Database = require('better-sqlite3');
const bcrypt = require('bcrypt');
const db = new Database(process.env.DB_FILE || './marketplace.db');

function ensureUser(name,email,password,role){
  const e = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if(e) return e.id;
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name,email,password,role,created_at) VALUES (?,?,?,?,datetime("now"))').run(name,email,hash,role);
  return info.lastInsertRowid;
}

function ensureCategory(name,parent_id=null){
  const e = db.prepare('SELECT id FROM categories WHERE name=? AND ifnull(parent_id,"")=ifnull(?, "")').get(name,parent_id);
  if(e) return e.id;
  const info = db.prepare('INSERT INTO categories (name,parent_id) VALUES (?,?)').run(name,parent_id);
  return info.lastInsertRowid;
}

const adminId = ensureUser('Admin','admin@example.com','adminpass','admin');
const sellerId = ensureUser('Demo Seller','seller@example.com','pass','seller');
const buyerId = ensureUser('Demo Buyer','buyer@example.com','pass','buyer');

// Categories tree (like eBay-ish)
const electronics = ensureCategory('Electronics', null);
const phones = ensureCategory('Cell Phones & Smartphones', electronics);
const computers = ensureCategory('Computers/Tablets & Networking', electronics);
const fashion = ensureCategory('Fashion', null);
const mens = ensureCategory("Men's Clothing", fashion);
const womens = ensureCategory("Women's Clothing", fashion);

function ensureListing(seller_id,title,cat,price,auction){
  const e = db.prepare('SELECT id FROM listings WHERE title=?').get(title);
  if(e) return e.id;
  const info = db.prepare('INSERT INTO listings (seller_id,title,description,price,category_id,auction,created_at) VALUES (?,?,?,?,?,?,datetime("now"))')
    .run(seller_id, title, title + ' description', price, cat, auction?1:0);
  return info.lastInsertRowid;
}

ensureListing(sellerId,'iPhone 13 Pro', phones, 499, 1);
ensureListing(sellerId,'MacBook Air M1', computers, 699, 0);
ensureListing(sellerId,'Men T-Shirt Large', mens, 15, 0);
ensureListing(sellerId,'Women Dress Medium', womens, 39, 1);

console.log('seed complete');
