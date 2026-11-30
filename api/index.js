import express from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import Stripe from "stripe";

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const required = ["MONGODB_URI", "JWT_SECRET"];

function configCheck() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  }
}

let dbPromise;

async function connectDB() {
  configCheck();

  if (mongoose.connection.readyState === 1) return;

  if (!dbPromise) {
    dbPromise = mongoose
      .connect(process.env.MONGODB_URI, { bufferCommands: false })
      .catch((error) => {
        dbPromise = null;
        throw error;
      });
  }

  await dbPromise;
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true }
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    category: { type: String, enum: ["Men", "Women", "Kids"], required: true },
    description: String,
    price: { type: Number, required: true, min: 0 },
    image: String,
    sizes: [String],
    featured: { type: Boolean, default: false },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", unique: true, required: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
        quantity: { type: Number, min: 1, default: 1 },
        size: String
      }
    ]
  },
  { timestamps: true }
);

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    items: [
      {
        productId: String,
        name: String,
        image: String,
        price: Number,
        quantity: Number,
        size: String
      }
    ],
    total: Number,
    currency: { type: String, default: "usd" },
    status: { type: String, enum: ["pending", "paid", "failed"], default: "pending" },
    stripeSessionId: { type: String, unique: true, sparse: true }
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model("User", userSchema);
const Product = mongoose.models.Product || mongoose.model("Product", productSchema);
const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);
const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);

const seedProducts = [
  ["Air Max Pulse", "Men", "Lightweight everyday sneaker with a bold streetwear profile.", 119.99, "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900", "7,8,9,10,11"],
  ["Street Court Classic", "Men", "A clean court-inspired silhouette for everyday wear.", 89.99, "https://images.unsplash.com/photo-1495555961986-6d4c1ecb7be3?w=900", "7,8,9,10,11"],
  ["Urban Runner", "Men", "Comfort-led running style with a modern finish.", 104.99, "https://images.unsplash.com/photo-1460353581641-37baddab0fa2?w=900", "7,8,9,10"],
  ["Cloud Walk", "Women", "A versatile sneaker made for all-day comfort.", 99.99, "https://images.unsplash.com/photo-1543163521-1bf539c55dd2?w=900", "5,6,7,8,9"],
  ["Retro Low", "Women", "Retro-inspired low tops with a minimalist look.", 94.99, "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900", "5,6,7,8"],
  ["Everyday Flex", "Women", "A flexible everyday pair with a cushioned feel.", 79.99, "https://images.unsplash.com/photo-1495555961986-6d4c1ecb7be3?w=900", "5,6,7,8"],
  ["Mini Dash", "Kids", "Easy-going sneakers for little adventures.", 54.99, "https://images.unsplash.com/photo-1514989940723-e8e51635b782?w=900", "1,2,3,4,5"],
  ["Junior Street", "Kids", "A street-style look designed for everyday play.", 59.99, "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=900", "1,2,3,4,5"],
  ["Play Runner", "Kids", "A lightweight pair for active days.", 49.99, "https://images.unsplash.com/photo-1495555961986-6d4c1ecb7be3?w=900", "1,2,3,4,5"]
];

async function seedIfEmpty() {
  if ((await Product.estimatedDocumentCount()) === 0) {
    const docs = seedProducts.map((product, index) => ({
      name: product[0],
      category: product[1],
      description: product[2],
      price: product[3],
      image: product[4],
      sizes: product[5].split(","),
      featured: index === 0
    }));

    if (docs.length) await Product.insertMany(docs);
  }
}

function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("Stripe is not configured. Add STRIPE_SECRET_KEY in Vercel environment variables.");
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/"
  };
}

function auth(req, res, next) {
  const token = req.cookies.shoeshack_token;

  if (!token) {
    return res.status(401).json({ error: "Please log in to continue." });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.clearCookie("shoeshack_token", { path: "/" });
    return res.status(401).json({ error: "Your session expired. Please log in again." });
  }
}

const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

app.get("/api/health", asyncRoute(async (req, res) => {
  await connectDB();
  res.json({ ok: true, service: "ShoeShack API", database: "connected" });
}));

app.get("/api/products", asyncRoute(async (req, res) => {
  await connectDB();
  await seedIfEmpty();

  const filter = { active: true };
  if (req.query.category && ["Men", "Women", "Kids"].includes(req.query.category)) {
    filter.category = req.query.category;
  }

  const products = await Product.find(filter).sort({ featured: -1, createdAt: 1 }).lean();
  res.json({ products });
}));

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  await connectDB();

  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: "Enter a name between 2 and 80 characters." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }
  if (await User.exists({ email })) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12)
  });

  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.cookie("shoeshack_token", token, cookieOptions())
    .status(201)
    .json({ user: { id: user.id, name: user.name, email: user.email } });
}));

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  await connectDB();

  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = await User.findOne({ email });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.cookie("shoeshack_token", token, cookieOptions())
    .json({ user: { id: user.id, name: user.name, email: user.email } });
}));

app.get("/api/auth/me", auth, asyncRoute(async (req, res) => {
  await connectDB();
  const user = await User.findById(req.user.id).select("name email");

  if (!user) return res.status(401).json({ error: "Account not found." });

  res.json({ user: { id: user.id, name: user.name, email: user.email } });
}));

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("shoeshack_token", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  });
  res.json({ ok: true });
});

async function getCart(userId) {
  let cart = await Cart.findOne({ user: userId }).populate("items.product");
  if (!cart) cart = await Cart.create({ user: userId, items: [] });
  cart.items = cart.items.filter((item) => item.product && item.product.active);
  return cart;
}

function cartPayload(cart) {
  const items = cart.items.map((item) => ({
    product: {
      id: item.product.id,
      name: item.product.name,
      category: item.product.category,
      price: item.product.price,
      image: item.product.image,
      description: item.product.description
    },
    quantity: item.quantity,
    size: item.size || ""
  }));

  return {
    items,
    total: items.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    count: items.reduce((sum, item) => sum + item.quantity, 0)
  };
}

app.get("/api/cart", auth, asyncRoute(async (req, res) => {
  await connectDB();
  res.json(cartPayload(await getCart(req.user.id)));
}));

app.post("/api/cart/items", auth, asyncRoute(async (req, res) => {
  await connectDB();

  const { productId, size } = req.body;
  const product = await Product.findOne({ _id: productId, active: true });

  if (!product) return res.status(404).json({ error: "Product not found." });
  if (size && !product.sizes.includes(String(size))) {
    return res.status(400).json({ error: "Please select an available size." });
  }

  const cart = await getCart(req.user.id);
  const existing = cart.items.find(
    (item) => item.product && item.product.id === product.id && (item.size || "") === (size || "")
  );

  if (existing) existing.quantity += 1;
  else cart.items.push({ product: product.id, quantity: 1, size: size || "" });

  await cart.save();
  res.json(cartPayload(await getCart(req.user.id)));
}));

app.patch("/api/cart/items/:productId", auth, asyncRoute(async (req, res) => {
  await connectDB();

  const quantity = Number(req.body.quantity);
  const size = String(req.body.size || "");

  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
    return res.status(400).json({ error: "Quantity must be between 0 and 20." });
  }

  const cart = await getCart(req.user.id);
  const item = cart.items.find(
    (entry) => entry.product && entry.product.id === req.params.productId && (entry.size || "") === size
  );

  if (!item) return res.status(404).json({ error: "Cart item not found." });

  if (quantity === 0) cart.items = cart.items.filter((entry) => entry !== item);
  else item.quantity = quantity;

  await cart.save();
  res.json(cartPayload(await getCart(req.user.id)));
}));

app.delete("/api/cart/items/:productId", auth, asyncRoute(async (req, res) => {
  await connectDB();

  const size = String(req.query.size || "");
  const cart = await getCart(req.user.id);

  cart.items = cart.items.filter(
    (item) => !(item.product && item.product.id === req.params.productId && (item.size || "") === size)
  );

  await cart.save();
  res.json(cartPayload(await getCart(req.user.id)));
}));

app.post("/api/checkout/create-session", auth, asyncRoute(async (req, res) => {
  await connectDB();

  const cart = await getCart(req.user.id);
  const payload = cartPayload(cart);

  if (!payload.items.length) return res.status(400).json({ error: "Your cart is empty." });

  const origin = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
  const line_items = payload.items.map((item) => ({
    quantity: item.quantity,
    price_data: {
      currency: "usd",
      unit_amount: Math.round(item.product.price * 100),
      product_data: {
        name: `${item.product.name}${item.size ? ` (Size ${item.size})` : ""}`,
        images: item.product.image?.startsWith("https://") ? [item.product.image] : []
      }
    }
  }));

  const session = await stripeClient().checkout.sessions.create({
    mode: "payment",
    line_items,
    success_url: `${origin}/success.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cart.html?cancelled=1`,
    metadata: { userId: req.user.id }
  });

  await Order.create({
    user: req.user.id,
    items: payload.items.map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      image: item.product.image,
      price: item.product.price,
      quantity: item.quantity,
      size: item.size
    })),
    total: payload.total,
    stripeSessionId: session.id,
    status: "pending"
  });

  res.json({ url: session.url });
}));

app.post("/api/checkout/confirm", auth, asyncRoute(async (req, res) => {
  await connectDB();

  const sessionId = String(req.body.sessionId || "");
  if (!sessionId) return res.status(400).json({ error: "Missing checkout session." });

  const session = await stripeClient().checkout.sessions.retrieve(sessionId);

  if (session.metadata?.userId !== req.user.id) {
    return res.status(403).json({ error: "This payment does not belong to your account." });
  }
  if (session.payment_status !== "paid") {
    return res.status(409).json({ error: "Payment has not been confirmed yet." });
  }

  const order = await Order.findOneAndUpdate(
    { stripeSessionId: session.id, user: req.user.id },
    { status: "paid" },
    { new: true }
  );

  await Cart.findOneAndUpdate({ user: req.user.id }, { $set: { items: [] } });
  res.json({ ok: true, orderId: order?.id });
}));

app.get("/api/orders", auth, asyncRoute(async (req, res) => {
  await connectDB();
  const orders = await Order.find({ user: req.user.id, status: "paid" })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ orders });
}));

app.use((error, req, res, next) => {
  console.error("ShoeShack API error:", error.message);
  res.status(500).json({
    error: process.env.NODE_ENV === "production"
      ? "Something went wrong. Please try again."
      : error.message
  });
});

export default app;
