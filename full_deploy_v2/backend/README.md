# Marketplace Backend v2

Features:
- Search across title/description/seller/category
- Nested categories (parent_id) + tree response
- Seller storefront: `/api/sellers/:id/listings`
- User profiles: GET/PUT `/api/users/:id` (+ avatar upload)
- Watchlist: POST/DELETE/GET endpoints
- Auctions & bids (same as v1)
- Pagination & sorting for listings

## Run locally
```
npm install
npm run migrate
npm run seed   # optional demo data
JWT_SECRET=change_me npm start
```

## Render
- Build: `npm install`
- Start: `node index.js`
- Env: `JWT_SECRET` (required), optional `DB_FILE`
- One-time seeds: `npm run migrate && npm run seed` via shell or postdeploy
