'use strict';
// Shared test helpers. Tests run against a REAL PostgreSQL (set TEST_DATABASE_URL), because the
// things worth proving here (primary-key races, row locking) do not exist in an in-memory fake.
const { spawn } = require('child_process');
const http = require('http');
const crypto = require('crypto');

const URL = process.env.TEST_DATABASE_URL;
function requireDb(t) {
  if (!URL) { t.skip('TEST_DATABASE_URL is not set'); return false; }
  return true;
}

async function freshDb() {
  process.env.DATABASE_URL = URL;
  process.env.DATABASE_SSL = 'false';
  const db = require('../db');
  const pool = db.pool || db.getPool();
  await pool.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  const ok = await db.init();
  if (!ok) throw new Error('db.init() failed');
  return db;
}

async function addUser(db, id = 'u_' + crypto.randomBytes(4).toString('hex')) {
  await db.query(`INSERT INTO users (id, name, email) VALUES ($1, 'Test', $2)`, [id, id + '@example.com']);
  return id;
}

function sign(body, secret) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
}

function post(port, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...headers } },
      res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject); req.end(body);
  });
}

// Start the real server as a child process (web role only: no pollers, no queue worker).
function startServer(env) {
  const port = 3900 + Math.floor(Math.random() * 90);
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), PROCESS_ROLE: 'web', DATABASE_URL: URL, DATABASE_SSL: 'false',
           JWT_SECRET: 'test-jwt', SESSION_SECRET: 'test-session', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  const ready = new Promise((resolve, reject) => {
    const t0 = Date.now();
    (function poll() {
      http.get({ host: '127.0.0.1', port, path: '/api/system/status' }, r => { r.resume(); resolve(); })
        .on('error', () => Date.now() - t0 > 20000 ? reject(new Error('server did not start:\n' + log)) : setTimeout(poll, 200));
    })();
  });
  return { port, child, ready, logs: () => log, stop: () => new Promise(r => { child.once('exit', r); child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 3000); }) };
}

module.exports = { requireDb, freshDb, addUser, sign, post, startServer, URL };
