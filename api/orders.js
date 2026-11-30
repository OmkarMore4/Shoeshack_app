import app from "./index.js";

export default function handler(req, res) {
  req.url = "/api/orders";
  return app(req, res);
}
