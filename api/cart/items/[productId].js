import app from "../../index.js";

export default function handler(req, res) {
  const productId = Array.isArray(req.query?.productId)
    ? req.query.productId[0]
    : req.query?.productId;

  if (!productId) return res.status(400).json({ error: "Missing product ID." });

  const queryIndex = typeof req.url === "string" ? req.url.indexOf("?") : -1;
  const queryString = queryIndex >= 0 ? req.url.slice(queryIndex) : "";
  req.url = `/api/cart/items/${encodeURIComponent(productId)}${queryString}`;

  return app(req, res);
}
