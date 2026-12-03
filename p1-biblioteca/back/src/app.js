const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const pool = require('./db');
const config = require('./config');
const { sign, requireAuth } = require('./auth');
const { validateCredentials } = require('./validate');
const { buildCrud } = require('./crud');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });

  app.get('/health', (_req, res) => res.json({ status: 'ok', app: config.name }));

  app.post('/auth/register', authLimiter, wrap(async (req, res) => {
    const errors = validateCredentials(req.body || {}, { requireName: true });
    if (errors.length) return res.status(400).json({ error: errors.join('; ') });
    const { name, email, password } = req.body;
    const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (exists.length) return res.status(409).json({ error: 'El correo ya está registrado' });
    const hash = await bcrypt.hash(password, 10);
    const [out] = await pool.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', [name.trim(), email, hash, 'USER']);
    const user = { id: out.insertId, name: name.trim(), role: 'USER' };
    res.status(201).json({ token: sign(user), user });
  }));

  app.post('/auth/login', authLimiter, wrap(async (req, res) => {
    const errors = validateCredentials(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join('; ') });
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [req.body.email]);
    const u = rows[0];
    if (!u || !(await bcrypt.compare(req.body.password, u.password_hash))) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }
    const user = { id: u.id, name: u.name, role: u.role };
    res.json({ token: sign(user), user });
  }));

  // Lets the frontend render menus and forms from the same definition.
  app.get('/meta', requireAuth, (req, res) => {
    res.json({ name: config.name, tagline: config.tagline, color: config.color, role: req.user.role, resources: config.resources.map(({ seed, ...r }) => r) });
  });

  for (const r of config.resources) app.use(`/${r.table}`, requireAuth, buildCrud(pool, r));

  app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Error interno' });
  });
  return app;
}

module.exports = { createApp };
