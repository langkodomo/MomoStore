require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const helmet = require("helmet");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const multer = require("multer");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET must be at least 32 characters. Set it in .env.");
}

const pool = mysql.createPool({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME, waitForConnections: true,
  connectionLimit: 10, charset: "utf8mb4"
});
const sessionStore = new MySQLStore({}, pool);

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"], imgSrc: ["'self'", "data:"],
      scriptSrc: ["'self'"], connectSrc: ["'self'"], objectSrc: ["'none'"],
      frameAncestors: ["'none'"], upgradeInsecureRequests: isProd ? [] : null
    }
  }
}));
app.use(express.json({ limit: "30kb" }));
app.use(express.urlencoded({ extended: false, limit: "30kb" }));
app.use(session({
  name: "momo.sid", secret: process.env.SESSION_SECRET, store: sessionStore,
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: isProd, sameSite: "lax", maxAge: 1000 * 60 * 60 * 8 }
}));

const uploadsDir = path.join(__dirname, "uploads");
const proofsDir = path.join(__dirname, "private-proofs");
fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(proofsDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
});
const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    cb(allowed.includes(file.mimetype) ? null : new Error("Only JPG, PNG, or WEBP images are allowed."), allowed.includes(file.mimetype));
  }
});
const proofStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, proofsDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
});
const proofUpload = multer({
  storage: proofStorage,
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    cb(allowed.includes(file.mimetype) ? null : new Error("Only JPG, PNG, or WEBP images are allowed."), allowed.includes(file.mimetype));
  }
});

const publicLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: "draft-7", legacyHeaders: false });
const orderLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, message: { error: "Too many order attempts. Please try again later." } });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, message: { error: "Too many login attempts. Try again later." } });
app.use("/api", publicLimiter);

async function getSettings() {
  const [rows] = await pool.query("SELECT setting_key, setting_value FROM settings");
  return Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value]));
}
function requireAdmin(req, res, next) {
  if (!req.session.adminId) return res.status(401).json({ error: "Admin login required." });
  next();
}
function cleanText(v, max) { return String(v || "").trim().slice(0, max); }
function money(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function telegramEscape(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
async function notifyTelegram(order) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;
  const text = [
    "<b>New custom order</b>",
    `<b>Order:</b> <code>${telegramEscape(order.orderCode)}</code>`,
    `<b>Roblox username:</b> ${telegramEscape(order.username)}`,
    `<b>Quantity:</b> ${Number(order.amount).toLocaleString()} Robux`,
    `<b>Total:</b> $${Number(order.totalUsd).toFixed(2)} / ${Number(order.totalKhr).toLocaleString()} KHR`,
    `<b>Payment:</b> ${telegramEscape(order.paymentMethod)}`
  ].join("\n");
  const response = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ chat_id: chatId, text, parse_mode: "HTML" })
  });
  if (!response.ok) throw new Error(`Telegram notification failed with HTTP ${response.status}`);
}

app.get("/api/store", async (_req, res) => {
  try {
    const s = await getSettings();
    res.json({
      storeName: s.store_name || "Momo Store",
      unitPriceUsd: Number(s.unit_price_usd || 0.01),
      usdToKhr: Number(s.usd_to_khr || process.env.USD_TO_KHR || 4100),
      notice: s.store_notice || "",
      paymentMethods: [
        { name: "ABA KHQR", qr: s.aba_qr_path || "" },
        { name: "ACLEDA KHQR", qr: s.acleda_qr_path || "" },
        { name: "Wing KHQR", qr: s.wing_qr_path || "" }
      ],
      supportTelegram: s.support_telegram || ""
    });
  } catch { res.status(500).json({ error: "Could not load store settings." }); }
});

app.post("/api/orders", orderLimiter, async (req, res) => {
  try {
    const username = cleanText(req.body.username, 40);
    const amount = Number(req.body.amount);
    const currency = req.body.currency === "KHR" ? "KHR" : "USD";
    const method = req.body.paymentMethod;
    if (!/^[A-Za-z0-9_]{3,40}$/.test(username)) return res.status(400).json({ error: "Enter a valid Roblox username (3–40 letters, numbers, or underscores)." });
    if (!Number.isInteger(amount) || amount < 10 || amount > 100000) return res.status(400).json({ error: "Robux quantity must be a whole number between 10 and 100,000." });
    if (!["ABA KHQR", "ACLEDA KHQR", "Wing KHQR"].includes(method)) return res.status(400).json({ error: "Choose a valid payment method." });
    const s = await getSettings();
    const unit = Number(s.unit_price_usd || 0.01);
    const fx = Number(s.usd_to_khr || process.env.USD_TO_KHR || 4100);
    if (!Number.isFinite(unit) || unit <= 0 || !Number.isFinite(fx) || fx <= 0) throw new Error("Invalid store pricing settings");
    const totalUsd = money(amount * unit);
    const totalKhr = Math.round(totalUsd * fx);
    const code = "MM" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();
    const [result] = await pool.execute(
      `INSERT INTO orders(order_code,roblox_username,robux_amount,unit_price_usd,total_usd,total_khr,currency,payment_method)
       VALUES(?,?,?,?,?,?,?,?)`,
      [code, username, amount, unit, totalUsd, totalKhr, currency, method]
    );
    notifyTelegram({ orderCode: code, username, amount, totalUsd, totalKhr, paymentMethod: method })
      .catch(e => console.error(e.message));
    res.status(201).json({ orderCode: code, totalUsd, totalKhr, currency, message: "Order created. Follow the payment instructions and submit your proof." });
  } catch (e) { console.error(e); res.status(500).json({ error: "Could not create order." }); }
});

app.post("/api/orders/:code/proof", proofUpload.single("proof"), async (req, res) => {
  try {
    const code = cleanText(req.params.code, 24);
    if (!req.file) return res.status(400).json({ error: "Please attach a payment screenshot." });
    const reference = cleanText(req.body.reference, 100);
    const [rows] = await pool.execute("SELECT id,status FROM orders WHERE order_code=?", [code]);
    if (!rows.length) { fs.unlinkSync(req.file.path); return res.status(404).json({ error: "Order not found." }); }
    if (!["pending_payment", "payment_review"].includes(rows[0].status)) {
      fs.unlinkSync(req.file.path); return res.status(409).json({ error: "This order is no longer accepting payment proof." });
    }
    const rel = path.basename(req.file.filename);
    await pool.execute("UPDATE orders SET proof_file=?,payment_reference=?,status='payment_review' WHERE id=?", [rel, reference || null, rows[0].id]);
    res.json({ message: "Payment proof submitted for admin review." });
  } catch (e) { console.error(e); res.status(500).json({ error: "Could not submit payment proof." }); }
});

app.get("/api/orders/:code", async (req, res) => {
  const code = cleanText(req.params.code, 24);
  const [rows] = await pool.execute(
    "SELECT order_code,roblox_username,robux_amount,total_usd,total_khr,currency,payment_method,status,created_at,updated_at FROM orders WHERE order_code=?",
    [code]
  );
  if (!rows.length) return res.status(404).json({ error: "Order not found." });
  res.json(rows[0]);
});

app.post("/api/admin/login", loginLimiter, async (req, res) => {
  try {
    const username = cleanText(req.body.username, 60);
    const password = String(req.body.password || "");
    const [rows] = await pool.execute("SELECT id,password_hash FROM admins WHERE username=?", [username]);
    const ok = rows.length && await bcrypt.compare(password, rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: "Invalid username or password." });
    await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    req.session.adminId = rows[0].id;
    req.session.adminUsername = username;
    // Persist before responding so the follow-up /api/admin/me request cannot
    // race the MySQL session store and make a successful login look failed.
    await new Promise((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));
    res.json({ username });
  } catch { res.status(500).json({ error: "Login failed." }); }
});
app.post("/api/admin/logout", requireAdmin, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/admin/me", requireAdmin, (req, res) => res.json({ username: req.session.adminUsername }));

app.get("/api/admin/proofs/:filename", requireAdmin, (req, res) => {
  const filename = path.basename(req.params.filename);
  const fullPath = path.join(proofsDir, filename);
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: "Proof not found." });
  res.sendFile(fullPath);
});
app.get("/api/admin/dashboard", requireAdmin, async (_req, res) => {
  const [[counts]] = await pool.query(`SELECT COUNT(*) total,
    SUM(status='pending_payment') pending, SUM(status='payment_review') review,
    SUM(status='completed') completed, COALESCE(SUM(CASE WHEN status='completed' THEN total_usd ELSE 0 END),0) revenue
    FROM orders`);
  const [orders] = await pool.query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 100");
  res.json({ counts, orders });
});
app.patch("/api/admin/orders/:id", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status;
  const note = cleanText(req.body.note, 500);
  const allowed = ["pending_payment","payment_review","paid","processing","completed","cancelled","refunded"];
  if (!Number.isInteger(id) || !allowed.includes(status)) return res.status(400).json({ error: "Invalid order update." });
  const [result] = await pool.execute("UPDATE orders SET status=?,admin_note=? WHERE id=?", [status, note || null, id]);
  if (!result.affectedRows) return res.status(404).json({ error: "Order not found." });
  res.json({ ok: true });
});
app.put("/api/admin/settings", requireAdmin, async (req, res) => {
  const allowed = ["store_name","unit_price_usd","usd_to_khr","currency_default","store_notice","support_telegram","aba_qr_path","acleda_qr_path","wing_qr_path"];
  const entries = Object.entries(req.body || {}).filter(([k]) => allowed.includes(k));
  for (const [key, value] of entries) {
    const v = cleanText(value, key === "store_notice" ? 500 : 180);
    if (key === "unit_price_usd" && (!Number.isFinite(Number(v)) || Number(v) <= 0)) return res.status(400).json({ error: "Unit price must be greater than zero." });
    if (key === "usd_to_khr" && (!Number.isFinite(Number(v)) || Number(v) <= 0)) return res.status(400).json({ error: "Exchange rate must be greater than zero." });
    await pool.execute("INSERT INTO settings(setting_key,setting_value) VALUES(?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)", [key, v]);
  }
  res.json({ ok: true });
});
app.post("/api/admin/qr/:method", requireAdmin, upload.single("qr"), async (req, res) => {
  const map = { aba: "aba_qr_path", acleda: "acleda_qr_path", wing: "wing_qr_path" };
  const key = map[req.params.method];
  if (!key) return res.status(400).json({ error: "Invalid payment method." });
  if (!req.file) return res.status(400).json({ error: "Choose a QR image." });
  const rel = "/uploads/" + path.basename(req.file.filename);
  await pool.execute("INSERT INTO settings(setting_key,setting_value) VALUES(?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)", [key, rel]);
  res.json({ path: rel });
});

app.use("/uploads", express.static(uploadsDir, { dotfiles: "deny", index: false, maxAge: isProd ? "1h" : 0 }));
app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, _req, res, _next) => {
  console.error(err.message);
  res.status(400).json({ error: err.message || "Request error." });
});

app.listen(PORT, () => console.log(`Momo Store running on ${PORT}`));
