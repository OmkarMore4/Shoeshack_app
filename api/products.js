import app from "./index.js";

export default function handler(req, res) {
  req.url = "/api/products";
  return app(req, res);
}
