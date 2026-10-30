const pool = require('../db');
const { HttpError, optionalString } = require('../utils/http');
const { BOOKING_SELECT, shape } = require('./bookingController');

// GET /api/students/me/home — next sessions + top-rated approved tutors
exports.home = async (req, res) => {
  const [student] = await pool.query(
    'SELECT studentID, fullName, email, phone FROM Student WHERE studentID = ?', [req.user.id]);
  if (!student.length) throw new HttpError(404, 'Student not found');

  const [next] = await pool.query(
    `${BOOKING_SELECT}
     WHERE b.studentID = ? AND b.status IN ('Pending','Confirmed')
       AND TIMESTAMP(b.sessionDate, b.endTime) > NOW()
     ORDER BY b.sessionDate, b.startTime
     LIMIT 5`, [req.user.id]);

  const [topTutors] = await pool.query(
    `SELECT t.tutorID, t.fullName, t.hourlyRate, t.avgRating, t.totalReviews,
            GROUP_CONCAT(s.subjectName ORDER BY s.subjectName SEPARATOR ', ') AS subjects
     FROM Tutor t
     LEFT JOIN Tutor_Subject ts ON ts.tutorID = t.tutorID
     LEFT JOIN Subject s ON s.subjectID = ts.subjectID
     WHERE t.status = 'Approved'
     GROUP BY t.tutorID
     ORDER BY t.avgRating DESC, t.totalReviews DESC
     LIMIT 6`);

  res.json({
    student: student[0],
    nextSessions: next.map(shape),
    topTutors: topTutors.map(t => ({ ...t, subjects: t.subjects ? t.subjects.split(', ') : [] })),
  });
};

// PATCH /api/students/me   { fullName?, phone? }
exports.updateMe = async (req, res) => {
  const sets = [];
  const params = [];
  if (req.body.fullName !== undefined) {
    const v = optionalString(req.body.fullName, 'fullName', 70);
    if (!v) throw new HttpError(400, 'fullName cannot be empty');
    sets.push('fullName = ?'); params.push(v);
  }
  if (req.body.phone !== undefined) { sets.push('phone = ?'); params.push(optionalString(req.body.phone, 'phone', 15)); }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');

  await pool.query(`UPDATE Student SET ${sets.join(', ')} WHERE studentID = ?`, [...params, req.user.id]);
  const [rows] = await pool.query('SELECT studentID, fullName, email, phone FROM Student WHERE studentID = ?', [req.user.id]);
  res.json(rows[0]);
};
