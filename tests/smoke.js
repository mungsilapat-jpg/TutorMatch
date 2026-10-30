// End-to-end check of every endpoint against a running server.
//   1) reset the DB:  run database/01..05 again
//   2) npm start   (in another terminal)
//   3) npm run smoke
// It changes data (creates bookings, approves a tutor...), so reset the DB again before the demo.
const BASE = process.env.API_URL || 'http://localhost:3000/api';
const PW = 'Test@1234';
let pass = 0, fail = 0;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

function check(name, cond, extra) {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`, extra !== undefined ? JSON.stringify(extra) : ''); }
}

const login = async email => (await call('POST', '/auth/login', { body: { email, password: PW } })).data.token;
const dayFromNow = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };

(async () => {
  console.log('auth');
  let r = await call('POST', '/auth/login', { body: { email: 'student1@tutormatch.com', password: 'wrong' } });
  check('wrong password -> 401', r.status === 401, r);
  const sTok = await login('student1@tutormatch.com');
  const tTok = await login('tutor8@tutormatch.com');
  const aTok = await login('admin@tutormatch.com');
  check('login student/tutor/admin', sTok && tTok && aTok);
  r = await call('GET', '/auth/me', { token: tTok });
  check('GET /auth/me', r.status === 200 && r.data.role === 'Tutor', r.data);
  r = await call('POST', '/auth/register', { body: { role: 'Student', fullName: 'X', email: 'tutor1@tutormatch.com', password: 'Abcdef1!' } });
  check('register with email used by a tutor -> 409', r.status === 409, r);
  r = await call('POST', '/auth/register', { body: { role: 'Student', fullName: 'X', email: 'x@x.com', password: 'weak' } });
  check('weak password -> 400', r.status === 400, r);
  r = await call('POST', '/auth/register', { body: { role: 'Tutor', fullName: 'New Tutor', email: `new${Date.now()}@t.com`, password: 'Abcdef1!', hourlyRate: 300, bio: 'hi', subjectIDs: [1, 2] } });
  check('register tutor -> 201 Pending', r.status === 201 && r.data.user.status === 'Pending', r);
  const newTutorTok = r.data.token, newTutorID = r.data.user.id;

  console.log('public');
  r = await call('GET', '/subjects');
  check('GET /subjects', r.status === 200 && r.data.length === 12, r.data && r.data.length);
  r = await call('GET', '/tutors?subjectID=8&maxRate=600&minRating=4');
  check('search tutors with filters', r.status === 200 && r.data.tutors.every(t => t.hourlyRate <= 600 && t.avgRating >= 4), r.data);
  r = await call('GET', '/tutors?sort=priceAsc&limit=3&page=2');
  check('search pagination + sort', r.status === 200 && r.data.tutors.length === 3 && r.data.page === 2, r.data);
  r = await call('GET', `/tutors?q=' OR 1=1 --`);
  check('SQL injection in q returns nothing', r.status === 200 && r.data.total === 0, r.data);
  r = await call('GET', '/tutors?subjectID=3,4');
  check('multiple subjects (Chemistry OR Biology)', r.status === 200 && r.data.total === 2 && r.data.tutors.every(t => t.subjects.some(s => ['Chemistry', 'Biology'].includes(s))), r.data);
  r = await call('GET', '/tutors?minRate=500&maxRate=600');
  check('price range minRate..maxRate', r.status === 200 && r.data.total > 0 && r.data.tutors.every(t => t.hourlyRate >= 500 && t.hourlyRate <= 600), r.data);
  r = await call('GET', '/tutors?q=ielts');
  check('q matches subject name', r.status === 200 && r.data.tutors.some(t => t.fullName === 'Emily Brooks') && r.data.tutors.some(t => t.fullName === 'James Carter'), r.data);
  r = await call('GET', '/tutors?subjectID=1,abc');
  check('bad subject list -> 400', r.status === 400, r.data);
  r = await call('GET', '/tutors/1');
  check('GET /tutors/1 profile+reviews', r.status === 200 && r.data.reviews.length > 0 && r.data.subjects.length > 0, r.data);
  check('profile has activeStudents', typeof r.data.activeStudents === 'number' && r.data.activeStudents >= 1, r.data.activeStudents);
  r = await call('GET', '/tutors/13');
  check('pending tutor profile hidden -> 404', r.status === 404, r);
  r = await call('GET', `/tutors/1/booked-slots?date=${dayFromNow(1)}`);
  check('booked slots', r.status === 200 && r.data.booked.length === 1, r.data);

  console.log('student');
  r = await call('GET', '/students/me/home', { token: sTok });
  check('student home', r.status === 200 && r.data.nextSessions.length > 0 && r.data.topTutors.length > 0, r.data);
  r = await call('GET', '/students/me/home', { token: tTok });
  check('tutor cannot open student home -> 403', r.status === 403, r);
  r = await call('GET', '/students/me/home');
  check('no token -> 401', r.status === 401, r);

  console.log('booking (CreateBooking procedure)');
  const d = dayFromNow(12);
  r = await call('POST', '/bookings', { token: sTok, body: { tutorID: 2, subjectID: 2, sessionDate: d, startTime: '10:00', endTime: '11:30' } });
  check('create booking -> Pending, price by trigger', r.status === 201 && r.data.status === 'Pending' && r.data.totalPrice === 675, r.data);
  const newBooking = r.data.bookingID;
  r = await call('POST', '/bookings', { token: await login('student5@tutormatch.com'), body: { tutorID: 2, subjectID: 2, sessionDate: d, startTime: '11:00', endTime: '12:00' } });
  check('overlapping slot -> 400', r.status === 400 && /already has a booking/.test(r.data.error), r.data);
  r = await call('POST', '/bookings', { token: sTok, body: { tutorID: 2, subjectID: 5, sessionDate: d, startTime: '15:00', endTime: '16:00' } });
  check('subject not taught -> 400', r.status === 400, r.data);
  r = await call('POST', '/bookings', { token: sTok, body: { tutorID: 13, subjectID: 1, sessionDate: d, startTime: '15:00', endTime: '16:00' } });
  check('unapproved tutor -> 400', r.status === 400, r.data);
  r = await call('POST', '/bookings', { token: sTok, body: { tutorID: 2, subjectID: 2, sessionDate: dayFromNow(-1), startTime: '15:00', endTime: '16:00' } });
  check('past date -> 400', r.status === 400, r.data);
  r = await call('POST', '/bookings', { token: sTok, body: { tutorID: 2, subjectID: 2, sessionDate: d, startTime: '16:00', endTime: '15:00' } });
  check('end before start -> 400', r.status === 400, r.data);

  console.log('payment (PayBooking procedure)');
  r = await call('POST', `/bookings/${newBooking}/pay`, { token: sTok, body: { method: 'QR', amount: 1 } });
  check('wrong amount -> 400', r.status === 400, r.data);
  r = await call('POST', `/bookings/${newBooking}/pay`, { token: await login('student2@tutormatch.com'), body: { method: 'QR' } });
  check("pay someone else's booking -> 403", r.status === 403, r.data);
  r = await call('POST', `/bookings/${newBooking}/pay`, { token: sTok, body: { method: 'QR', amount: 675 } });
  check('pay -> Confirmed + Paid', r.status === 200 && r.data.status === 'Confirmed' && r.data.paymentStatus === 'Paid', r.data);
  r = await call('POST', `/bookings/${newBooking}/pay`, { token: sTok, body: { method: 'QR' } });
  check('pay twice -> 400', r.status === 400, r.data);

  console.log('my bookings / cancel');
  r = await call('GET', '/bookings/me', { token: sTok });
  check('GET /bookings/me grouped', r.status === 200 && r.data.upcoming.length > 0 && r.data.completed.length > 0, Object.keys(r.data || {}));
  r = await call('PATCH', `/bookings/${newBooking}/cancel`, { token: sTok });
  check('cancel -> Cancelled, trigger refunds payment', r.status === 200 && r.data.status === 'Cancelled' && r.data.paymentStatus === 'Refunded', r.data);
  r = await call('PATCH', `/bookings/${newBooking}/cancel`, { token: sTok });
  check('cancel twice -> 400', r.status === 400, r.data);

  console.log('review (review triggers)');
  r = await call('POST', '/bookings/20/review', { token: sTok, body: { rating: 5 } });
  check('review a non-completed booking -> 400 (trigger)', r.status === 400 && /completed/i.test(r.data.error), r.data);
  r = await call('POST', '/bookings/1/review', { token: sTok, body: { rating: 5 } });
  check('second review on same booking -> 409', r.status === 409, r.data);
  const before = (await call('GET', '/tutors/8')).data;
  r = await call('POST', '/bookings/18/review', { token: sTok, body: { rating: 1, comment: 'test' } });
  check('review on Confirmed (not completed) booking 18 -> 400', r.status === 400, r.data);

  console.log('tutor');
  r = await call('GET', '/tutors/me/dashboard', { token: tTok });
  check('dashboard approved', r.status === 200 && r.data.approved && r.data.stats && r.data.bookings.length > 0, r.data && r.data.stats);
  check('dashboard sessionsPerWeek = 8 weeks', Array.isArray(r.data.sessionsPerWeek) && r.data.sessionsPerWeek.length === 8
    && r.data.sessionsPerWeek.reduce((a, w) => a + w.sessions, 0) > 0, r.data.sessionsPerWeek);
  check('dashboard today is an array', Array.isArray(r.data.today), r.data.today);
  r = await call('GET', '/tutors/me/dashboard?status=Completed', { token: tTok });
  check('dashboard ?status=Completed', r.status === 200 && r.data.bookings.length > 0 && r.data.bookings.every(b => b.status === 'Completed'), r.data.bookings);
  r = await call('GET', '/tutors/me/dashboard?status=All', { token: tTok });
  check('dashboard ?status=All', r.status === 200 && new Set(r.data.bookings.map(b => b.status)).size >= 2, r.data.bookings);
  r = await call('GET', '/tutors/me/dashboard', { token: newTutorTok });
  check('dashboard pending tutor -> waiting message', r.status === 200 && r.data.approved === false, r.data);
  r = await call('PATCH', '/bookings/26/meeting-link', { token: tTok, body: { meetingLink: 'https://meet.google.com/abc-defg-hij' } });
  check('add meeting link', r.status === 200 && r.data.meetingLink.includes('abc'), r.data);
  r = await call('PATCH', '/bookings/26/meeting-link', { token: tTok, body: { meetingLink: 'javascript:alert(1)' } });
  check('bad meeting link -> 400', r.status === 400, r.data);
  r = await call('PATCH', '/bookings/26/complete', { token: tTok });
  check('complete future session -> 400', r.status === 400, r.data);
  r = await call('PATCH', '/bookings/18/complete', { token: tTok });
  check('complete ended session -> Completed', r.status === 200 && r.data.status === 'Completed', r.data);
  const after = (await call('GET', '/tutors/8')).data;
  check('trigger added 2 hours to totalHours', Math.abs(after.totalHours - before.totalHours - 2) < 0.001, [before.totalHours, after.totalHours]);
  r = await call('POST', '/bookings/18/review', { token: sTok, body: { rating: 3, comment: 'ok' } });
  check('review after completion -> 201', r.status === 201, r.data);
  const after2 = (await call('GET', '/tutors/8')).data;
  check('trigger recalculated avgRating', after2.totalReviews === before.totalReviews + 1 && after2.avgRating === 4, [after2.avgRating, after2.totalReviews]);
  r = await call('PATCH', '/bookings/1/complete', { token: tTok });
  check("tutor can't touch another tutor's booking -> 403", r.status === 403, r.data);
  r = await call('PATCH', '/tutors/me', { token: tTok, body: { hourlyRate: 580, bio: 'Updated bio' } });
  check('update rate/bio', r.status === 200 && r.data.hourlyRate === 580, r.data);
  r = await call('PATCH', '/tutors/me', { token: tTok, body: { hourlyRate: -5 } });
  check('negative rate -> 400', r.status === 400, r.data);
  r = await call('POST', '/tutors/me/subjects', { token: tTok, body: { subjectID: 1 } });
  check('add subject', r.status === 201 && r.data.some(s => s.subjectID === 1), r.data);
  r = await call('POST', '/tutors/me/subjects', { token: tTok, body: { subjectID: 1 } });
  check('add same subject -> 409', r.status === 409, r.data);
  r = await call('DELETE', '/tutors/me/subjects/1', { token: tTok });
  check('DELETE subject', r.status === 200 && !r.data.some(s => s.subjectID === 1), r.data);
  r = await call('DELETE', '/tutors/me/subjects/9', { token: tTok }); // booking 26 (Statistics) is still Confirmed
  check('DELETE subject with active bookings -> 409', r.status === 409, r.data);

  console.log('admin');
  r = await call('GET', '/admin/tutors?status=Pending', { token: aTok });
  check('pending tutors list', r.status === 200 && r.data.length >= 3, r.data && r.data.length);
  r = await call('GET', '/admin/tutors', { token: sTok });
  check('student -> admin route 403', r.status === 403, r);
  r = await call('PATCH', `/admin/tutors/${newTutorID}/status`, { token: aTok, body: { status: 'Approved' } });
  check('approve tutor', r.status === 200 && r.data.status === 'Approved', r.data);
  r = await call('GET', `/tutors/${newTutorID}`);
  check('approved tutor now visible', r.status === 200, r);
  r = await call('GET', '/tutors/me/dashboard', { token: newTutorTok });
  check('approval takes effect without re-login', r.data.approved === true, r.data);
  r = await call('GET', '/admin/bookings?status=Completed', { token: aTok });
  check('admin bookings', r.status === 200 && r.data.length > 0, r.data && r.data.length);
  r = await call('GET', '/admin/payments?status=Refunded', { token: aTok });
  check('admin payments', r.status === 200 && r.data.length >= 2, r.data && r.data.length);
  r = await call('GET', '/admin/stats', { token: aTok });
  check('admin stats', r.status === 200 && r.data.students === 20, r.data);
  check('admin bookingsByStatus (4 statuses, sums to total)', r.data.bookingsByStatus.length === 4
    && r.data.bookingsByStatus.reduce((a, s) => a + s.count, 0) === r.data.bookings, r.data.bookingsByStatus);
  check('admin topSubjects (max 5, sorted)', r.data.topSubjects.length > 0 && r.data.topSubjects.length <= 5
    && r.data.topSubjects.every((s, i, arr) => i === 0 || arr[i - 1].bookings >= s.bookings), r.data.topSubjects);
  r = await call('POST', '/admin/subjects', { token: aTok, body: { subjectName: 'Art' } });
  check('admin add subject', r.status === 201, r.data);
  const artID = r.data.subjectID;
  r = await call('PUT', `/admin/subjects/${artID}`, { token: aTok, body: { subjectName: 'Fine Art' } });
  check('admin rename subject', r.status === 200, r.data);
  r = await call('DELETE', `/admin/subjects/${artID}`, { token: aTok });
  check('admin delete unused subject', r.status === 200, r.data);
  r = await call('DELETE', '/admin/subjects/1', { token: aTok });
  check('delete subject used by bookings -> 409', r.status === 409, r.data);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
