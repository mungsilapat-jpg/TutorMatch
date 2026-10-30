// Small helpers shared by all controllers.

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wrap async route handlers so thrown errors go to the error middleware.
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- validation ----
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// at least 8 chars, uppercase, lowercase, digit, special character
const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

function toId(value, name = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${name} must be a positive integer`);
  return n;
}

function optionalNumber(value, name) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `${name} must be a non-negative number`);
  return n;
}

function requireString(value, name, max) {
  if (typeof value !== 'string' || value.trim() === '') throw new HttpError(400, `${name} is required`);
  const v = value.trim();
  if (max && v.length > max) throw new HttpError(400, `${name} must be at most ${max} characters`);
  return v;
}

function optionalString(value, name, max) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, `${name} must be text`);
  const v = value.trim();
  if (max && v.length > max) throw new HttpError(400, `${name} must be at most ${max} characters`);
  return v || null;
}

function requireDate(value, name = 'date') {
  if (typeof value !== 'string' || !DATE_RE.test(value) || Number.isNaN(Date.parse(value)))
    throw new HttpError(400, `${name} must be YYYY-MM-DD`);
  return value;
}

function requireTime(value, name = 'time') {
  if (typeof value !== 'string' || !TIME_RE.test(value)) throw new HttpError(400, `${name} must be HH:MM`);
  return value.length === 5 ? `${value}:00` : value;
}

module.exports = {
  HttpError, asyncHandler, toId, optionalNumber, requireString, optionalString,
  requireDate, requireTime, EMAIL_RE, PASSWORD_RE,
};
