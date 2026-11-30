# ShoeShack API folder

This folder is built from the current public ShoeShack_app API source and adds explicit Vercel route adapters for each API endpoint.

## Installation

1. Back up your current repository `api` folder first (download it or rename it locally).
2. Replace the repository's existing `api` folder with the contents of this `api` folder.
3. Do not change `package.json` or your Vercel environment variables for this replacement.
4. Commit the replacement to the `main` branch and wait for Vercel to finish deploying.

## Routes included

- GET `/api/health`
- GET `/api/products`
- POST `/api/auth/register`
- POST `/api/auth/login`
- GET `/api/auth/me`
- POST `/api/auth/logout`
- GET `/api/cart`
- POST `/api/cart/items`
- PATCH `/api/cart/items/:productId`
- DELETE `/api/cart/items/:productId?size=...`
- POST `/api/checkout/create-session`
- POST `/api/checkout/confirm`
- GET `/api/orders`

## Required Vercel environment variables

- `MONGODB_URI`
- `JWT_SECRET`
- `STRIPE_SECRET_KEY`
- `APP_URL` (your deployed site origin, e.g. `https://shoeshack-three.vercel.app`)

Never put secrets in frontend JavaScript or commit them to GitHub.

## Important

This folder does not contain real Stripe keys, MongoDB credentials, or JWT secrets. Keep those in Vercel Project Settings > Environment Variables.

After deployment, test `/api/health` first, then signup and login. If a deployment fails, check Vercel's build and function logs before retrying.
