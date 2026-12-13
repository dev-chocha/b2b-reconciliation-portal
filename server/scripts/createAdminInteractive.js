import { emitKeypressEvents } from 'node:readline';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { getMongoUri, loadServerEnv, safeMongoError } from '../utils/mongoConfig.js';

const databaseNameRequired = 'b2bportal';
const input = process.stdin;

function askLine(promptText, { hidden = false } = {}) {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Run npm run create-admin from an interactive VS Code terminal.');
  }

  emitKeypressEvents(input);
  process.stdout.write(promptText);

  return new Promise((resolve, reject) => {
    const previousRawMode = input.isRaw;
    let value = '';

    const cleanup = () => {
      input.off('keypress', onKeypress);
      input.setRawMode(previousRawMode);
      input.pause();
      process.stdout.write('\n');
    };

    const onKeypress = (character, key = {}) => {
      if (key.ctrl && (key.name === 'c' || key.name === 'd')) {
        cleanup();
        reject(new Error('Admin creation cancelled.'));
        return;
      }
      if (key.name === 'return' || key.name === 'enter') {
        cleanup();
        resolve(value);
        return;
      }
      if (key.name === 'backspace') {
        const chars = Array.from(value);
        if (chars.length) {
          chars.pop();
          value = chars.join('');
          if (!hidden) process.stdout.write('\b \b');
        }
        return;
      }
      if (typeof character === 'string' && character && !key.ctrl && !key.meta) {
        value += character;
        if (!hidden) process.stdout.write(character);
      }
    };

    input.on('keypress', onKeypress);
    input.setRawMode(true);
    input.resume();
  });
}

function isMongoError(error) {
  return Boolean(error?.name?.startsWith('Mongo') || error?.code || error?.cause?.code);
}

async function main() {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Run npm run create-admin from an interactive VS Code terminal.');
  }

  loadServerEnv();
  const mongoUri = getMongoUri();
  await mongoose.connect(mongoUri);

  if (mongoose.connection.name !== databaseNameRequired) {
    throw new Error('Connected database is not b2bportal. No data was changed. Set MONGODB_URI to the intended Atlas database.');
  }

  if (await User.exists({ role: 'platform_admin' })) {
    console.log('A Platform Admin already exists in b2bportal. No changes were made.');
    return;
  }

  const name = (await askLine('Full Name: ')).trim();
  const email = (await askLine('Email Address (Login User ID): ')).trim().toLowerCase();
  const password = await askLine('Password (input hidden): ', { hidden: true });
  const confirmation = await askLine('Confirm Password (input hidden): ', { hidden: true });

  if (!name) throw new Error('Full Name is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (password.length < 14) throw new Error('Use a password with at least 14 characters.');
  if (password !== confirmation) throw new Error('The passwords do not match. No account was created.');
  if (await User.exists({ email })) throw new Error('That email address is already registered. No account was created.');

  // Recheck after prompting to avoid creating a second admin if another
  // operator completed the bootstrap while these details were being entered.
  if (await User.exists({ role: 'platform_admin' })) {
    throw new Error('A Platform Admin was created during this session. No account was added.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name,
    email,
    password: passwordHash,
    role: 'platform_admin',
    permissions: [],
    active: true
  });

  console.log('Platform Admin account created successfully in b2bportal.');
  console.log('You can now sign in to the deployed website using the email address you entered.');
}

try {
  await main();
} catch (error) {
  console.error(isMongoError(error) ? safeMongoError(error) : error.message);
  process.exitCode = 1;
} finally {
  if (input.isTTY && input.isRaw) input.setRawMode(false);
  input.pause();
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
