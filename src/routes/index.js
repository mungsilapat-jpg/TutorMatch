// All API routes in one place, so the whole API can be read top to bottom.
// Every handler is wrapped in asyncHandler (a) so errors reach the error middleware.
const express = require('express');
const { asyncHandler: a } = require('../utils/http');
const { requireAuth, requireRole, requireApprovedTutor } = require('../middleware/auth');

const auth = require('../controllers/authController');
const subjects = require('../controllers/subjectController');
const tutors = require('../controllers/tutorController');
const bookings = require('../controllers/bookingController');
const students = require('../controllers/studentController');
const admin = require('../controllers/adminController');

const router = express.Router();
const student = [requireAuth, requireRole('Student')];
const tutor = [requireAuth, requireRole('Tutor')];
const adminOnly = [requireAuth, requireRole('Admin')];

// ---------- auth ----------
router.post('/auth/register', a(auth.register));
router.post('/auth/login', a(auth.login));
router.post('/auth/logout', requireAuth, a(auth.logout));
router.get('/auth/me', requireAuth, a(auth.me));

// ---------- subjects (public) ----------
router.get('/subjects', a(subjects.list));

// ---------- logged-in tutor (must come BEFORE /tutors/:id) ----------
router.get('/tutors/me/dashboard', tutor, a(tutors.dashboard));
router.patch('/tutors/me', tutor, a(tutors.updateMe));
router.get('/tutors/me/subjects', tutor, a(tutors.mySubjects));
router.post('/tutors/me/subjects', tutor, a(tutors.addSubject));
router.delete('/tutors/me/subjects/:subjectID', tutor, a(tutors.removeSubject));

// ---------- tutors (public) ----------
router.get('/tutors', a(tutors.search));
router.get('/tutors/:id', a(tutors.getById));
router.get('/tutors/:id/booked-slots', a(tutors.bookedSlots));

// ---------- student ----------
router.get('/students/me/home', student, a(students.home));
router.patch('/students/me', student, a(students.updateMe));

// ---------- bookings ----------
router.post('/bookings', student, a(bookings.create));
router.get('/bookings/me', requireAuth, requireRole('Student', 'Tutor'), a(bookings.mine));
router.get('/bookings/:id', requireAuth, a(bookings.getOne));
router.post('/bookings/:id/pay', student, a(bookings.pay));
router.patch('/bookings/:id/cancel', requireAuth, requireRole('Student', 'Tutor'), a(bookings.cancel));
router.post('/bookings/:id/review', student, a(bookings.review));
router.patch('/bookings/:id/meeting-link', requireAuth, requireApprovedTutor, a(bookings.setMeetingLink));
router.patch('/bookings/:id/complete', requireAuth, requireApprovedTutor, a(bookings.complete));

// ---------- admin ----------
router.get('/admin/stats', adminOnly, a(admin.stats));
router.get('/admin/tutors', adminOnly, a(admin.listTutors));
router.patch('/admin/tutors/:id/status', adminOnly, a(admin.setTutorStatus));
router.get('/admin/bookings', adminOnly, a(admin.listBookings));
router.get('/admin/payments', adminOnly, a(admin.listPayments));
router.post('/admin/subjects', adminOnly, a(subjects.create));
router.put('/admin/subjects/:id', adminOnly, a(subjects.update));
router.delete('/admin/subjects/:id', adminOnly, a(subjects.remove));

module.exports = router;
