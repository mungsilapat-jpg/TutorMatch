require('dotenv').config();
const app = require('./app');
const pool = require('./db');

const PORT = Number(process.env.PORT || 3000);

(async () => {
  try {
    await pool.query('SELECT 1');
    console.log(`Connected to MySQL database "${process.env.DB_NAME || 'tutormatch'}"`);
  } catch (err) {
    console.error('Cannot connect to MySQL — check DB_* values in .env\n', err.message);
    process.exit(1);
  }
  app.listen(PORT, () => console.log(`TutorMatch API running at http://localhost:${PORT}`));
})();
