// Shared MySQL connection pool (mysql2/promise).
// Every query in this project uses ? placeholders — never build SQL by joining strings.
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'tutormatch_app',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'tutormatch',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,     // return DATE/DATETIME as strings ('2026-11-06') — no timezone shifting
  decimalNumbers: true,  // return DECIMAL as JS numbers (600 instead of '600.00')
});

module.exports = pool;
