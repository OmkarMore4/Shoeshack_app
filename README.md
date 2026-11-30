# ShoeShack — Vercel + MongoDB Atlas

A deployment-oriented migration of the supplied PHP/MySQL ShoeShack project to **Node.js + Express + MongoDB Atlas + Vercel + Stripe Checkout**. The storefront keeps the ShoeShack streetwear identity and core shopping flow, while replacing the PHP/MySQL backend.

## Features
- Responsive storefront with Men, Women and Kids collections
- Product catalogue stored in MongoDB; sample catalogue is inserted automatically when the products collection is empty
- Registration/login with bcrypt password hashing and signed HTTP-only cookie sessions
- User-specific cart with size selection, quantity updates and removal
- Stripe-hosted Checkout Session creation
- Payment confirmation by retrieving the Checkout Session from Stripe before marking an order paid
- Orders stored in MongoDB
- Vercel serverless Express API

## Important source-project notes
The uploaded ZIP did not contain a SQL export or product seed data. The new app seeds a small illustrative product catalogue on first catalogue access. Replace these sample products with your own real catalogue before public launch. The original PHP application stored plaintext passwords; this migration does **not** carry those insecure passwords forward. Existing accounts must register again unless you separately migrate verified users and reset their passwords. The old Stripe code used USD, so this project retains USD pricing.

## Requirements
- Node.js 20+
- MongoDB Atlas cluster and database user
- Vercel account / CLI
- Stripe account (start with test keys)

## Run locally
1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`
3. Fill `MONGODB_URI`, a long random `JWT_SECRET`, `STRIPE_SECRET_KEY`, and `APP_URL=http://localhost:3000`
4. Run `npm start`
5. Open `http://localhost:3000`

For local development, install the Vercel CLI (`npm i -g vercel`) and run `vercel dev` if you want to test Vercel routing locally. Use `vercel dev` for local testing because it serves both the static pages and the `/api` serverless function.

## MongoDB Atlas setup
1. Create a free/shared cluster in MongoDB Atlas.
2. Create a database user with a strong password.
3. In Network Access, allow Vercel's outbound connections. For initial testing you may temporarily allow `0.0.0.0/0`; use the narrowest supported access policy for your production setup and review Atlas network access documentation.
4. Copy the Node.js driver connection string and replace username/password. Use database name `shoeshack`.

## Vercel deployment
1. Push this folder to a new GitHub repository.
2. In Vercel, choose **Add New → Project**, import the repository.
3. Keep the project root as the repository root. Vercel automatically serves the root-level HTML/CSS/JS files and deploys `api/index.js` as a Node.js function.
4. Add these Project Environment Variables for Production (and Preview if needed):
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `STRIPE_SECRET_KEY`
   - `APP_URL` (your deployed `https://...vercel.app` URL)
   - `STRIPE_WEBHOOK_SECRET` (optional; webhook endpoint is not included in this starter)
5. Deploy. After deployment, open `/api/health`; it should report `{"ok":true,"service":"ShoeShack API","database":"connected"}`.
6. Test registration, login, add-to-cart, cart quantity changes and Stripe test checkout.

## Stripe
- Add a Stripe test secret key as `STRIPE_SECRET_KEY`.
- The app creates Stripe-hosted Checkout Sessions and sends the customer to Stripe's hosted page.
- After redirect, the success page retrieves the Checkout Session server-side and checks `payment_status` before marking the order paid and clearing the cart.
- For production-grade fulfillment, add and verify a Stripe webhook (`checkout.session.completed`) as the authoritative payment event. The success-page confirmation is useful for the customer return flow but is not a substitute for webhook fulfillment.
- Set `APP_URL` exactly to the deployed origin, with no trailing slash.

## API endpoints
- `GET /api/health`
- `GET /api/products?category=Men|Women|Kids`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/cart`
- `POST /api/cart/items` `{ "productId": "...", "size": "9" }`
- `PATCH /api/cart/items/:productId` `{ "quantity": 2, "size": "9" }`
- `DELETE /api/cart/items/:productId?size=9`
- `POST /api/checkout/create-session`
- `POST /api/checkout/confirm` `{ "sessionId": "cs_..." }`
- `GET /api/orders`

## Before going live
- Replace sample products/images/prices with authorized catalogue assets and real product details.
- Configure Stripe live keys only after successful test payments and webhook implementation.
- Add shipping, tax, refund, privacy, terms and contact policies.
- Add rate limiting, CSRF/origin protections, account recovery and email verification.
- Configure production MongoDB network access and backups.
- Verify currency, shipping regions, tax handling and legal requirements for the markets you serve.
- Do not commit `.env` or expose secret keys in browser JavaScript.
