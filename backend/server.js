import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import session from 'express-session';
import SQLiteStoreFactory from 'connect-sqlite3';
import rateLimit from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import path from 'node:path';

const required = [
  'FRONTEND_ORIGIN','GOOGLE_CLIENT_ID','OWNER_EMAIL','SESSION_SECRET',
  'SMTP_USER','SMTP_APP_PASSWORD','NOCODB_BASE_URL','NOCODB_API_TOKEN'
];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}
if (process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters.');
}

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const GoogleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const SQLiteStore = SQLiteStoreFactory(session);
const otpChallenges = new Map(); // Short-lived OTP challenges; use Redis for multi-instance deployments.
const otpLifetimeMs = 5 * 60 * 1000;

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN,
  credentials: true,
  methods: ['GET','POST','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type']
}));
app.use(express.json({ limit: '20kb' }));
app.use(session({
  name: 'zp_owner_session',
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: './data' }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProd,
    sameSite: 'none',
    maxAge: 8 * 60 * 60 * 1000
  }
}));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false });
const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });

const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT || 465),
  secure: String(process.env.SMTP_SECURE || 'true') === 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_APP_PASSWORD }
});

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}
function ownerOnly(req, res, next) {
  if (!req.session?.ownerVerified || normalizeEmail(req.session.email) !== normalizeEmail(process.env.OWNER_EMAIL)) {
    return res.status(401).json({ error: 'Owner authentication required.' });
  }
  next();
}
function makeOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}
function hashOtp(otp, salt) {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

app.get('/health', (_req, res) => res.json({ ok: true, service: 'zonepushing-admin-api' }));

// Step 1: Frontend sends Google Identity Services ID token.
app.post('/auth/google', authLimiter, async (req, res) => {
  try {
    const ticket = await GoogleClient.verifyIdToken({
      idToken: req.body?.credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });
    const payload = ticket.getPayload();
    const email = normalizeEmail(payload?.email);
    if (!payload?.email_verified || email !== normalizeEmail(process.env.OWNER_EMAIL)) {
      return res.status(403).json({ error: 'This Google account is not the authorised owner.' });
    }

    const otp = makeOtp();
    const salt = crypto.randomBytes(16).toString('hex');
    otpChallenges.set(email, {
      digest: hashOtp(otp, salt),
      salt,
      expiresAt: Date.now() + otpLifetimeMs,
      attempts: 0
    });

    await mailer.sendMail({
      from: process.env.SMTP_USER,
      to: email,
      subject: 'FREE FIRE ZONEPUSHING — Owner login OTP',
      text: `Your owner login OTP is ${otp}. It expires in 5 minutes. If you did not request it, ignore this email.`
    });
    return res.json({ ok: true, otpSent: true, message: 'OTP sent to the verified owner email.' });
  } catch (error) {
    console.error('Google auth / OTP email error:', error.message);
    return res.status(400).json({ error: 'Google sign-in or OTP delivery failed. Check server configuration.' });
  }
});

// Step 2: Verify one-time code, then create an owner session.
app.post('/auth/verify-otp', otpLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = String(req.body?.otp || '');
  const challenge = otpChallenges.get(email);

  if (email !== normalizeEmail(process.env.OWNER_EMAIL) || !challenge) {
    return res.status(400).json({ error: 'OTP challenge not found. Sign in again.' });
  }
  if (Date.now() > challenge.expiresAt || challenge.attempts >= 5) {
    otpChallenges.delete(email);
    return res.status(400).json({ error: 'OTP expired or too many attempts. Sign in again.' });
  }
  challenge.attempts += 1;
  const expected = Buffer.from(challenge.digest, 'hex');
  const actual = Buffer.from(hashOtp(otp, challenge.salt), 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return res.status(400).json({ error: 'Incorrect OTP.' });
  }

  otpChallenges.delete(email);
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: 'Could not create secure session.' });
    req.session.email = email;
    req.session.ownerVerified = true;
    req.session.save((saveErr) => {
      if (saveErr) return res.status(500).json({ error: 'Could not save session.' });
      res.json({ ok: true, owner: email, authenticated: true });
    });
  });
});

app.get('/auth/me', (req, res) => {
  res.json({
    authenticated: Boolean(req.session?.ownerVerified && normalizeEmail(req.session.email) === normalizeEmail(process.env.OWNER_EMAIL)),
    email: req.session?.ownerVerified ? req.session.email : null
  });
});
app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('zp_owner_session', { httpOnly: true, secure: isProd, sameSite: 'none' });
    res.json({ ok: true });
  });
});

// Keep NocoDB credentials on this server. Build narrowly-scoped table routes here;
// do not expose a generic arbitrary-URL proxy to the browser.
const tableIds = {
  players: process.env.NOCODB_PLAYERS_TABLE_ID,
  orders: process.env.NOCODB_ORDERS_TABLE_ID,
  products: process.env.NOCODB_PRODUCTS_TABLE_ID,
  qrs: process.env.NOCODB_QR_TABLE_ID
};
async function nocodb(pathname, options = {}) {
  const base = process.env.NOCODB_BASE_URL.replace(/\/$/, '');
  const response = await fetch(`${base}${pathname}`, {
    ...options,
    headers: {
      'xc-token': process.env.NOCODB_API_TOKEN,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.text();
  if (!response.ok) {
    console.error('NocoDB API error:', response.status, body.slice(0, 300));
    throw new Error('Database request failed.');
  }
  return body ? JSON.parse(body) : {};
}

// Authenticated read endpoint example. Add schema-validated POST/PATCH/DELETE
// routes for each table before enabling management actions in the UI.
app.get('/api/admin/:resource', ownerOnly, async (req, res) => {
  const resource = req.params.resource;
  const tableId = tableIds[resource];
  if (!tableId) return res.status(404).json({ error: 'Unknown resource.' });
  try {
    const result = await nocodb(`/api/v2/tables/${encodeURIComponent(tableId)}/records?limit=100`);
    res.json(result);
  } catch {
    res.status(502).json({ error: 'Could not read database records.' });
  }
});

app.get('/api/public/products', async (_req, res) => {
  const tableId = tableIds.products;
  if (!tableId) return res.status(503).json({ error: 'Products are not configured.' });
  try {
    const result = await nocodb(`/api/v2/tables/${encodeURIComponent(tableId)}/records?limit=100`);
    res.set('Cache-Control', 'public, max-age=30');
    res.json(result);
  } catch {
    res.status(502).json({ error: 'Could not load products.' });
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Zonepushing API listening on ${port}`));
