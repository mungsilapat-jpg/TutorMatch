// Authentication (JWT) and role-based access control.
// The frontend sends:  Authorization: Bearer <token>
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { HttpError, asyncHandler } = require('../utils/http');

// The signing secret comes only from .env — no fallback value is written in the code.
// server.js refuses to start if it is missing.
const SECRET = () => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return process.env.JWT_SECRET;
};

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET(), { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
}

// Any logged-in user. Sets req.user = { id, role }
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Please log in'));
  try {
    const payload = jwt.verify(token, SECRET());
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch {
    next(new HttpError(401, 'Session expired, please log in again'));
  }
}

// Only the listed roles: requireRole('Student'), requireRole('Student', 'Tutor') ...
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(new HttpError(403, 'You do not have permission for this action'));
  next();
};

// Tutor whose account is Approved (status is read fresh from the DB, so approval takes effect without re-login)
const requireApprovedTutor = asyncHandler(async (req, res, next) => {
  if (req.user.role !== 'Tutor') throw new HttpError(403, 'Tutors only');
  const [rows] = await pool.query('SELECT status FROM Tutor WHERE tutorID = ?', [req.user.id]);
  if (!rows.length) throw new HttpError(401, 'Account not found');
  if (rows[0].status !== 'Approved') throw new HttpError(403, `Your tutor account is ${rows[0].status}`);
  next();
});

module.exports = { signToken, requireAuth, requireRole, requireApprovedTutor };
