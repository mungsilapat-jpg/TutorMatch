const pool = require('../db');
const { HttpError, toId } = require('../utils/http');
const { BOOKING_SELECT, shape } = require('./bookingController');

// GET /api/admin/tutors?status=Pending|Approved|Rejected
exports.listTutors = async (req, res) => {
  const STATUSES = ['Pending', 'Approved', 'Rejected'];
  const params = [];
  let where = '';
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
    where = 'WHERE t.status = ?';
    params.push(req.query.status);
  }
  const [rows] = await pool.query(
    `SELECT t.tutorID, t.fullName, t.email, t.bio, t.hourlyRate, t.status,
            t.avgRating, t.totalReviews, t.totalHours,
            GROUP_CONCAT(s.subjectName ORDER BY s.subjectName SEPARATOR ', ') AS subjects
     FROM Tutor t
     LEFT JOIN Tutor_Subject ts ON ts.tutorID = t.tutorID
     LEFT JOIN Subject s ON s.subjectID = ts.subjectID
     ${where}
     GROUP BY t.tutorID
     ORDER BY FIELD(t.status, 'Pending', 'Approved', 'Rejected'), t.tutorID`, params);
  res.json(rows.map(r => ({ ...r, subjects: r.subjects ? r.subjects.split(', ') : [] })));
};

// PATCH /api/admin/tutors/:id/status   { status: 'Approved' | 'Rejected' }
// UPDATE operation for the demo
exports.setTutorStatus = async (req, res) => {
  const id = toId(req.params.id, 'tutorID');
  const status = req.body.status;
  if (!['Approved', 'Rejected', 'Pending'].includes(status)) throw new HttpError(400, 'status must be Approved, Rejected or Pending');

  const [r] = await pool.query('UPDATE Tutor SET status = ? WHERE tutorID = ?', [status, id]);
  if (!r.affectedRows) throw new HttpError(404, 'Tutor not found');
  const [rows] = await pool.query('SELECT tutorID, fullName, email, status FROM Tutor WHERE tutorID = ?', [id]);
  res.json(rows[0]);
};

// GET /api/admin/bookings?status=
exports.listBookings = async (req, res) => {
  const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
  const params = [];
  let where = '';
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
    where = 'WHERE b.status = ?';
    params.push(req.query.status);
  }
  const [rows] = await pool.query(`${BOOKING_SELECT} ${where} ORDER BY b.sessionDate DESC, b.startTime DESC`, params);
  res.json(rows.map(shape));
};

// GET /api/admin/payments?status=Paid|Refunded|Pending
exports.listPayments = async (req, res) => {
  const STATUSES = ['Paid', 'Refunded', 'Pending'];
  const params = [];
  let where = '';
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
    where = 'WHERE p.status = ?';
    params.push(req.query.status);
  }
  const [rows] = await pool.query(
    `SELECT p.paymentID, p.bookingID, p.amount, p.method, p.paymentDate, p.status,
            st.fullName AS studentName, t.fullName AS tutorName, b.sessionDate
     FROM Payment p
     JOIN Booking b ON b.bookingID = p.bookingID
     JOIN Student st ON st.studentID = b.studentID
     JOIN Tutor t ON t.tutorID = b.tutorID
     ${where}
     ORDER BY p.paymentDate DESC`, params);
  res.json(rows);
};

// GET /api/admin/stats — numbers for the admin overview cards
exports.stats = async (req, res) => {
  const [[s]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM Student)                                         AS students,
       (SELECT COUNT(*) FROM Tutor WHERE status = 'Approved')                 AS approvedTutors,
       (SELECT COUNT(*) FROM Tutor WHERE status = 'Pending')                  AS pendingTutors,
       (SELECT COUNT(*) FROM Booking)                                         AS bookings,
       (SELECT COALESCE(SUM(amount), 0) FROM Payment WHERE status = 'Paid')   AS totalPaid,
       (SELECT COALESCE(SUM(amount), 0) FROM Payment WHERE status = 'Refunded') AS totalRefunded`);
  // "Bookings by status" card — always all 4 statuses, even if 0
  const [statusRows] = await pool.query('SELECT status, COUNT(*) AS count FROM Booking GROUP BY status');
  const byStatus = Object.fromEntries(statusRows.map(r => [r.status, Number(r.count)]));
  const bookingsByStatus = ['Completed', 'Confirmed', 'Pending', 'Cancelled']
    .map(status => ({ status, count: byStatus[status] || 0 }));

  // "Most booked subjects" card — top 5, cancelled bookings not counted
  const [topSubjects] = await pool.query(
    `SELECT s.subjectID, s.subjectName, COUNT(*) AS bookings
     FROM Booking b JOIN Subject s ON s.subjectID = b.subjectID
     WHERE b.status <> 'Cancelled'
     GROUP BY s.subjectID, s.subjectName
     ORDER BY bookings DESC, s.subjectName
     LIMIT 5`);

  res.json({
    ...s,
    totalPaid: Number(s.totalPaid),
    totalRefunded: Number(s.totalRefunded),
    bookingsByStatus,
    topSubjects,
  });
};
