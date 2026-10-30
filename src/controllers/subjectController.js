const pool = require('../db');
const { HttpError, requireString, toId } = require('../utils/http');

// GET /api/subjects — public, for dropdowns
exports.list = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT s.subjectID, s.subjectName,
            COUNT(t.tutorID) AS tutorCount
     FROM Subject s
     LEFT JOIN Tutor_Subject ts ON ts.subjectID = s.subjectID
     LEFT JOIN Tutor t ON t.tutorID = ts.tutorID AND t.status = 'Approved'
     GROUP BY s.subjectID, s.subjectName
     ORDER BY s.subjectName`);
  res.json(rows);
};

// POST /api/admin/subjects   { subjectName }
exports.create = async (req, res) => {
  const name = requireString(req.body.subjectName, 'subjectName', 50);
  const [r] = await pool.query('INSERT INTO Subject (subjectName) VALUES (?)', [name]);
  res.status(201).json({ subjectID: r.insertId, subjectName: name });
};

// PUT /api/admin/subjects/:id   { subjectName }
exports.update = async (req, res) => {
  const id = toId(req.params.id, 'subjectID');
  const name = requireString(req.body.subjectName, 'subjectName', 50);
  const [r] = await pool.query('UPDATE Subject SET subjectName = ? WHERE subjectID = ?', [name, id]);
  if (!r.affectedRows) throw new HttpError(404, 'Subject not found');
  res.json({ subjectID: id, subjectName: name });
};

// DELETE /api/admin/subjects/:id — fails with 409 if any booking uses the subject
exports.remove = async (req, res) => {
  const id = toId(req.params.id, 'subjectID');
  const [r] = await pool.query('DELETE FROM Subject WHERE subjectID = ?', [id]);
  if (!r.affectedRows) throw new HttpError(404, 'Subject not found');
  res.json({ message: 'Subject deleted' });
};
