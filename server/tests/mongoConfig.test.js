import test from 'node:test';
import assert from 'node:assert/strict';
import { getMongoUri, safeMongoError } from '../utils/mongoConfig.js';

test('uses the configured Atlas URI unchanged', () => {
  const uri = 'mongodb+srv://cluster.example.mongodb.net/portal?retryWrites=true&w=majority';
  assert.equal(getMongoUri({ MONGODB_URI: uri }), uri);
});

test('accepts a local MongoDB URI for development', () => {
  const uri = 'mongodb://127.0.0.1:27017/fuelon_reconciliation';
  assert.equal(getMongoUri({ MONGODB_URI: uri }), uri);
});

test('rejects malformed SRV hosts without including the configured URI', () => {
  const uri = 'mongodb+srv://synthetic-host@12>/portal';
  assert.throws(() => getMongoUri({ MONGODB_URI: uri }), error => {
    assert.match(error.message, /Invalid MONGODB_URI/);
    assert.doesNotMatch(error.message, /synthetic-host|12>/);
    return true;
  });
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
