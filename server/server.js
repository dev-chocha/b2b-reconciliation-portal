import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api } from './routes/api.js';
import { getMongoUri, loadServerEnv, mongoUriDiagnostics, safeMongoError } from './utils/mongoConfig.js';

loadServerEnv();
if (process.env.NODE_ENV !== 'test') {
  console.info('MongoDB URI checks (boolean only):', JSON.stringify(mongoUriDiagnostics(process.env.MONGODB_URI)));
}
const app = express();
const production = process.env.NODE_ENV === 'production';
const serverDir = dirname(fileURLToPath(import.meta.url));
const clientDist = resolve(serverDir, '../client/dist');
const clientIndex = resolve(clientDist, 'index.html');
const mongoUri = process.env.NODE_ENV === 'test' ? null : getMongoUri();

if (process.env.NODE_ENV !== 'test') {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be configured before starting the API.');
  if (production && (process.env.JWT_SECRET.length < 32 || /replace|change.?me|example/i.test(process.env.JWT_SECRET))) {
    throw new Error('Production JWT_SECRET must be a unique random value of at least 32 characters.');
  }
  if (production && !existsSync(clientIndex)) throw new Error('Production client build is missing. Run npm run build before starting.');
}

app.set('trust proxy', 1);
app.use(helmet());
const allowedOrigins = new Set([
  process.env.CLIENT_URL,
  process.env.RENDER_EXTERNAL_URL,
  ...(!production ? ['http://localhost:5173'] : [])
].filter(Boolean));
// CORS is needed for API clients on an explicitly allowed origin. Static
// frontend assets are same-origin and must not be rejected by this policy.
app.use('/api', cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  }
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 }));
app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

if (existsSync(clientDist)) app.use(express.static(clientDist, { index: false }));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found.' });
  if (!existsSync(clientIndex)) return res.status(404).send('Frontend build not found. Run npm run build.');
  return res.sendFile(clientIndex);
});
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  const status = error.status || (error.name === 'ZodError' ? 400 : error.code === 11000 ? 409 : 500);
  const message = error.name === 'ZodError' ? 'Please check the submitted fields.'
    : error.code === 11000 ? 'A record with this value already exists.'
      : error.message || 'Something went wrong.';
  return res.status(status).json({ error: message });
});

const port = Number(process.env.PORT) || 4000;
if (process.env.NODE_ENV !== 'test') {
  mongoose.connect(mongoUri)
    .then(() => app.listen(port, '0.0.0.0', () => console.log(`Portal listening on 0.0.0.0:${port}`)))
    .catch(error => {
      console.error(safeMongoError(error));
      process.exit(1);
    });
}

export default app;
