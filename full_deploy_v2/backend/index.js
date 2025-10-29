const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

const app = express();
app.use(cors());
app.use(express.json());

const DB_FILE = process.env.DB_FILE || './marketplace.db';
const JWT_SECRET = process.env.JWT_SECRET || 'change_me';
const db = new Database(DB_FILE);

function auth(req,res,next){
  const h = req.headers.authorization;
  if(!h) return res.status(401).json({error:'missing auth'});
  const tok = h.split(' ')[1];
  try{
    const user = jwt.verify(tok, JWT_SECRET);
    req.user = user;
    next();
  }catch(e){
    return res.status(401).json({error:'invalid token'});
  }
}

app.get('/', (req,res)=>res.json({ok:true, service:'marketplace-backend-v2'}));

/** AUTH **/
app.post('/api/register', async (req,res)=>{
  const {name,email,password,role} = req.body || {};
  if(!name||!email||!password) return res.status(400).json({error:'missing fields'});
  const exist = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if(exist) return res.status(400).json({error:'email exists'});
  const hash = await bcrypt.hash(password,10);
  const info = db.prepare('INSERT INTO users (name,email,password,role,created_at) VALUES (?,?,?,?,datetime("now"))').run(name,email,hash,role||'buyer');
  const user = {id:info.lastInsertRowid,name,email,role:role||'buyer'};
  const token = jwt.sign(user, JWT_SECRET);
  res.json({user, token});
});

app.post('/api/login', async (req,res)=>{
  const {email,password} = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if(!row) return res.status(400).json({error:'invalid'});
  const ok = await bcrypt.compare(password,row.password);
  if(!ok) return res.status(400).json({error:'invalid'});
  const user = {id:row.id,name:row.name,email:row.email,role:row.role};
  const token = jwt.sign(user, JWT_SECRET);
  res.json({user, token});
});

/** USERS (Profiles) **/
app.get('/api/users/:id', (req,res)=>{
  const u = db.prepare('SELECT id,name,email,role,bio,avatar,location,created_at FROM users WHERE id=?').get(req.params.id);
  if(!u) return res.status(404).json({error:'not found'});
  res.json(u);
});
app.put('/api/users/:id', auth, upload.single('avatar'), (req,res)=>{
  const id = Number(req.params.id);
  if(req.user.id !== id) return res.status(403).json({error:'not your profile'});
  const {name,bio,location} = req.body || {};
  let avatarData = null;
  if(req.file) avatarData = req.file.buffer.toString('base64');
  const existing = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if(!existing) return res.status(404).json({error:'not found'});
  const newName = name ?? existing.name;
  const newBio = bio ?? existing.bio;
  const newLoc = location ?? existing.location;
  const newAvatar = avatarData ?? existing.avatar;
  db.prepare('UPDATE users SET name=?, bio=?, location=?, avatar=? WHERE id=?').run(newName,newBio,newLoc,newAvatar,id);
  res.json({ok:true});
});

/** CATEGORIES (nested) **/
function buildTree(rows, parentId=null){
  return rows.filter(r=> (r.parent_id===parentId)).map(r=>({...r, children: buildTree(rows, r.id)}));
}
app.get('/api/categories', (req,res)=>{
  const rows = db.prepare('SELECT id,name,parent_id FROM categories ORDER BY name').all();
  const tree = buildTree(rows, null);
  res.json({flat: rows, tree});
});
app.post('/api/categories', auth, (req,res)=>{
  if(req.user.role !== 'admin') return res.status(403).json({error:'admin only'});
  const {name,parent_id} = req.body || {};
  if(!name) return res.status(400).json({error:'name required'});
  const info = db.prepare('INSERT INTO categories (name,parent_id) VALUES (?,?)').run(name, parent_id ?? null);
  res.json({id: info.lastInsertRowid, name, parent_id: parent_id ?? null});
});

/** LISTINGS + SEARCH **/
app.post('/api/listings', auth, upload.single('image'), (req,res)=>{
  if(req.user.role!=='seller') return res.status(403).json({error:'seller only'});
  const {title,description,price,category_id,auction} = req.body || {};
  let image = null;
  if(req.file) image = req.file.buffer.toString('base64');
  const info = db.prepare('INSERT INTO listings (seller_id,title,description,price,category_id,image,auction,created_at) VALUES (?,?,?,?,?,?,?,datetime("now"))')
    .run(req.user.id, title, description, price||0, category_id||null, image, auction?1:0);
  res.json({id: info.lastInsertRowid});
});

app.get('/api/listings', (req,res)=>{
  const {search, category_id, seller_id, page=1, page_size=20, sort} = req.query;
  const p = Math.max(1, Number(page));
  const ps = Math.min(100, Math.max(1, Number(page_size)));
  let where = [];
  let params = {};
  if(search){
    where.push('(l.title LIKE @q OR l.description LIKE @q OR u.name LIKE @q OR c.name LIKE @q)');
    params.q = `%${search}%`;
  }
  if(category_id){
    // include listings in subcategories too
    // gather all category ids in the subtree
    const all = db.prepare('SELECT id,parent_id FROM categories').all();
    function descendants(id){ const kids = all.filter(x=>x.parent_id===id).map(x=>x.id); return kids.concat(...kids.map(descendants)); }
    const ids = [Number(category_id), ...descendants(Number(category_id))];
    where.push(`(l.category_id IN (${ids.map((_,i)=>'@c'+i).join(',')}))`);
    ids.forEach((v,i)=> params['c'+i]=v);
  }
  if(seller_id){ where.push('l.seller_id=@seller_id'); params.seller_id = seller_id; }
  const order = sort==='price_asc' ? 'ORDER BY l.price ASC'
              : sort==='price_desc' ? 'ORDER BY l.price DESC'
              : 'ORDER BY l.created_at DESC';
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as n FROM listings l LEFT JOIN users u ON u.id=l.seller_id LEFT JOIN categories c ON c.id=l.category_id ${whereSql}`).get(params).n;
  const rows = db.prepare(`
    SELECT l.*, u.name as seller_name, c.name as category_name
    FROM listings l
    LEFT JOIN users u ON u.id=l.seller_id
    LEFT JOIN categories c ON c.id=l.category_id
    ${whereSql}
    ${order}
    LIMIT @limit OFFSET @offset
  `).all({...params, limit: ps, offset: (p-1)*ps});
  res.json({page:p, page_size:ps, total, items: rows});
});

app.get('/api/listings/:id', (req,res)=>{
  const id = req.params.id;
  const row = db.prepare(`
    SELECT l.*, u.name as seller_name, c.name as category_name
    FROM listings l
    LEFT JOIN users u ON u.id=l.seller_id
    LEFT JOIN categories c ON c.id=l.category_id
    WHERE l.id=?
  `).get(id);
  if(!row) return res.status(404).json({error:'not found'});
  res.json(row);
});

/** SELLER STOREFRONT **/
app.get('/api/sellers/:id/listings', (req,res)=>{
  const id = Number(req.params.id);
  const rows = db.prepare(`
    SELECT l.*, c.name as category_name, u.name as seller_name
    FROM listings l
    LEFT JOIN categories c ON c.id=l.category_id
    LEFT JOIN users u ON u.id=l.seller_id
    WHERE l.seller_id=?
    ORDER BY l.created_at DESC
  `).all(id);
  res.json(rows);
});

/** AUCTIONS (bids unchanged) **/
app.post('/api/auctions/:listingId/bid', auth, (req,res)=>{
  const listingId = Number(req.params.listingId);
  const {amount} = req.body || {};
  const listing = db.prepare('SELECT * FROM listings WHERE id=?').get(listingId);
  if(!listing) return res.status(404).json({error:'listing not found'});
  if(!listing.auction) return res.status(400).json({error:'not an auction'});
  const highest = db.prepare('SELECT MAX(amount) as m FROM bids WHERE listing_id=?').get(listingId).m || listing.price;
  if(Number(amount) <= highest) return res.status(400).json({error:'bid too low', highest});
  db.prepare('INSERT INTO bids (listing_id,bidder_id,amount,created_at) VALUES (?,?,?,datetime("now"))').run(listingId, req.user.id, amount);
  res.json({ok:true});
});
app.get('/api/auctions/:listingId/bids', (req,res)=>{
  const rows = db.prepare(`
    SELECT b.*, u.name as bidder_name
    FROM bids b LEFT JOIN users u ON u.id=b.bidder_id
    WHERE listing_id=? ORDER BY amount DESC
  `).all(req.params.listingId);
  res.json(rows);
});

/** WATCHLIST **/
app.post('/api/watchlist/:listingId', auth, (req,res)=>{
  const lid = Number(req.params.listingId);
  const exists = db.prepare('SELECT 1 FROM watchlist WHERE user_id=? AND listing_id=?').get(req.user.id, lid);
  if(exists) return res.json({ok:true}); // idempotent
  db.prepare('INSERT INTO watchlist (user_id, listing_id, created_at) VALUES (?,?,datetime("now"))').run(req.user.id, lid);
  res.json({ok:true});
});
app.delete('/api/watchlist/:listingId', auth, (req,res)=>{
  const lid = Number(req.params.listingId);
  db.prepare('DELETE FROM watchlist WHERE user_id=? AND listing_id=?').run(req.user.id, lid);
  res.json({ok:true});
});
app.get('/api/watchlist', auth, (req,res)=>{
  const rows = db.prepare(`
    SELECT l.*, c.name as category_name, u.name as seller_name
    FROM watchlist w
    JOIN listings l ON l.id=w.listing_id
    LEFT JOIN categories c ON c.id=l.category_id
    LEFT JOIN users u ON u.id=l.seller_id
    WHERE w.user_id=?
    ORDER BY w.created_at DESC
  `).all(req.user.id);
  res.json(rows);
});

/** IMAGES **/
app.get('/api/listings/:id/image', (req,res)=>{
  const row = db.prepare('SELECT image FROM listings WHERE id=?').get(req.params.id);
  if(!row || !row.image) return res.status(404).json({error:'no image'});
  const buf = Buffer.from(row.image,'base64');
  res.setHeader('Content-Type','image/png');
  res.send(buf);
});
app.get('/api/users/:id/avatar', (req,res)=>{
  const row = db.prepare('SELECT avatar FROM users WHERE id=?').get(req.params.id);
  if(!row || !row.avatar) return res.status(404).json({error:'no avatar'});
  const buf = Buffer.from(row.avatar,'base64');
  res.setHeader('Content-Type','image/png');
  res.send(buf);
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, ()=> console.log('backend v2 on', PORT));
