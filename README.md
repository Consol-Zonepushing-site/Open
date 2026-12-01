# FREE FIRE ZONEPUSHING — GitHub Pages starter

A responsive dark esports landing page with a **local admin preview**.

## Important: what GitHub Pages can and cannot do

GitHub Pages serves static HTML/CSS/JavaScript. It does not run a private server. Therefore this starter does **not** perform real Google sign-in, Gmail OTP delivery, or live NocoDB writes. The Admin Login button opens a clearly labelled local preview only.

Never put a NocoDB API token, email provider secret, admin password, or service-account key in `app.js`, `index.html`, or any public GitHub repository. NocoDB requires an API token in the `xc-token` or Bearer header; keep that token on a backend server only.

For a real production admin panel, add a separate backend (for example a serverless API) that:
1. Verifies Google identity tokens on the server.
2. Checks the signed-in email against a server-side admin allowlist.
3. Sends and verifies OTP using a trusted email provider, with expiry, rate limits and one-time use.
4. Calls NocoDB from the server using its secret token.
5. Checks admin permissions on **every** player/order/product/QR action.
6. Logs sensitive actions and requires confirmation for permanent deletion or bans.

GitHub Pages should be used for the public static website only. Also review GitHub Pages' usage rules before using it for a commercial order/payment workflow.

## Publish this repository on GitHub Pages

Your repository is `Consol-Zonepushing-site/Open`.

1. Download and extract this ZIP.
2. Upload **all files inside** the `free-fire-zonepushing` folder to the root of the `Open` repository. The root should contain `index.html`, `styles.css`, `app.js`, `README.md`, and `assets/`.
3. Open the repository on GitHub.
4. Go to **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Choose branch **main** and folder **/(root)**, then press **Save**.
7. Wait for the Pages deployment to finish. Refresh Settings → Pages to see the exact published URL.

For a project repository named `Open`, the usual address format is:
`https://Consol-Zonepushing-site.github.io/Open/`

The exact URL only works after Pages is enabled and deployment succeeds. If your default branch is not `main`, select the branch shown in your repository.

## Preview locally

Open `index.html` in a browser. The demo admin is intentionally local-only. Demo changes are not saved to NocoDB and should not be treated as real player or order records.

## Suggested NocoDB tables

Create these tables and fields in NocoDB before connecting a backend:

### Players
- `PlayerID` (Single line text; unique)
- `PlayerName` (Single line text)
- `Email` (Email; only if genuinely needed)
- `Status` (Single select: Active, Temporary Ban, Permanent Ban)
- `BanUntil` (Date/time; optional)
- `CreatedAt` (Date/time)

### Orders
- `OrderID` (Single line text; unique)
- `CustomerName` (Single line text)
- `ProductName` (Single line text)
- `Amount` (Currency or Number)
- `Status` (Single select: Pending, Confirmed, Cancelled)
- `CreatedAt` (Date/time)

### Products
- `ProductName` (Single line text)
- `Description` (Long text)
- `Price` (Currency or Number)
- `ImageURL` (URL)
- `IsAvailable` (Checkbox)

### QR Codes
- `Label` (Single line text)
- `Image` (Attachment)
- `IsActive` (Checkbox)

Use a backend API to access these tables. Do not call NocoDB directly from public browser JavaScript with an admin token.

## Next integration details needed

To generate the live backend connection safely, you will need:
- NocoDB base URL (not an API token)
- Base ID and table IDs for Players, Orders, Products and QR Codes
- Which backend host you will use
- Firebase project configuration for Google sign-in (web config is public by design; server credentials are not)
- A server-side email provider for OTP

Do not paste passwords, API tokens, OTPs, or private keys into chat or GitHub.
