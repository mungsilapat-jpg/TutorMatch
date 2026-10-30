const bcrypt = require('bcryptjs');
const pool = require('../db');
const { signToken } = require('../middleware/auth');
const {
  HttpError, requireString, optionalString, toId, EMAIL_RE, PASSWORD_RE,
} = require('../utils/http');

// Email must be unique across Student, Tutor and Admin (UNIQUE only works inside one table)
async function emailTaken(conn, email) {
  const [rows] = await conn.query(
    `SELECT 1 FROM Student WHERE email = ?
     UNION SELECT 1 FROM Tutor WHERE email = ?
     UNION SELECT 1 FROM Admin WHERE email = ?`,
    [email, email, email]);
  return rows.length > 0;
}

// POST /api/auth/register
exports.register = async (req, res) => {
  const role = req.body.role;
  if (!['Student', 'Tutor'].includes(role)) throw new HttpError(400, 'role must be Student or Tutor');

  const fullName = requireString(req.body.fullName, 'fullName', 70);
  const email = requireString(req.body.email, 'email', 100).toLowerCase();
  const password = req.body.password;
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Invalid email format');
  if (typeof password !== 'string' || !PASSWORD_RE.test(password))
    throw new HttpError(400, 'Password needs at least 8 characters with uppercase, lowercase, a digit and a special character');

  const hash = await bcrypt.hash(password, 10);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (await emailTaken(conn, email)) throw new HttpError(409, 'Email is already registered');

    let id;
    if (role === 'Student') {
      const phone = optionalString(req.body.phone, 'phone', 15);
      const [r] = await conn.query(
        'INSERT INTO Student (fullName, email, password, phone) VALUES (?, ?, ?, ?)',
        [fullName, email, hash, phone]);
      id = r.insertId;
    } else {
      const hourlyRate = Number(req.body.hourlyRate);
      if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) throw new HttpError(400, 'hourlyRate must be greater than 0');
      const bio = optionalString(req.body.bio, 'bio', 255);
      const [r] = await conn.query(
        `INSERT INTO Tutor (fullName, email, password, bio, hourlyRate, status)
         VALUES (?, ?, ?, ?, ?, 'Pending')`,
        [fullName, email, hash, bio, hourlyRate]);
      id = r.insertId;

      const subjectIDs = Array.isArray(req.body.subjectIDs) ? [...new Set(req.body.subjectIDs.map(s => toId(s, 'subjectID')))] : [];
      for (const sid of subjectIDs) {
        await conn.query('INSERT INTO Tutor_Subject (tutorID, subjectID) VALUES (?, ?)', [id, sid]);
      }
    }
    await conn.commit();

    const user = { id, role, fullName, email, ...(role === 'Tutor' && { status: 'Pending' }) };
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

// POST /api/auth/login   { email, password }
exports.login = async (req, res) => {
  const email = requireString(req.body.email, 'email', 100).toLowerCase();
  const password = requireString(req.body.password, 'password');

  const [rows] = await pool.query(
    `SELECT studentID AS id, 'Student' AS role, fullName, email, password, NULL AS status FROM Student WHERE email = ?
     UNION ALL
     SELECT tutorID, 'Tutor', fullName, email, password, status FROM Tutor WHERE email = ?
     UNION ALL
     SELECT adminID, 'Admin', fullName, email, password, NULL FROM Admin WHERE email = ?`,
    [email, email, email]);

  const found = rows[0];
  // same message for wrong email or wrong password, so attackers can't tell which emails exist
  if (!found || !(await bcrypt.compare(password, found.password)))
    throw new HttpError(401, 'Incorrect email or password');

  const user = { id: found.id, role: found.role, fullName: found.fullName, email: found.email };
  if (found.role === 'Tutor') user.status = found.status;
  res.json({ token: signToken(user), user });
};

// POST /api/auth/logout — JWT is stateless; the frontend just deletes its token
exports.logout = async (req, res) => {
  res.json({ message: 'Logged out' });
};

// GET /api/auth/me — who is logged in (frontend uses this to restore a session on page load)
exports.me = async (req, res) => {
  const { id, role } = req.user;
  let sql;
  if (role === 'Student') sql = 'SELECT studentID AS id, fullName, email, phone FROM Student WHERE studentID = ?';
  else if (role === 'Tutor') sql = 'SELECT tutorID AS id, fullName, email, bio, hourlyRate, status FROM Tutor WHERE tutorID = ?';
  else sql = 'SELECT adminID AS id, fullName, email FROM Admin WHERE adminID = ?';
  const [rows] = await pool.query(sql, [id]);
  if (!rows.length) throw new HttpError(401, 'Account not found');
  res.json({ ...rows[0], role });
};
