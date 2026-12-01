# FREE FIRE ZONEPUSHING — Owner-only Admin Setup

## Pehle ye samjho

GitHub Pages sirf static website host karta hai. Isliye Google token verification, Gmail OTP, private NocoDB token aur secure admin session **alag backend server** par chalenge. Is package mein `backend/` Node.js API scaffold hai.

Owner email server configuration mein fixed hai: `bctechnoopyt@gmail.com`. Doosre Google accounts ko OTP bhejne se pehle hi reject kiya jayega.

## Step 1 — Google Login setup

1. Google Cloud Console kholo: https://console.cloud.google.com/
2. Project banao, Google Identity / OAuth consent screen configure karo.
3. OAuth Client ID banao: Web application.
4. Authorized JavaScript origin mein apni GitHub Pages origin add karo: `https://consol-zonepushing-site.github.io`
5. Client ID ko backend ke `GOOGLE_CLIENT_ID` aur frontend snippet ke `data-client_id` mein set karo. Client ID public hoti hai; client secret kabhi frontend mein mat daalna.
6. Test users mein owner Gmail add karo, jab tak OAuth consent screen testing mode mein hai.

## Step 2 — Gmail OTP setup

1. Owner Gmail par 2-Step Verification enable karo.
2. Google Account security settings se App Password banao (agar account ke liye available ho).
3. App Password ko backend host ke `SMTP_APP_PASSWORD` secret mein rakho.
4. Normal Gmail password kabhi use ya share mat karo.

## Step 3 — Backend deploy

Backend ko Render, Railway ya kisi Node.js hosting par deploy karo:
1. `backend/` folder ko backend service ke root ke roop mein use karo.
2. Build command: `npm install`
3. Start command: `npm start`
4. Environment variables `.env.example` se backend host ke private Environment settings mein add karo.
5. `SESSION_SECRET` ke liye random 32+ character secret banao.
6. `FRONTEND_ORIGIN` ko `https://consol-zonepushing-site.github.io` set karo.
7. Backend HTTPS par live hone ke baad `/health` khol kar `{"ok":true,...}` check karo.

Local testing ke liye `backend/.env.example` ki copy `.env` banao aur values bhar kar `npm install && npm start` chalao. `.env` ko GitHub par kabhi upload mat karna.

## Step 4 — NocoDB

NocoDB mein tables create karo: PLAYERS, ORDERS, PRODUCTS, QR_CODES. Backend environment mein NocoDB base URL, API token aur har table ID set karo. API token sirf backend host ke private environment variables mein rakho.

## Step 5 — GitHub Pages frontend

1. Google Identity Services script aur markup ko `frontend-integration/google-login-example.html` se apne `index.html` mein integrate karo.
2. `API_BASE` ko deployed backend URL se replace karo.
3. Frontend ko GitHub repository mein upload/commit karo.
4. GitHub → Settings → Pages → Deploy from branch → `main` → `/(root)` → Save.

## Abhi kya kaam karta hai / kya abhi baaki hai

- Backend mein Google ID token verification, owner email allowlist, Gmail OTP email, OTP expiry, limited attempts, session cookie aur owner-only NocoDB read endpoint ka scaffold hai.
- OTP memory mein short-lived hai; ek backend instance par hi suitable. Multi-instance / production scale ke liye Redis-based challenge store aur persistent rate limiting lagao.
- Admin write actions (add/edit/delete/ban/confirm/cancel) intentionally complete nahi kiye gaye. Unhe table ke field schema aur permission rules ke mutabik separate validated endpoints mein implement karna hoga. Generic unrestricted database proxy expose mat karo.
- Current existing website ka local demo admin live authentication se automatically connect nahi hota; frontend ko backend login flow ke saath integrate karna hoga.

## Security checklist

- Owner Gmail exact match + Google `email_verified` check.
- OTP expires after 5 minutes; max 5 attempts per challenge.
- Admin routes require server-side owner session.
- NocoDB token and Gmail App Password server-only.
- HTTPS required in production.
- Keep admin activity logs; permanent ban/delete actions should require a confirmation step.
- Do not send passwords, OTPs, App Passwords, or NocoDB API tokens in chat.
