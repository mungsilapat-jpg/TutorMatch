require('dotenv').config();
const app = require('./app');
const pool = require('./db');

const PORT = Number(process.env.PORT || 3000);

// All credentials live in .env — stop early with a clear message if any are missing
const REQUIRED = ['DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
const missing = REQUIRED.filter(k => !process.env[k]);
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(', ')} — copy .env.example to .env and fill them in`);
  process.exit(1);
}

(async () => {
  try {
    await pool.query('SELECT 1');
    console.log(`Connected to MySQL database "${process.env.DB_NAME}"`);
  } catch (err) {
    console.error('Cannot connect to MySQL — check DB_* values in .env\n', err.message);
    process.exit(1);
  }
  app.listen(PORT, () => console.log(`TutorMatch API running at http://localhost:${PORT}`));
})();
