import dotenv from 'dotenv';
import { isIP } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Render-injected variables take precedence. For local runs, always load the
// backend's own .env independent of the shell's working directory.
export function loadServerEnv() {
  dotenv.config({ path: resolve(serverDir, '.env'), override: false });
}

function invalidUri(reason) {
  return new Error(`Invalid MONGODB_URI: ${reason}. Copy the connection string from MongoDB Atlas; the URI value is not logged.`);
}

export function getMongoUri(env = process.env) {
  const legacyNames = ['MONGO_URI', 'DATABASE_URL'].filter(name => env[name]?.trim());
  if (legacyNames.length) {
    throw new Error(`Unsupported MongoDB environment variable(s): ${legacyNames.join(', ')}. Configure only MONGODB_URI; values are not logged.`);
  }

  const uri = env.MONGODB_URI;
  if (typeof uri !== 'string' || !uri.trim()) {
    throw new Error('MONGODB_URI is required. Configure the MongoDB Atlas connection string in the environment.');
  }
  if (uri !== uri.trim() || /[\s<>"']/.test(uri)) {
    throw invalidUri('remove surrounding whitespace, quotes, and unfilled angle-bracket placeholders');
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw invalidUri('expected a valid mongodb:// or mongodb+srv:// URI');
  }

  if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) {
    throw invalidUri('expected a valid mongodb:// or mongodb+srv:// URI');
  }
  if (!parsed.hostname) throw invalidUri('the URI must include a hostname');
  let username;
  let password;
  try {
    username = decodeURIComponent(parsed.username);
    password = decodeURIComponent(parsed.password);
  } catch {
    throw invalidUri('username and password must use valid percent encoding');
  }
  if (Boolean(username) !== Boolean(password)) {
    throw invalidUri('provide both a username and password, or omit both credentials');
  }
  const placeholder = value => /^(?:db[_ -]?(?:username|password)|your[_ -]?(?:username|password)|(?:username|password)[_ -]?here|replace[_ -]?me)$/i.test(value);
  if (placeholder(username) || placeholder(password)) {
    throw invalidUri('replace unfilled username or password placeholders');
  }
  if (parsed.hash) throw invalidUri('reserved characters in credentials must be percent-encoded');
  if (parsed.protocol === 'mongodb+srv:') {
    const labels = parsed.hostname.split('.');
    if (parsed.port || labels.length < 2 || isIP(parsed.hostname) || labels.some(label =>
      !label || label.length > 63 || !/^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label))) {
      throw invalidUri('the Atlas SRV hostname is malformed');
    }
  }

  // Return the configured value unchanged; do not rebuild or log credentials.
  return uri;
}

export function safeMongoError(error) {
  const code = error?.code ?? error?.cause?.code ?? error?.reason?.code;
  if (code === 'EBADNAME' || code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return `MongoDB DNS lookup failed (${code}). Check the hostname in MONGODB_URI and copy the Atlas URI without placeholders.`;
  }
  if (code === 18 || code === 'AuthenticationFailed') {
    return 'MongoDB authentication failed. Verify the Atlas database username and password in MONGODB_URI.';
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNREFUSED' || code === 'ETIMEOUT') {
    return `MongoDB connection could not be reached (${code}). Check the Atlas cluster status and Network Access IP list.`;
  }
  return `MongoDB connection failed (${typeof code === 'string' || typeof code === 'number' ? code : 'unknown error'}). Check MONGODB_URI format, Atlas credentials, and Network Access.`;
}
