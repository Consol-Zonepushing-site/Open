# Free Fire Esports Admin Panel

Starter project: GitHub website frontend + Node.js backend + NocoDB database.

## Included
- Google sign-in, verified on the backend.
- Second step: 6-digit OTP sent to the approved admin Gmail.
- Admin allowlist via `ADMIN_EMAILS`.
- Players: add, temporary website-account suspension, permanent website-account suspension, restore, delete.
- Orders: add, confirm, cancel.
- Products: add, edit, delete.
- Player registration page and QR code generator.
- NocoDB API token is used only by the backend, never by browser JavaScript.

**Important:** This manages accounts on your own website only. It cannot ban or change official Free Fire game accounts. Do not collect game passwords or OTPs from players. For real purchases, use a trusted payment provider and never store card details yourself.

## 1. Prepare NocoDB
Create three tables in your NocoDB project. The field names must match exactly:

### PLAYERS
- `PlayerName` (Single line text)
- `UID` (Single line text)
- `Email` (Email or Single line text)
- `Status` (Single select: Pending, Active, Temporary Ban, Permanent Ban)
- `BanUntil` (Date or Single line text)
- `Notes` (Long text)

### ORDERS
- `OrderCode` (Single line text)
- `PlayerName` (Single line text)
- `UID` (Single line text)
- `Product` (Single line text)
- `Amount` (Number/Currency)
- `Status` (Single select: Pending, Confirmed, Cancelled)
- `CreatedAt` (Date/time or Single line text)

### PRODUCTS
- `Name` (Single line text)
- `Description` (Long text)
- `Price` (Number/Currency)
- `Stock` (Number)
- `ImageURL` (URL or Single line text)
- `Active` (Single select: Yes, No)

Find each table ID from the table URL/context menu. NocoDB table IDs commonly start with `m`. Create an API token in Account Settings > Tokens. See https://nocodb.com/docs/apis and https://nocodb.com/docs/apis/ids.

## 2. Google sign-in setup
1. In Google Cloud Console, create/select a project.
2. Configure the OAuth consent screen.
3. Create an OAuth Client ID of type **Web application**.
4. Add your deployed site origin to **Authorized JavaScript origins** (for local development, `http://localhost:3000`).
5. Copy the Client ID into `GOOGLE_CLIENT_ID`.
6. Only the email addresses in `ADMIN_EMAILS` can pass the admin check.

The server verifies the Google ID token and checks the audience. See https://developers.google.com/identity/gsi/web/guides/verify-google-id-token.

## 3. Gmail OTP setup
For a small test project, Nodemailer can use a Gmail App Password if 2-Step Verification is enabled on the sending Gmail account. Put it in `SMTP_PASS`, not in browser code. Never use your normal Gmail password. For a production service, prefer OAuth 2.0 or a transactional email provider. See https://nodemailer.com/guides/using-gmail.

## 4. Configure environment
Copy `.env.example` to `.env`, then fill:
- `SESSION_SECRET`: a long random secret
- `GOOGLE_CLIENT_ID`
- `ADMIN_EMAILS`
- `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
- `NOCODB_API_TOKEN`
- all three NocoDB table IDs

Do not upload `.env` to GitHub. `.gitignore` already excludes it. If a secret is accidentally committed, revoke/rotate it immediately.

## 5. Run locally
Install Node.js 20 or later, then in this project folder:

```bash
npm install
npm start
```

Open http://localhost:3000

## 6. Deploy
GitHub Pages serves static files only; it cannot run this Node backend. Deploy this whole Node project to a Node hosting provider that supports environment variables and HTTPS (for example, a Node web service). Set all `.env` values in that provider's Environment/Secrets settings. Set:
- `NODE_ENV=production`
- `SESSION_SECRET` to a strong random value
- `GOOGLE_CLIENT_ID` and authorized origin to the deployed HTTPS domain

Do not put the NocoDB API token or SMTP password in GitHub Pages JavaScript. The backend session store and OTP store in this starter are in-memory, suitable for a small single-instance test only. For a production multi-instance deployment, use a persistent session store and shared OTP/rate-limit storage (such as Redis), plus monitoring and backups.

## 7. NocoDB API note
This starter uses the NocoDB v2 table records endpoints:
`/api/v2/tables/{tableId}/records`, with the `xc-token` header.
See https://nocodb.com/apis/v2/data.

## Troubleshooting
- Google button missing: check `GOOGLE_CLIENT_ID` and Authorized JavaScript origins.
- Google login denied: check exact email in `ADMIN_EMAILS`.
- OTP not arriving: check spam, SMTP settings and Gmail App Password.
- NocoDB error: check API token, table IDs, and exact column names.
- Empty table: make sure the app uses the correct NocoDB project/table IDs.
