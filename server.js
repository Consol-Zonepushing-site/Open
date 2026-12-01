require("dotenv").config();

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const nodemailer = require("nodemailer");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://accounts.google.com", "https://cdn.jsdelivr.net"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://accounts.google.com"],
      frameSrc: ["https://accounts.google.com"]
    }
  }
}));
app.use(express.json({ limit: "30kb" }));
app.use(session({
  name: "ff_admin_session",
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    maxAge: 1000 * 60 * 60 * 8
  }
}));
app.use(express.static(path.join(__dirname, "public")));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 90, standardHeaders: true, legacyHeaders: false });
const otpStore = new Map(); // Starter implementation; use Redis/database storage for multi-instance production.

function adminEmails() {
  return (process.env.ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
}
function requireAdmin(req, res, next) {
  if (req.session && req.session.admin && adminEmails().includes(req.session.admin.email)) return next();
  return res.status(401).json({ error: "Admin login required." });
}
function safeText(value, max = 160) {
  return String(value ?? "").trim().slice(0, max);
}
function nodemailerTransport() {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) throw new Error("Email sender is not configured.");
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    secure: String(process.env.SMTP_SECURE || "true") === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}
function nocodbConfig() {
  const base = (process.env.NOCODB_BASE_URL || "https://app.nocodb.com").replace(/\/$/, "");
  const token = process.env.NOCODB_API_TOKEN;
  if (!token) throw new Error("NocoDB API token is not configured on the server.");
  return { base, token };
}
const TABLES = {
  players: () => process.env.NOCODB_PLAYERS_TABLE_ID,
  orders: () => process.env.NOCODB_ORDERS_TABLE_ID,
  products: () => process.env.NOCODB_PRODUCTS_TABLE_ID
};
async function ncRequest(table, method = "GET", payload = undefined, query = "") {
  const tableId = TABLES[table]?.();
  if (!tableId) throw new Error(`Missing NocoDB table ID for ${table}.`);
  const { base, token } = nocodbConfig();
  const url = `${base}/api/v2/tables/${encodeURIComponent(tableId)}/records${query}`;
  const response = await fetch(url, {
    method,
    headers: {
      "xc-token": token,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  if (!response.ok) {
    const message = data?.msg || data?.message || `NocoDB returned ${response.status}`;
    throw new Error(message);
  }
  return data;
}

app.get("/api/config", (req, res) => {
  res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || "" });
});

app.post("/api/auth/google", authLimiter, async (req, res) => {
  try {
    const credential = safeText(req.body?.credential, 6000);
    if (!credential) return res.status(400).json({ error: "Google credential missing." });
    if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: "Google sign-in is not configured." });

    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });
    const payload = ticket.getPayload();
    const email = String(payload?.email || "").toLowerCase();
    if (!payload?.email_verified || !adminEmails().includes(email)) {
      return res.status(403).json({ error: "This Google account is not on the Admin allowlist." });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    otpStore.set(email, { codeHash, expires: Date.now() + 5 * 60 * 1000, attempts: 0 });

    const transporter = nodemailerTransport();
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: email,
      subject: "Your Free Fire Esports Admin OTP",
      text: `Your admin verification code is ${code}. It expires in 5 minutes. If you did not request this, ignore this email.`
    });

    req.session.pendingAdmin = { email, name: safeText(payload.name, 100), picture: safeText(payload.picture, 500) };
    res.json({ ok: true, message: "OTP sent to your approved email address." });
  } catch (err) {
    console.error("Google/OTP error:", err.message);
    res.status(500).json({ error: "Login could not be completed. Check server configuration." });
  }
});

app.post("/api/auth/verify-otp", authLimiter, (req, res) => {
  const pending = req.session.pendingAdmin;
  const otp = safeText(req.body?.otp, 6);
  if (!pending) return res.status(401).json({ error: "Start with Google login first." });
  const saved = otpStore.get(pending.email);
  if (!saved || Date.now() > saved.expires) {
    otpStore.delete(pending.email);
    return res.status(400).json({ error: "OTP expired. Sign in again." });
  }
  saved.attempts += 1;
  const hash = crypto.createHash("sha256").update(otp).digest("hex");
  if (saved.attempts > 5) {
    otpStore.delete(pending.email);
    return res.status(429).json({ error: "Too many attempts. Sign in again." });
  }
  if (!/^\d{6}$/.test(otp) || hash !== saved.codeHash) {
    return res.status(400).json({ error: "Incorrect OTP." });
  }
  otpStore.delete(pending.email);
  req.session.admin = pending;
  delete req.session.pendingAdmin;
  res.json({ ok: true, admin: { email: pending.email, name: pending.name, picture: pending.picture } });
});

app.get("/api/auth/me", (req, res) => {
  res.json({ admin: req.session?.admin ? {
    email: req.session.admin.email, name: req.session.admin.name, picture: req.session.admin.picture
  } : null });
});
app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("ff_admin_session");
    res.json({ ok: true });
  });
});

app.get("/api/:table", apiLimiter, requireAdmin, async (req, res) => {
  try {
    if (!TABLES[req.params.table]) return res.status(404).json({ error: "Unknown table." });
    const data = await ncRequest(req.params.table, "GET", undefined, "?limit=100&offset=0");
    res.json(data);
  } catch (err) { res.status(502).json({ error: err.message }); }
});

const allowedFields = {
  players: ["PlayerName", "UID", "Email", "Status", "BanUntil", "Notes"],
  orders: ["OrderCode", "PlayerName", "UID", "Product", "Amount", "Status", "CreatedAt"],
  products: ["Name", "Description", "Price", "Stock", "ImageURL", "Active"]
};
function cleanFields(table, input) {
  const out = {};
  for (const key of allowedFields[table]) {
    if (Object.prototype.hasOwnProperty.call(input || {}, key)) {
      let value = input[key];
      if (typeof value === "string") value = value.trim().slice(0, 1000);
      out[key] = value;
    }
  }
  return out;
}
app.post("/api/:table", apiLimiter, requireAdmin, async (req, res) => {
  try {
    const table = req.params.table;
    if (!allowedFields[table]) return res.status(404).json({ error: "Unknown table." });
    const fields = cleanFields(table, req.body);
    if (!Object.keys(fields).length) return res.status(400).json({ error: "No allowed fields supplied." });
    const data = await ncRequest(table, "POST", [fields]);
    res.json(data);
  } catch (err) { res.status(502).json({ error: err.message }); }
});
app.patch("/api/:table/:id", apiLimiter, requireAdmin, async (req, res) => {
  try {
    const table = req.params.table;
    const id = Number(req.params.id);
    if (!allowedFields[table] || !Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid table or record ID." });
    const fields = cleanFields(table, req.body);
    const data = await ncRequest(table, "PATCH", [{ Id: id, ...fields }]);
    res.json(data);
  } catch (err) { res.status(502).json({ error: err.message }); }
});
app.delete("/api/:table/:id", apiLimiter, requireAdmin, async (req, res) => {
  try {
    const table = req.params.table;
    const id = Number(req.params.id);
    if (!allowedFields[table] || !Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid table or record ID." });
    const data = await ncRequest(table, "DELETE", [{ Id: id }]);
    res.json(data);
  } catch (err) { res.status(502).json({ error: err.message }); }
});

// Public registration form. It can create only a Pending player record, never admin records.
app.post("/api/public/register", apiLimiter, async (req, res) => {
  try {
    const PlayerName = safeText(req.body?.PlayerName, 60);
    const UID = safeText(req.body?.UID, 30);
    const Email = safeText(req.body?.Email, 160).toLowerCase();
    if (!PlayerName || !UID || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(Email)) {
      return res.status(400).json({ error: "Enter a player name, UID and valid email." });
    }
    const data = await ncRequest("players", "POST", [{
      PlayerName, UID, Email, Status: "Pending", Notes: "Public registration"
    }]);
    res.json({ ok: true, message: "Registration submitted for admin review.", data });
  } catch (err) { res.status(502).json({ error: "Registration could not be saved. Check NocoDB setup." }); }
});

app.get("/register", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`Free Fire Esports Admin running on port ${PORT}`));
