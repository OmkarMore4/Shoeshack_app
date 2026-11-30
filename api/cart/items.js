import app from "../index.js";

export default function handler(req, res) {
  req.url = "/api/cart/items";
  return app(req, res);
}
