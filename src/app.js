const path = require('path');
const express = require('express');
const cors = require('cors');
const routes = require('./routes');

const app = express();

app.use(cors());                       // lets the frontend call the API from another port (e.g. Live Server :5500)
app.use(express.json({ limit: '100kb' }));

// The frontend can be put in /public and opened at http://localhost:3000
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', routes);

// unknown /api route
app.use('/api', (req, res) => res.status(404).json({ error: `No route ${req.method} ${req.originalUrl}` }));

// Error handler: turns thrown errors and MySQL errors into clean JSON  { error: "message" }
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });

  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });

  // SIGNAL SQLSTATE '45000' from our triggers / procedures -> show their message to the user
  if (err.sqlState === '45000') return res.status(400).json({ error: err.sqlMessage });

  switch (err.code) {
    case 'ER_DUP_ENTRY': return res.status(409).json({ error: 'This record already exists' });
    case 'ER_ROW_IS_REFERENCED':
    case 'ER_ROW_IS_REFERENCED_2': return res.status(409).json({ error: 'This record is still used by other data' });
    case 'ER_NO_REFERENCED_ROW_2': return res.status(400).json({ error: 'A referenced record does not exist' });
    case 'ER_CHECK_CONSTRAINT_VIOLATED': return res.status(400).json({ error: 'A value is out of the allowed range' });
    default:
      console.error(err);
      return res.status(500).json({ error: 'Something went wrong on the server' });
  }
});

module.exports = app;
