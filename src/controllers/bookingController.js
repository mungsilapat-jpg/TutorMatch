const pool = require('../db');
const {
  HttpError, toId, requireDate, requireTime, optionalString,
} = require('../utils/http');

// one booking with everything the UI needs
const BOOKING_SELECT = `
  SELECT b.bookingID, b.sessionDate, b.startTime, b.endTime, b.status, b.totalPrice, b.meetingLink,
         b.studentID, st.fullName AS studentName,
         b.tutorID, t.fullName AS tutorName,
         b.subjectID, s.subjectName,
         p.paymentID, p.method AS paymentMethod, p.status AS paymentStatus, p.paymentDate,
         r.reviewID, r.rating AS reviewRating,
         (TIMESTAMP(b.sessionDate, b.startTime) > NOW()) AS isUpcoming
  FROM Booking b
  JOIN Student st ON st.studentID = b.studentID
  JOIN Tutor   t  ON t.tutorID   = b.tutorID
  JOIN Subject s  ON s.subjectID = b.subjectID
  LEFT JOIN Payment p ON p.bookingID = b.bookingID
  LEFT JOIN Review  r ON r.bookingID = b.bookingID`;

const shape = b => ({
  ...b,
  isUpcoming: !!b.isUpcoming,
  canPay: b.status === 'Pending',
  canCancel: ['Pending', 'Confirmed'].includes(b.status) && !!b.isUpcoming,
  canReview: b.status === 'Completed' && !b.reviewID,
});

async function getBooking(id) {
  const [rows] = await pool.query(`${BOOKING_SELECT} WHERE b.bookingID = ?`, [id]);
  return rows[0] ? shape(rows[0]) : null;
}

// load a booking and make sure the logged-in user owns it
async function getOwnedBooking(req, id) {
  const b = await getBooking(id);
  if (!b) throw new HttpError(404, 'Booking not found');
  const { role, id: uid } = req.user;
  const owns = (role === 'Student' && b.studentID === uid) || (role === 'Tutor' && b.tutorID === uid);
  if (!owns) throw new HttpError(403, 'This is not your booking');
  return b;
}

// POST /api/bookings   { tutorID, subjectID, sessionDate, startTime, endTime }
// CREATE (INSERT) for the demo — all checks happen inside the CreateBooking procedure
exports.create = async (req, res) => {
  const tutorID = toId(req.body.tutorID, 'tutorID');
  const subjectID = toId(req.body.subjectID, 'subjectID');
  const sessionDate = requireDate(req.body.sessionDate, 'sessionDate');
  const startTime = requireTime(req.body.startTime, 'startTime');
  const endTime = requireTime(req.body.endTime, 'endTime');

  const [result] = await pool.query('CALL CreateBooking(?, ?, ?, ?, ?, ?)',
    [req.user.id, tutorID, subjectID, sessionDate, startTime, endTime]);
  const bookingID = result[0][0].bookingID;

  res.status(201).json(await getBooking(bookingID));
};

// GET /api/bookings/me?status=   — student sees their bookings, tutor sees bookings with them
exports.mine = async (req, res) => {
  const col = req.user.role === 'Student' ? 'b.studentID' : 'b.tutorID';
  const params = [req.user.id];
  let extra = '';
  const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
    extra = ' AND b.status = ?';
    params.push(req.query.status);
  }
  const [rows] = await pool.query(
    `${BOOKING_SELECT} WHERE ${col} = ?${extra} ORDER BY b.sessionDate DESC, b.startTime DESC`, params);
  const bookings = rows.map(shape);

  // grouped for the My Bookings tabs
  res.json({
    upcoming: bookings.filter(b => ['Pending', 'Confirmed'].includes(b.status)),
    completed: bookings.filter(b => b.status === 'Completed'),
    cancelled: bookings.filter(b => b.status === 'Cancelled'),
    all: bookings,
  });
};

// GET /api/bookings/:id
exports.getOne = async (req, res) => {
  const id = toId(req.params.id, 'bookingID');
  if (req.user.role === 'Admin') {
    const b = await getBooking(id);
    if (!b) throw new HttpError(404, 'Booking not found');
    return res.json(b);
  }
  res.json(await getOwnedBooking(req, id));
};

// POST /api/bookings/:id/pay   { method: 'QR'|'Transfer'|'Card'|'Cash', amount? }
exports.pay = async (req, res) => {
  const id = toId(req.params.id, 'bookingID');
  const b = await getOwnedBooking(req, id);
  const method = req.body.method;
  if (!['Cash', 'Transfer', 'QR', 'Card'].includes(method)) throw new HttpError(400, 'method must be Cash, Transfer, QR or Card');
  const amount = req.body.amount === undefined ? b.totalPrice : Number(req.body.amount);
  if (!Number.isFinite(amount)) throw new HttpError(400, 'amount must be a number');

  await pool.query('CALL PayBooking(?, ?, ?)', [id, amount, method]);
  res.json(await getBooking(id));
};

// PATCH /api/bookings/:id/cancel — student or tutor, before the session starts
// UPDATE status -> Cancelled; trg_booking_after_update refunds a paid payment
exports.cancel = async (req, res) => {
  const id = toId(req.params.id, 'bookingID');
  await getOwnedBooking(req, id);
  const col = req.user.role === 'Student' ? 'studentID' : 'tutorID';

  // all conditions in the WHERE so the check and the update happen atomically
  const [r] = await pool.query(
    `UPDATE Booking SET status = 'Cancelled'
     WHERE bookingID = ? AND ${col} = ?
       AND status IN ('Pending','Confirmed')
       AND TIMESTAMP(sessionDate, startTime) > NOW()`,
    [id, req.user.id]);
  if (!r.affectedRows) throw new HttpError(400, 'Only pending or confirmed bookings that have not started can be cancelled');
  res.json(await getBooking(id));
};

// POST /api/bookings/:id/review   { rating: 1-5, comment? }
// trg_review_before_insert checks ownership + Completed; UNIQUE(bookingID) = one review per booking
exports.review = async (req, res) => {
  const id = toId(req.params.id, 'bookingID');
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'rating must be 1 to 5');
  const comment = optionalString(req.body.comment, 'comment', 255);

  try {
    const [r] = await pool.query(
      'INSERT INTO Review (studentID, bookingID, rating, comment) VALUES (?, ?, ?, ?)',
      [req.user.id, id, rating, comment]);
    res.status(201).json({ reviewID: r.insertId, bookingID: id, rating, comment });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You have already reviewed this booking');
    throw err;
  }
};

// PATCH /api/bookings/:id/meeting-link   { meetingLink }  — tutor, before the session ends
exports.setMeetingLink = async (req, res) => {
  const id = toId(req.params.id, 'bookingID');
  await getOwnedBooking(req, id);
  const link = optionalString(req.body.meetingLink, 'meetingLink', 255);
  if (!link || !/^https?:\/\/\S+$/i.test(link)) throw new HttpError(400, 'meetingLink must be a valid http(s) URL');

  const [r] = await pool.query(
    `UPDATE Booking SET meetingLink = ?
     WHERE bookingID = ? AND tutorID = ?
       AND status IN ('Pending','Confirmed')
       AND TIMESTAMP(sessionDate, endTime) > NOW()`,
    [link, id, req.user.id]);
  if (!r.affectedRows) throw new HttpError(400, 'Meeting links can only be added to active bookings that have not ended');
  res.json(await getBooking(id));
};

// PATCH /api/bookings/:id/complete — tutor, after the session has ended
// trg_booking_after_update adds the session hours to Tutor.totalHours
exports.complete = async (req, res) => {
  const id = toId(req.params.id, 'bookingID');
  await getOwnedBooking(req, id);

  const [r] = await pool.query(
    `UPDATE Booking SET status = 'Completed'
     WHERE bookingID = ? AND tutorID = ?
       AND status = 'Confirmed'
       AND TIMESTAMP(sessionDate, endTime) <= NOW()`,
    [id, req.user.id]);
  if (!r.affectedRows) throw new HttpError(400, 'Only paid (Confirmed) sessions that have already ended can be completed');
  res.json(await getBooking(id));
};

exports.BOOKING_SELECT = BOOKING_SELECT;
exports.shape = shape;
