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
  scripts/             Development seed script
  tests/               Backend unit tests
  utils/               Shared backend operations
  .env.example         Server environment template
  server.js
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

Edit `server/.env` and set a unique, long `JWT_SECRET` and the correct `MONGODB_URI`. The checked-in example contains placeholders only.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Runtime mode (`development` locally) |
| `PORT` | API port (default `4000`) |
| `CLIENT_URL` | Allowed frontend origin (default `http://localhost:5173`) |
| `MONGODB_URI` | MongoDB connection string |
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

For a fresh development database only, seed the demonstration organizations and accounts with:

```bash
npm run seed
```

The login page provides development demo sign-in buttons when Vite is running in development mode.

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
