# Multi-Tenant B2B Order & Payment Reconciliation Portal

A full-stack MERN portal for managing customer organizations, orders, invoices, payments and reconciliation in one secure workspace. The app has a React/Vite frontend, an Express API and MongoDB persistence, with role-aware authorization for platform administrators, customer administrators and team members.

## Features

- Multi-tenant organization and user data isolation
- Secure sign-in with hashed passwords, JWT sessions in HTTP-only cookies, role checks and granular team permissions
- Platform dashboard and organization management, including customer admin assignment and organization financial summaries
- Customer Admin tools for organization profiles, team accounts, permission management, orders, invoices and payments
- Team Member navigation and actions limited by assigned permissions
- Order creation with item-level totals, editing of pending orders and approval workflow
- Invoice creation from approved orders, invoice approval, printable invoice view and payment history
- Manual UPI, NEFT, cheque and cash payments, including partial payments and balance validation
- Reconciliation views, filters, progress indicators and tenant-scoped CSV export
- WhatsApp notification simulator and optional Meta WhatsApp Cloud API sending, with notification logs and retry actions
- Read-only activity/audit logs
- Responsive interface, light/dark theme and role-based homepage sign-in

## Technology

- **Frontend:** React 18, Vite, React Router, Axios, Recharts, Lucide React, Tailwind CSS utilities and custom CSS
- **Backend:** Node.js, Express, Mongoose, Zod, bcryptjs, JWT, Helmet, CORS and express-rate-limit
- **Database:** MongoDB
- **Tests:** Node.js built-in test runner

## Roles

- **Platform Admin:** Create and manage organizations, assign Customer Admins, view cross-organization summaries and monitor transactions. Platform Admins do not perform tenant order or payment operations.
- **Customer Admin:** Manage their organization profile, team members and granular permissions; create and approve orders and invoices; record payments; and view reconciliation and activity.
- **Team Member:** Use only the order, invoice, payment, reporting and notification actions granted by their Customer Admin.

## Order, invoice and payment workflow

1. A permitted user creates an order. New orders require approval.
2. An authorized approver approves the order.
3. An invoice can be generated once for an approved order and is then approved according to role permissions.
4. Authorized users record one or more payments against the invoice. Partial payments update the paid amount and remaining balance; overpayments and duplicate idempotency keys are rejected.
5. Reconciliation summarizes ordered, invoiced, paid and outstanding amounts. Authorized users can export the filtered result as CSV.

## Notifications and activity

Notification attempts are stored in MongoDB. `WHATSAPP_MODE=simulator` is the default and requires no external account. `WHATSAPP_MODE=cloud` sends text messages using the Meta WhatsApp Cloud API credentials below. Delivery status callbacks/webhook signature verification are not implemented, so configure an appropriate production notification workflow before relying on delivery receipts. Important business actions are also written to the audit log.

## Project structure

```text
client/
  public/              Web manifest and portal icon
  src/                 React application, config, error boundary and styles
  index.html
  package.json
server/
  middleware/          Authentication and permission middleware
  models/              Mongoose schemas and indexes
  routes/              API routes
  scripts/             Development seed and one-time Platform Admin bootstrap scripts
  tests/               Backend unit tests
  utils/               Shared backend operations
  .env.example         Server environment template
  server.js
render.yaml              Single-service Render Blueprint
.node-version            Pinned Node.js runtime
.env.example           Root copy of the server environment template
package.json           Workspace commands
package-lock.json
README.md
```

## Requirements

- Node.js 20 or later and npm
- MongoDB 7 or later, available locally or through a managed MongoDB service

The payment workflow uses atomic MongoDB updates and supports a standalone local MongoDB server; a replica set is not required for local development.

## Installation and configuration

Install dependencies from the project root:

```bash
npm install
```

Create the server environment file by copying the template:

```powershell
Copy-Item server/.env.example server/.env
```

On macOS/Linux:

```bash
cp server/.env.example server/.env
```

Edit `server/.env` and set a unique, long `JWT_SECRET` and the correct `MONGODB_URI`. The backend loads this file by its server-relative path, so behavior does not depend on the shell working directory. Environment variables already injected by Render take precedence over `.env` values. The checked-in example contains placeholders only.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Runtime mode (`development` locally) |
| `PORT` | API port (default `4000`) |
| `CLIENT_URL` | Allowed frontend origin (default `http://localhost:5173`) |
| `MONGODB_URI` | The sole MongoDB connection setting; use the Atlas connection URI in Render |
| `JWT_SECRET` | Private signing secret; replace the placeholder with a strong random value |
| `COOKIE_SECURE` | Set `false` for local HTTP; set `true` behind HTTPS in production |
| `WHATSAPP_MODE` | `simulator` or `cloud` |
| `WHATSAPP_TOKEN` | Meta WhatsApp Cloud API token (only required in cloud mode) |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp phone number ID (only required in cloud mode) |

Do not commit `server/.env` or put production credentials in either example file.

## MongoDB setup

Start MongoDB locally, then set for example:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/fuelon_reconciliation
```

Use an appropriately secured MongoDB URI for hosted environments. The app connects when the API starts. **The development seed command deletes and recreates the portal collections in the selected database. Do not run it against a database whose data must be retained.**

Render must define `MONGODB_URI`. `MONGO_URI` and `DATABASE_URL` are not used; if either is also set, startup stops with a safe message naming the conflicting variable but never prints its value. The configured URI is validated and passed directly to Mongoose without string construction. Malformed SRV hostnames such as copied `<...>` placeholders are rejected before connecting, and MongoDB connection errors are logged without the URI, password, or raw driver message.

For a fresh development database only, seed the demonstration organizations and accounts with:

```bash
npm run seed
```

The login page provides development demo sign-in buttons only when Vite is running in development mode. The destructive demo seeder exits in production.

## Run the application

Start the API and frontend together from the project root:

```bash
npm run dev
```

- Frontend: <http://localhost:5173>
- API base: <http://localhost:4000/api>
- Health check: <http://localhost:4000/api/health>

The Vite development server proxies `/api` requests to port 4000. To run the API by itself, use `npm start` from the root. To build the frontend for production, use `npm run build`.

## API endpoints

All routes below are mounted under `/api`. Except for health and authentication setup/login/logout routes, endpoints require an authenticated session and applicable role/permission. Organization data is tenant-scoped.

| Area | Endpoints |
|---|---|
| Health | `GET /health` |
| Authentication | `POST /auth/login`, `POST /auth/setup-password`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password` |
| Dashboards | `GET /dashboard` (role-specific dashboard data) |
| Organizations | `GET /organizations`, `GET /organizations/options`, `POST /organizations`, `GET /organizations/:id`, `PATCH /organizations/:id`, `PATCH /organizations/:id/assign-admin` |
| Users and permissions | `GET /users`, `GET /users/:id`, `POST /users`, `PATCH /users/:id`, `GET /permissions`, `PATCH /permissions/:userId`, `POST /users/:id/reset-password` |
| Orders | `GET /orders`, `GET /orders/:id`, `POST /orders`, `PATCH /orders/:id`, `PATCH /orders/:id/approve` |
| Invoices | `GET /invoices`, `GET /invoices/:id`, `POST /invoices/from-order/:id`, `PATCH /invoices/:id/approve` |
| Payments | `GET /payments`, `POST /payments` |
| Reconciliation and export | `GET /reconciliation`, `GET /export/reconciliation.csv` |
| Notifications and audit | `GET /notifications`, `POST /notifications/:id/retry`, `GET /audit-logs` |

## Tests and builds

```bash
npm test
npm run build
```

The current automated test suite covers business totals, reconciliation arithmetic and CSV formula escaping. It does not replace end-to-end testing of a configured MongoDB deployment.


## Production deployment: Render + MongoDB Atlas

This repository contains a `render.yaml` Blueprint for one free Node.js Web Service. Express serves the Vite build and the `/api` routes from the same origin. React Router paths fall back to `client/dist/index.html`; unknown `/api` paths return JSON 404 responses and never receive the React page. The service binds to `0.0.0.0` using Render's `PORT`.

### Render configuration

The checked-in Blueprint uses:

- **Root Directory:** repository root (`.`)
- **Runtime:** Node.js `22.22.0` (`.node-version`)
- **Plan:** Free Web Service
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

`render.yaml` sets `NODE_ENV=production`, `COOKIE_SECURE=true`, and `WHATSAPP_MODE=simulator`, generates a strong `JWT_SECRET`, and prompts for `MONGODB_URI`. The Render service's `RENDER_EXTERNAL_URL` is used as the allowed origin; no hard-coded Render hostname is required. `PORT` is injected by Render.

### Atlas setup

1. Create a MongoDB Atlas cluster and a database user with a unique strong password. URL-encode reserved characters in the connection string.
2. Copy the Atlas connection string into the Render `MONGODB_URI` environment variable. Use the intended application database name in the URI. Do not put this URI in the repository.
3. In Render, open the created service and use **Connect > Outbound** to get its outbound IP CIDR ranges. Add those ranges in Atlas **Network Access**. Render's standard outbound ranges are shared and may rotate; avoid `0.0.0.0/0` when you can allowlist the service ranges. For a one-time local admin bootstrap, temporarily allowlist the local machine's IP, then remove it.
4. Keep `WHATSAPP_MODE=simulator` for the demonstration deployment. Cloud delivery would require private Meta API credentials and is not needed for this setup.

Atlas requires clients to be on its project IP access list. See [Atlas IP access list documentation](https://www.mongodb.com/docs/atlas/security/ip-access-list/) and [Render outbound IP documentation](https://render.com/docs/outbound-ip-addresses).

### Create the first Platform Admin

There is no public unauthenticated admin-creation endpoint. From a trusted interactive PowerShell terminal, set `MONGODB_URI` to the Atlas URI for the `b2bportal` database and run `npm run create-admin`. The command verifies the selected database, checks whether a Platform Admin already exists before prompting, asks for the name and email, and reads the password and confirmation without echoing them. It hashes the password and inserts one Platform Admin only when none exists. It does not delete or reset records. Do not run `npm run seed` against Atlas: the seed script deletes and recreates application collections.

If `generate-mongo-uri.ps1` copied your Atlas URI to the clipboard, you can set the variable without printing the URI, run the command, then clear it from the current PowerShell session:

```powershell
$env:MONGODB_URI = Get-Clipboard
npm run create-admin
Remove-Item Env:MONGODB_URI
```

### Deploy from GitHub

1. Push the repository's `main` branch to GitHub (already configured for this project).
2. In Render, choose **New > Blueprint**, connect `dev-chocha/b2b-reconciliation-portal`, select `main`, and apply the repository's `render.yaml`.
3. Enter `MONGODB_URI` when prompted and deploy. The Blueprint generates `JWT_SECRET` and configures secure cookies and the health check.
4. Run the one-time Platform Admin bootstrap above, then open the service's generated `onrender.com` URL and sign in.

Render Free Web Services spin down after 15 minutes idle and can take about a minute to start again. Their local filesystem is ephemeral, so application records and user uploads must not be stored there. This app does not currently implement file uploads; business records are stored in MongoDB Atlas. Free services also do not provide dashboard shell/SSH access, which is why the bootstrap command is run from a trusted local machine. Review [Render Free instance limitations](https://render.com/docs/free) before using this demonstration deployment for real business data.

The Express app sets HTTP-only, `SameSite=Lax` session cookies. `COOKIE_SECURE=true` marks them Secure for Render's HTTPS origin. Production startup rejects a missing/short placeholder JWT secret, missing MongoDB URI, or missing frontend build. It does not create demo users or seed records.
