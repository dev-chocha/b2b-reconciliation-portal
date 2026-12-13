import test from 'node:test';
import assert from 'node:assert/strict';
import { getMongoUri, mongoUriDiagnostics, safeMongoError } from '../utils/mongoConfig.js';

test('uses the configured Atlas URI unchanged', () => {
  const uri = 'mongodb+srv://cluster.example.mongodb.net/portal?retryWrites=true&w=majority';
  assert.equal(getMongoUri({ MONGODB_URI: uri }), uri);
});

test('accepts percent-encoded synthetic Atlas credentials unchanged', () => {
  const username = encodeURIComponent('synthetic atlas user');
  const password = encodeURIComponent('test:p@ss word');
  const uri = ['mongodb+srv://', username, ':', password, '@cluster.example.mongodb.net/portal?authSource=admin'].join('');
  assert.equal(getMongoUri({ MONGODB_URI: uri }), uri);
});

test('accepts dummy credentials with the configured Atlas hostname', () => {
  const username = encodeURIComponent('dummy-user');
  const password = encodeURIComponent('dummy:p@ss');
  const uri = ['mongodb+srv://', username, ':', password, '@cluster0.pg4llo8.mongodb.net/b2bportal?authSource=admin'].join('');
  assert.equal(getMongoUri({ MONGODB_URI: uri }), uri);
  assert.equal(mongoUriDiagnostics(uri).hasValidHostname, true);
});

test('trims outer whitespace and one matching quote pair', () => {
  const uri = 'mongodb+srv://cluster0.pg4llo8.mongodb.net/b2bportal?authSource=admin';
  const wrapped = ` \r\n "${uri}\r\n"\t `;
  assert.equal(getMongoUri({ MONGODB_URI: wrapped }), uri);
  assert.deepEqual(mongoUriDiagnostics(wrapped), {
    exists: true,
    hasSurroundingWhitespace: true,
    hasSurroundingQuotes: true,
    hasAngleBrackets: false,
    hasValidProtocol: true,
    hasValidHostname: true
  });
});

test('accepts a local MongoDB URI for development', () => {
  const uri = 'mongodb://127.0.0.1:27017/fuelon_reconciliation';
  assert.equal(getMongoUri({ MONGODB_URI: uri }), uri);
});

test('rejects malformed SRV hosts without including the configured URI', () => {
  const uri = 'mongodb+srv://synthetic-host@12>/portal';
  assert.throws(() => getMongoUri({ MONGODB_URI: uri }), error => {
    assert.match(error.message, /MongoDB URI contains angle brackets/);
    assert.doesNotMatch(error.message, /synthetic-host|12>/);
    return true;
  });
});

test('rejects empty or placeholder credentials', () => {
  assert.throws(() => getMongoUri({ MONGODB_URI: 'mongodb+srv://synthetic-user@cluster.example.mongodb.net/portal' }), /malformed credentials/);
  const placeholderUser = ['mongodb+srv://', 'db_username', ':', 'sample-pass', '@cluster.example.mongodb.net/portal'].join('');
  assert.throws(() => getMongoUri({ MONGODB_URI: placeholderUser }), /malformed credentials/);
});

test('returns distinct safe errors for missing values, bad protocol, hostname, quotes and credentials', () => {
  assert.throws(() => getMongoUri({}), /MongoDB URI is missing/);
  assert.throws(() => getMongoUri({ MONGODB_URI: 'https://host.example/database' }), /invalid protocol/);
  const invalidHostnameUri = ['mongodb+srv://', 'dummy-user', ':', 'dummy-pass', '@bad_host/database'].join('');
  assert.throws(() => getMongoUri({ MONGODB_URI: invalidHostnameUri }), /invalid hostname/);
  assert.throws(() => getMongoUri({ MONGODB_URI: '"mongodb+srv://host.example/db' }), /invalid quotes/);
  const malformedCredentials = ['mongodb+srv://', 'dummy-user', ':', '%E0%A4%A', '@cluster.example.mongodb.net/db'].join('');
  assert.throws(() => getMongoUri({ MONGODB_URI: malformedCredentials }), /malformed credentials/);
});

test('reports conflicting legacy MongoDB variable names without their values', () => {
  assert.throws(() => getMongoUri({ MONGODB_URI: 'mongodb://localhost/db', MONGO_URI: 'mongodb://secret-host/db' }), error => {
    assert.match(error.message, /MONGO_URI/);
    assert.doesNotMatch(error.message, /secret-host|mongodb:\/\//);
    return true;
  });
});

test('sanitizes DNS errors and never includes the driver message or credentials', () => {
  const message = safeMongoError(Object.assign(new Error('querySrv EBADNAME _mongodb._tcp.private-host'), { code: 'EBADNAME' }));
  assert.match(message, /DNS lookup failed \(EBADNAME\)/);
  assert.doesNotMatch(message, /private-host|mongodb\+srv|password/i);
});
