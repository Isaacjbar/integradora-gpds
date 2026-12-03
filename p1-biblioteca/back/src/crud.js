const express = require('express');
const { requireRole } = require('./auth');
const { validateBody } = require('./validate');

// Builds a CRUD router from a resource definition.
// access 'catalog': everyone reads, only SUPERADMIN writes.
// access 'owned':   USER manages own rows, SUPERADMIN sees and manages all.
function buildCrud(pool, res) {
  const router = express.Router();
  const names = res.fields.map((f) => f.name);
  const isOwned = res.access === 'owned';
  const writeGuard = isOwned ? (_q, _s, next) => next() : requireRole('SUPERADMIN');

  const scope = (user) => (isOwned && user.role !== 'SUPERADMIN' ? { where: ' WHERE user_id = ?', args: [user.id] } : { where: '', args: [] });

  router.get('/', async (req, r) => {
    const s = scope(req.user);
    const [rows] = await pool.query(`SELECT * FROM \`${res.table}\`${s.where} ORDER BY id DESC LIMIT 500`, s.args);
    r.json(rows);
  });

  router.get('/:id', async (req, r) => {
    const s = scope(req.user);
    const [rows] = await pool.query(`SELECT * FROM \`${res.table}\` WHERE id = ?${s.where ? ' AND user_id = ?' : ''}`, [req.params.id, ...s.args]);
    if (!rows.length) return r.status(404).json({ error: 'No encontrado' });
    r.json(rows[0]);
  });

  router.post('/', writeGuard, async (req, r) => {
    const { errors, clean } = validateBody(res.fields, req.body || {});
    if (errors.length) return r.status(400).json({ error: errors.join('; ') });
    if (isOwned) clean.user_id = req.user.id;
    const keys = Object.keys(clean);
    try {
      const [out] = await pool.query(
        `INSERT INTO \`${res.table}\` (${keys.map((k) => `\`${k}\``).join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
        keys.map((k) => clean[k]),
      );
      r.status(201).json({ id: out.insertId, ...clean });
    } catch (e) {
      r.status(e.code === 'ER_NO_REFERENCED_ROW_2' ? 400 : 500).json({ error: e.code === 'ER_NO_REFERENCED_ROW_2' ? 'Referencia inexistente' : 'Error al guardar' });
    }
  });

  router.put('/:id', writeGuard, async (req, r) => {
    const { errors, clean } = validateBody(res.fields, req.body || {}, { partial: true });
    if (errors.length) return r.status(400).json({ error: errors.join('; ') });
    const keys = Object.keys(clean).filter((k) => names.includes(k));
    if (!keys.length) return r.status(400).json({ error: 'Nada que actualizar' });
    const s = scope(req.user);
    const [out] = await pool.query(
      `UPDATE \`${res.table}\` SET ${keys.map((k) => `\`${k}\` = ?`).join(',')} WHERE id = ?${s.where ? ' AND user_id = ?' : ''}`,
      [...keys.map((k) => clean[k]), req.params.id, ...s.args],
    );
    if (!out.affectedRows) return r.status(404).json({ error: 'No encontrado' });
    r.json({ ok: true });
  });

  router.delete('/:id', writeGuard, async (req, r) => {
    const s = scope(req.user);
    try {
      const [out] = await pool.query(`DELETE FROM \`${res.table}\` WHERE id = ?${s.where ? ' AND user_id = ?' : ''}`, [req.params.id, ...s.args]);
      if (!out.affectedRows) return r.status(404).json({ error: 'No encontrado' });
      r.json({ ok: true });
    } catch (e) {
      r.status(e.code === 'ER_ROW_IS_REFERENCED_2' ? 409 : 500).json({ error: e.code === 'ER_ROW_IS_REFERENCED_2' ? 'Tiene registros relacionados' : 'Error al eliminar' });
    }
  });

  return router;
}

module.exports = { buildCrud };
