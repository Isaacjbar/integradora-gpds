const SQL_TYPES = {
  string: (f) => `VARCHAR(${f.max || 255})`,
  text: () => 'TEXT',
  int: () => 'INT',
  fk: () => 'INT',
  decimal: () => 'DECIMAL(10,2)',
  date: () => 'DATE',
  enum: (f) => `ENUM(${f.options.map((o) => `'${o}'`).join(',')})`,
};

function columnSql(f) {
  return `\`${f.name}\` ${SQL_TYPES[f.type](f)}${f.required ? ' NOT NULL' : ' NULL'}`;
}

function tableSql(res) {
  const cols = res.fields.map(columnSql);
  if (res.access === 'owned') cols.push('`user_id` INT NOT NULL');
  const fks = res.fields.filter((f) => f.type === 'fk').map((f) => `FOREIGN KEY (\`${f.name}\`) REFERENCES \`${f.ref}\`(id)`);
  if (res.access === 'owned') fks.push('FOREIGN KEY (`user_id`) REFERENCES `users`(id)');
  return `CREATE TABLE IF NOT EXISTS \`${res.table}\` (id INT AUTO_INCREMENT PRIMARY KEY, ${[...cols, 'created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP', ...fks].join(', ')}) ENGINE=InnoDB`;
}

const USERS_SQL = `CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('SUPERADMIN','USER') NOT NULL DEFAULT 'USER',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB`;

async function migrate(pool, config, bcrypt) {
  await pool.query(USERS_SQL);
  for (const res of config.resources) await pool.query(tableSql(res));

  for (const res of config.resources) {
    if (!res.seed) continue;
    const [[{ n }]] = await pool.query(`SELECT COUNT(*) n FROM \`${res.table}\``);
    if (n > 0) continue;
    for (const row of res.seed) {
      const keys = Object.keys(row);
      await pool.query(
        `INSERT INTO \`${res.table}\` (${keys.map((k) => `\`${k}\``).join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
        keys.map((k) => row[k]),
      );
    }
  }

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (email && password) {
    const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (!rows.length) {
      const hash = await bcrypt.hash(password, 10);
      await pool.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', ['Super Admin', email, hash, 'SUPERADMIN']);
    }
  }
}

module.exports = { migrate, tableSql };
