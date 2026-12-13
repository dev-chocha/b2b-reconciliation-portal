import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { getMongoUri, loadServerEnv, safeMongoError } from '../utils/mongoConfig.js';

loadServerEnv();
const MONGODB_URI = getMongoUri();
const { BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_PASSWORD } = process.env;
if (!BOOTSTRAP_ADMIN_EMAIL || !BOOTSTRAP_ADMIN_NAME || !BOOTSTRAP_ADMIN_PASSWORD) {
  throw new Error('Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME and BOOTSTRAP_ADMIN_PASSWORD for this one-time command.');
}
if (BOOTSTRAP_ADMIN_PASSWORD.length < 14) throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 14 characters long.');

try {
  await mongoose.connect(MONGODB_URI);
  if (await User.exists({ role: 'platform_admin' })) {
    throw new Error('A Platform Admin already exists. This bootstrap command only works before the first admin is created.');
  }
  const email = BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase();
  if (await User.exists({ email })) throw new Error('An account already uses BOOTSTRAP_ADMIN_EMAIL.');
  const user = await User.create({
    name: BOOTSTRAP_ADMIN_NAME.trim(),
    email,
    password: await bcrypt.hash(BOOTSTRAP_ADMIN_PASSWORD, 12),
    role: 'platform_admin',
    permissions: [],
    active: true
  });
  console.log(`Initial Platform Admin created for ${user.email}. Remove bootstrap environment variables now.`);
} catch (error) {
  const mongoError = error.name?.startsWith('Mongo') || error.code || error.cause?.code;
  const safeConfigError = error.message?.startsWith('Invalid MONGODB_URI:') || error.message?.startsWith('Unsupported MongoDB environment');
  console.error(safeConfigError || !mongoError ? error.message : safeMongoError(error));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
