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

function normalizeInput(raw) {
  if (typeof raw !== 'string') return { uri: '', hasSurroundingWhitespace: false, hasSurroundingQuotes: false, hasInvalidQuotes: false };
  let uri = raw.trim();
  let hasSurroundingWhitespace = raw !== uri;
  const hasSurroundingQuotes = uri.length >= 2 &&
    ((uri.startsWith('"') && uri.endsWith('"')) || (uri.startsWith("'") && uri.endsWith("'")));
  if (hasSurroundingQuotes) {
    const unwrapped = uri.slice(1, -1);
    hasSurroundingWhitespace ||= unwrapped !== unwrapped.trim();
    uri = unwrapped.trim();
  }
  return { uri, hasSurroundingWhitespace, hasSurroundingQuotes, hasInvalidQuotes: /["']/.test(uri) };
}

function parsedUri(uri) {
  try { return new URL(uri); } catch { return null; }
}

function validProtocol(uri) {
  return /^mongodb(?:\+srv)?:\/\//i.test(uri);
}

function validHostname(parsed) {
  if (!parsed?.hostname || !['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) return false;
  const hostname = parsed.hostname;
  if (parsed.protocol === 'mongodb+srv:' && (parsed.port || isIP(hostname))) return false;
  const labels = hostname.split('.');
  if (parsed.protocol === 'mongodb+srv:' && labels.length < 2) return false;
  if (hostname.startsWith('[') && hostname.endsWith(']')) return isIP(hostname.slice(1, -1)) === 6;
  if (isIP(hostname)) return parsed.protocol !== 'mongodb+srv:';
  return labels.every(label => label.length > 0 && label.length <= 63 &&
    /^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label));
}

export function mongoUriDiagnostics(raw) {
  const input = normalizeInput(raw);
  const parsed = parsedUri(input.uri);
  return {
    exists: typeof raw === 'string' && raw.length > 0,
    hasSurroundingWhitespace: input.hasSurroundingWhitespace,
    hasSurroundingQuotes: input.hasSurroundingQuotes,
    hasAngleBrackets: typeof raw === 'string' && /[<>]/.test(raw),
    hasValidProtocol: validProtocol(input.uri),
    hasValidHostname: validHostname(parsed)
  };
}

function invalidUri(message) {
  return new Error(message);
}

export function getMongoUri(env = process.env) {
  const raw = env.MONGODB_URI;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw invalidUri('MongoDB URI is missing. Configure MONGODB_URI in the environment.');
  }

  const input = normalizeInput(raw);
  if (/[<>]/.test(raw)) {
    throw invalidUri('MongoDB URI contains angle brackets. Replace all Atlas username and password placeholders.');
  }
  if (input.hasInvalidQuotes) {
    throw invalidUri('MongoDB URI contains invalid quotes. Remove embedded or unmatched quotation marks.');
  }

  const legacyNames = ['MONGO_URI', 'DATABASE_URL'].filter(name => env[name]?.trim());
  if (legacyNames.length) {
    throw new Error(`Unsupported MongoDB environment variable(s): ${legacyNames.join(', ')}. Configure only MONGODB_URI; values are not logged.`);
  }

  const uri = input.uri;
  if (!validProtocol(uri)) {
    throw invalidUri('MongoDB URI has an invalid protocol. Use mongodb:// or mongodb+srv://.');
  }
  if (/\s/.test(uri)) {
    throw invalidUri('MongoDB URI contains invalid whitespace. Encode whitespace inside credentials and remove extra characters.');
  }

  const parsed = parsedUri(uri);
  if (!parsed && uri.includes('@')) {
    throw invalidUri('MongoDB URI contains malformed credentials. Check the username and password separator.');
  }
  if (!parsed || !validHostname(parsed)) {
    throw invalidUri('MongoDB URI contains an invalid hostname. Copy the hostname from the Atlas connection dialog.');
  }

  let username;
  let password;
  try {
    username = decodeURIComponent(parsed.username);
    password = decodeURIComponent(parsed.password);
  } catch {
    throw invalidUri('MongoDB URI contains malformed credentials. Percent-encode reserved username and password characters.');
  }
  if (Boolean(username) !== Boolean(password)) {
    throw invalidUri('MongoDB URI contains malformed credentials. Provide both username and password, or omit both.');
  }
  const placeholder = value => /^(?:db[_ -]?(?:username|password)|your[_ -]?(?:username|password)|(?:username|password)[_ -]?here|replace[_ -]?me)$/i.test(value);
  if (placeholder(username) || placeholder(password)) {
    throw invalidUri('MongoDB URI contains malformed credentials. Replace the unfilled username or password placeholder.');
  }
  if (parsed.hash) {
    throw invalidUri('MongoDB URI contains malformed credentials. Percent-encode reserved username and password characters.');
  }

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
