const pool = require('../db');
const {
  HttpError, toId, optionalNumber, optionalString, requireDate,
} = require('../utils/http');

// subjects of a tutor as [{subjectID, subjectName}] — used by several endpoints
async function subjectsOf(tutorID) {
  const [rows] = await pool.query(
    `SELECT s.subjectID, s.subjectName
     FROM Tutor_Subject ts JOIN Subject s ON s.subjectID = ts.subjectID
     WHERE ts.tutorID = ? ORDER BY s.subjectName`, [tutorID]);
  return rows;
}

// "active student" = has a Confirmed/Completed session with this tutor in the last 30 days or upcoming
const ACTIVE_STUDENTS_SQL = `
  SELECT COUNT(DISTINCT studentID) AS activeStudents
  FROM Booking
  WHERE tutorID = ? AND status IN ('Confirmed','Completed')
    AND sessionDate >= CURDATE() - INTERVAL 30 DAY`;

// =============================================================
// Public
// =============================================================

// GET /api/tutors?subjectID=1,3&minRate=&maxRate=&minRating=&q=&sort=&page=&limit=
// READ (SELECT) for the demo: only Approved tutors, joined with Tutor_Subject and Subject
//   subjectID : one id or several comma-separated ids (tutor teaches ANY of them)
//   q         : matches the tutor's name OR a subject they teach
exports.search = async (req, res) => {
  const subjectIDs = req.query.subjectID
    ? [...new Set(String(req.query.subjectID).split(',').filter(Boolean).map(s => toId(s, 'subjectID')))]
    : [];
  const minRate = optionalNumber(req.query.minRate, 'minRate');
  const maxRate = optionalNumber(req.query.maxRate, 'maxRate');
  const minRating = optionalNumber(req.query.minRating, 'minRating');
  const q = optionalString(req.query.q, 'q', 70);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));

  // sort is chosen from a fixed list (column names can't be ? placeholders)
  const SORTS = {
    rating: 't.avgRating DESC, t.totalReviews DESC',
    priceAsc: 't.hourlyRate ASC',
    priceDesc: 't.hourlyRate DESC',
    hours: 't.totalHours DESC',
  };
  const orderBy = SORTS[req.query.sort] || SORTS.rating;

  const where = [`t.status = 'Approved'`];
  const params = [];
  if (subjectIDs.length) {
    // one ? per id, e.g. IN (?, ?, ?)
    where.push(`EXISTS (SELECT 1 FROM Tutor_Subject x WHERE x.tutorID = t.tutorID AND x.subjectID IN (${subjectIDs.map(() => '?').join(', ')}))`);
    params.push(...subjectIDs);
  }
  if (minRate !== null) { where.push('t.hourlyRate >= ?'); params.push(minRate); }
  if (maxRate !== null) { where.push('t.hourlyRate <= ?'); params.push(maxRate); }
  if (minRating !== null) { where.push('t.avgRating >= ?'); params.push(minRating); }
  if (q) {
    where.push(`(t.fullName LIKE ? OR EXISTS (
                   SELECT 1 FROM Tutor_Subject y JOIN Subject sy ON sy.subjectID = y.subjectID
                   WHERE y.tutorID = t.tutorID AND sy.subjectName LIKE ?))`);
    params.push(`%${q}%`, `%${q}%`);
  }
  const whereSql = where.join(' AND ');

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM Tutor t WHERE ${whereSql}`, params);

  const [rows] = await pool.query(
    `SELECT t.tutorID, t.fullName, t.bio, t.hourlyRate, t.avgRating, t.totalReviews, t.totalHours,
            GROUP_CONCAT(s.subjectName ORDER BY s.subjectName SEPARATOR ', ') AS subjects
     FROM Tutor t
     LEFT JOIN Tutor_Subject ts ON ts.tutorID = t.tutorID
     LEFT JOIN Subject s ON s.subjectID = ts.subjectID
     WHERE ${whereSql}
     GROUP BY t.tutorID
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]);

  res.json({
    page, limit, total, totalPages: Math.ceil(total / limit),
    tutors: rows.map(r => ({ ...r, subjects: r.subjects ? r.subjects.split(', ') : [] })),
  });
};

// GET /api/tutors/:id — profile + subjects + reviews (Approved tutors only)
exports.getById = async (req, res) => {
  const id = toId(req.params.id, 'tutorID');
  const [rows] = await pool.query(
    `SELECT tutorID, fullName, bio, hourlyRate, avgRating, totalReviews, totalHours
     FROM Tutor WHERE tutorID = ? AND status = 'Approved'`, [id]);
  if (!rows.length) throw new HttpError(404, 'Tutor not found');

  const [reviews] = await pool.query(
    `SELECT r.reviewID, r.rating, r.comment, r.dateCreated,
            st.fullName AS studentName, s.subjectName
     FROM Review r
     JOIN Booking b ON b.bookingID = r.bookingID
     JOIN Student st ON st.studentID = r.studentID
     JOIN Subject s ON s.subjectID = b.subjectID
     WHERE b.tutorID = ?
     ORDER BY r.dateCreated DESC`, [id]);

  const [[{ activeStudents }]] = await pool.query(ACTIVE_STUDENTS_SQL, [id]);

  res.json({ ...rows[0], activeStudents, subjects: await subjectsOf(id), reviews });
};

// GET /api/tutors/:id/booked-slots?date=YYYY-MM-DD — times already taken (to grey out in the UI)
exports.bookedSlots = async (req, res) => {
  const id = toId(req.params.id, 'tutorID');
  const date = requireDate(req.query.date);
  const [rows] = await pool.query(
    `SELECT startTime, endTime FROM Booking
     WHERE tutorID = ? AND sessionDate = ? AND status <> 'Cancelled'
     ORDER BY startTime`, [id, date]);
  res.json({ tutorID: id, date, booked: rows });
};

// =============================================================
// Logged-in tutor (/api/tutors/me/...)
// =============================================================

// GET /api/tutors/me/dashboard
exports.dashboard = async (req, res) => {
  const id = req.user.id;
  const [rows] = await pool.query(
    `SELECT tutorID, fullName, email, bio, hourlyRate, status, avgRating, totalReviews, totalHours
     FROM Tutor WHERE tutorID = ?`, [id]);
  if (!rows.length) throw new HttpError(404, 'Tutor not found');
  const tutor = rows[0];
  const subjects = await subjectsOf(id);

  // pending/rejected tutors only see a waiting message (plus their profile so they can edit it)
  if (tutor.status !== 'Approved') {
    return res.json({
      tutor, subjects, approved: false,
      message: tutor.status === 'Pending'
        ? 'Your account is waiting for admin approval.'
        : 'Your tutor application was rejected.',
    });
  }

  const [[{ activeStudents }]] = await pool.query(ACTIVE_STUDENTS_SQL, [id]);

  const [[stats]] = await pool.query(
    `SELECT
       SUM(b.status = 'Pending')                                             AS pendingBookings,
       SUM(b.status = 'Confirmed' AND TIMESTAMP(b.sessionDate, b.startTime) > NOW()) AS upcomingSessions,
       SUM(b.status = 'Completed')                                             AS completedSessions
     FROM Booking b WHERE b.tutorID = ?`, [id]);

  const [[earn]] = await pool.query(
    `SELECT COALESCE(SUM(p.amount), 0) AS monthlyEarnings
     FROM Payment p JOIN Booking b ON b.bookingID = p.bookingID
     WHERE b.tutorID = ? AND p.status = 'Paid'
       AND p.paymentDate >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`, [id]);

  // ?status=Pending|Confirmed|Completed|Cancelled|All  (default: Pending + Confirmed)
  const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
  let statusSql = `b.status IN ('Pending','Confirmed')`;
  const bParams = [id];
  if (req.query.status === 'All') statusSql = '1 = 1';
  else if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new HttpError(400, `status must be All or one of ${STATUSES.join(', ')}`);
    statusSql = 'b.status = ?';
    bParams.push(req.query.status);
  }

  const BOOKING_COLS = `
    SELECT b.bookingID, b.sessionDate, b.startTime, b.endTime, b.status, b.totalPrice, b.meetingLink,
           st.studentID, st.fullName AS studentName, st.phone AS studentPhone, s.subjectName,
           ROUND(TIME_TO_SEC(TIMEDIFF(b.endTime, b.startTime)) / 3600, 2) AS hours,
           p.status AS paymentStatus,
           (b.status = 'Confirmed' AND TIMESTAMP(b.sessionDate, b.endTime) <= NOW()) AS canComplete,
           (b.status IN ('Pending','Confirmed') AND TIMESTAMP(b.sessionDate, b.startTime) > NOW()) AS canCancel,
           (b.status IN ('Pending','Confirmed') AND TIMESTAMP(b.sessionDate, b.endTime) > NOW()) AS canEditLink
    FROM Booking b
    JOIN Student st ON st.studentID = b.studentID
    JOIN Subject s ON s.subjectID = b.subjectID
    LEFT JOIN Payment p ON p.bookingID = b.bookingID`;
  const flags = b => ({ ...b, canComplete: !!b.canComplete, canCancel: !!b.canCancel, canEditLink: !!b.canEditLink });

  const [bookings] = await pool.query(
    `${BOOKING_COLS} WHERE b.tutorID = ? AND ${statusSql}
     ORDER BY b.sessionDate DESC, b.startTime DESC`, bParams);

  // "Today" card
  const [today] = await pool.query(
    `${BOOKING_COLS} WHERE b.tutorID = ? AND b.sessionDate = CURDATE() AND b.status IN ('Pending','Confirmed','Completed')
     ORDER BY b.startTime`, [id]);

  // "Sessions per week" chart: last 8 weeks (Monday-based), weeks with 0 sessions included
  const [weekRows] = await pool.query(
    `SELECT YEARWEEK(sessionDate, 3) AS yw, COUNT(*) AS sessions
     FROM Booking
     WHERE tutorID = ? AND status IN ('Confirmed','Completed')
       AND sessionDate >= CURDATE() - INTERVAL 7 WEEK - INTERVAL WEEKDAY(CURDATE()) DAY
       AND sessionDate <= CURDATE() + INTERVAL (6 - WEEKDAY(CURDATE())) DAY
     GROUP BY yw`, [id]);
  const counts = Object.fromEntries(weekRows.map(r => [String(r.yw), Number(r.sessions)]));
  const [weeks] = await pool.query(
    `WITH RECURSIVE w(n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM w WHERE n < 7)
     SELECT YEARWEEK(d, 3) AS yw, WEEK(d, 3) AS weekNo, d AS weekStart
     FROM (SELECT CURDATE() - INTERVAL WEEKDAY(CURDATE()) DAY - INTERVAL (7 - n) WEEK AS d FROM w) x
     ORDER BY d`);
  const sessionsPerWeek = weeks.map(w => ({
    week: `W${w.weekNo}`, weekStart: w.weekStart, sessions: counts[String(w.yw)] || 0,
  }));

  const [recentReviews] = await pool.query(
    `SELECT r.rating, r.comment, r.dateCreated, st.fullName AS studentName
     FROM Review r JOIN Booking b ON b.bookingID = r.bookingID
     JOIN Student st ON st.studentID = r.studentID
     WHERE b.tutorID = ? ORDER BY r.dateCreated DESC LIMIT 5`, [id]);

  res.json({
    tutor, subjects, approved: true,
    stats: {
      totalHours: tutor.totalHours,
      avgRating: tutor.avgRating,
      totalReviews: tutor.totalReviews,
      activeStudents,
      pendingBookings: Number(stats.pendingBookings || 0),
      upcomingSessions: Number(stats.upcomingSessions || 0),
      completedSessions: Number(stats.completedSessions || 0),
      monthlyEarnings: Number(earn.monthlyEarnings),
    },
    today: today.map(flags),
    sessionsPerWeek,
    bookings: bookings.map(flags),
    recentReviews,
  });
};

// PATCH /api/tutors/me   { fullName?, bio?, hourlyRate? }
exports.updateMe = async (req, res) => {
  const sets = [];
  const params = [];
  if (req.body.fullName !== undefined) {
    const v = optionalString(req.body.fullName, 'fullName', 70);
    if (!v) throw new HttpError(400, 'fullName cannot be empty');
    sets.push('fullName = ?'); params.push(v);
  }
  if (req.body.bio !== undefined) { sets.push('bio = ?'); params.push(optionalString(req.body.bio, 'bio', 255)); }
  if (req.body.hourlyRate !== undefined) {
    const rate = Number(req.body.hourlyRate);
    if (!Number.isFinite(rate) || rate <= 0) throw new HttpError(400, 'hourlyRate must be greater than 0');
    sets.push('hourlyRate = ?'); params.push(rate);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');

  await pool.query(`UPDATE Tutor SET ${sets.join(', ')} WHERE tutorID = ?`, [...params, req.user.id]);
  const [rows] = await pool.query(
    'SELECT tutorID, fullName, email, bio, hourlyRate, status FROM Tutor WHERE tutorID = ?', [req.user.id]);
  res.json(rows[0]);
};

// GET /api/tutors/me/subjects
exports.mySubjects = async (req, res) => {
  res.json(await subjectsOf(req.user.id));
};

// POST /api/tutors/me/subjects   { subjectID }
exports.addSubject = async (req, res) => {
  const subjectID = toId(req.body.subjectID, 'subjectID');
  await pool.query('INSERT INTO Tutor_Subject (tutorID, subjectID) VALUES (?, ?)', [req.user.id, subjectID]);
  res.status(201).json(await subjectsOf(req.user.id));
};

// DELETE /api/tutors/me/subjects/:subjectID — DELETE operation for the demo
exports.removeSubject = async (req, res) => {
  const subjectID = toId(req.params.subjectID, 'subjectID');

  // don't let a tutor drop a subject that still has upcoming sessions booked
  const [busy] = await pool.query(
    `SELECT COUNT(*) AS n FROM Booking
     WHERE tutorID = ? AND subjectID = ? AND status IN ('Pending','Confirmed')`, [req.user.id, subjectID]);
  if (busy[0].n > 0) throw new HttpError(409, 'You still have active bookings for this subject');

  const [r] = await pool.query('DELETE FROM Tutor_Subject WHERE tutorID = ? AND subjectID = ?', [req.user.id, subjectID]);
  if (!r.affectedRows) throw new HttpError(404, 'You do not teach this subject');
  res.json(await subjectsOf(req.user.id));
};
