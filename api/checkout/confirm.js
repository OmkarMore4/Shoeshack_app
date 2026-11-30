import app from "../index.js";

export default function handler(req, res) {
  req.url = "/api/checkout/confirm";
  return app(req, res);
}
