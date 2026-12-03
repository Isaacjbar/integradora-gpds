const bcrypt = require('bcryptjs');
const pool = require('./db');
const config = require('./config');
const { migrate } = require('./schema');
const { createApp } = require('./app');

async function waitForDb(tries = 30) {
  for (let i = 0; i < tries; i += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Database not reachable');
}

(async () => {
  await waitForDb();
  await migrate(pool, config, bcrypt);
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, () => console.log(`${config.name} API listening on ${port}`));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
