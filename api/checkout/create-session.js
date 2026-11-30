import app from "../index.js";

export default function handler(req, res) {
  req.url = "/api/checkout/create-session";
  return app(req, res);
}
