# Marketplace v2 (Full Deploy)

This package contains:
- backend/ (Express + SQLite) — v2 features
- frontend/ (Vite + React)

## Render: Two services from one repo (or separate repos)

### Backend (Web Service)
- Build: `npm install`
- Start: `node index.js`
- Environment:
  - `JWT_SECRET` = set a strong secret
  - optional: `DB_FILE` = ./marketplace.db
- One-time: open Shell → `npm run migrate && npm run seed`

### Frontend (Static Site)
- Build: `npm install && npm run build`
- Publish directory: `dist`
- Environment:
  - `VITE_API_URL` = https://<your-backend-service>.onrender.com

## Key Endpoints
- Search & list: `GET /api/listings?search=&category_id=&seller_id=&page=&page_size=&sort=price_asc|price_desc`
- Categories: `GET /api/categories` (flat + tree), `POST /api/categories` (admin)
- Seller storefront: `GET /api/sellers/:id/listings`
- User profiles: `GET /api/users/:id`, `PUT /api/users/:id` (avatar upload)
- Watchlist: `POST/DELETE /api/watchlist/:listingId`, `GET /api/watchlist`
- Auctions: `POST /api/auctions/:listingId/bid`, `GET /api/auctions/:listingId/bids`

## Notes
- Images & avatars stored as base64 for demo → replace with S3 in production.
- Use managed DB for production; add validation/rate-limits for security.
