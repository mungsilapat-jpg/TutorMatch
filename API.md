# TutorMatch API

Base URL: `http://localhost:3000/api`

- Every request and response body is JSON.
- Logged-in requests send the token from login: `Authorization: Bearer <token>`
  (`public/js/api.js` does this automatically).
- Errors always look like `{ "error": "message to show the user" }`.
- JSON field names are the same as the database column names.

| Status | Meaning |
|---|---|
| 200 / 201 | OK / created |
| 400 | Invalid input, or a rule from a trigger/procedure was broken (message explains which) |
| 401 | Not logged in, or token expired |
| 403 | Logged in but wrong role / not your booking |
| 404 | Not found |
| 409 | Duplicate (email already used, already reviewed, subject already added) or still in use |

**Demo accounts** (password for all: `Test@1234`)

| Role | Email |
|---|---|
| Admin | `admin@tutormatch.com` |
| Student | `student1@tutormatch.com` … `student20@tutormatch.com` |
| Tutor (Approved) | `tutor1@tutormatch.com` … `tutor12@tutormatch.com` |
| Tutor (Pending) | `tutor13@tutormatch.com`, `tutor14@tutormatch.com` |
| Tutor (Rejected) | `tutor15@tutormatch.com` |

---

## Quick list

| Page | Method | URL | Who |
|---|---|---|---|
| Login / Register | POST | `/auth/register` | anyone |
| | POST | `/auth/login` | anyone |
| | POST | `/auth/logout` | logged in |
| | GET | `/auth/me` | logged in |
| Student Home | GET | `/students/me/home` | Student |
| | PATCH | `/students/me` | Student |
| Find Tutors | GET | `/tutors?subjectID=1,3&minRate=&maxRate=&minRating=&q=&sort=&page=&limit=` | anyone |
| | GET | `/subjects` | anyone |
| Tutor Page | GET | `/tutors/:id` | anyone |
| | GET | `/tutors/:id/booked-slots?date=YYYY-MM-DD` | anyone |
| Book & Pay | POST | `/bookings` | Student |
| | POST | `/bookings/:id/pay` | Student (owner) |
| My Bookings | GET | `/bookings/me?status=` | Student / Tutor |
| | GET | `/bookings/:id` | owner / Admin |
| | PATCH | `/bookings/:id/cancel` | Student / Tutor (owner) |
| | POST | `/bookings/:id/review` | Student (owner) |
| Tutor Dashboard | GET | `/tutors/me/dashboard` | Tutor |
| | PATCH | `/tutors/me` | Tutor |
| | GET | `/tutors/me/subjects` | Tutor |
| | POST | `/tutors/me/subjects` | Tutor |
| | DELETE | `/tutors/me/subjects/:subjectID` | Tutor |
| | PATCH | `/bookings/:id/meeting-link` | Approved Tutor (owner) |
| | PATCH | `/bookings/:id/complete` | Approved Tutor (owner) |
| Admin | GET | `/admin/stats` | Admin |
| | GET | `/admin/tutors?status=Pending` | Admin |
| | PATCH | `/admin/tutors/:id/status` | Admin |
| | GET | `/admin/bookings?status=` | Admin |
| | GET | `/admin/payments?status=` | Admin |
| | POST / PUT / DELETE | `/admin/subjects`, `/admin/subjects/:id` | Admin |

**CRUD shown at the demo**

| Operation | Page | Endpoint | Table |
|---|---|---|---|
| CREATE | Book Session | `POST /bookings` → `CALL CreateBooking` | Booking |
| READ | Find Tutors | `GET /tutors` | Tutor, Tutor_Subject, Subject |
| UPDATE | Admin tutor approval | `PATCH /admin/tutors/:id/status` | Tutor |
| DELETE | Tutor Dashboard → My subjects | `DELETE /tutors/me/subjects/:subjectID` | Tutor_Subject |

---

## Auth

### POST /auth/register
Student:
```json
{ "role": "Student", "fullName": "Somsak Dee", "email": "somsak@mail.com",
  "password": "Abcd123!", "phone": "0812345678" }
```
Tutor (starts as `Pending`; `subjectIDs` optional):
```json
{ "role": "Tutor", "fullName": "Ann Lee", "email": "ann@mail.com", "password": "Abcd123!",
  "hourlyRate": 450, "bio": "Physics graduate", "subjectIDs": [1, 2] }
```
Password rule: 8+ characters with uppercase, lowercase, digit and special character.
Email must not be used by any student, tutor or admin.

Response `201`:
```json
{ "token": "eyJhbGci...", "user": { "id": 21, "role": "Student", "fullName": "Somsak Dee", "email": "somsak@mail.com" } }
```

### POST /auth/login
```json
{ "email": "student3@tutormatch.com", "password": "Test@1234" }
```
Response `200` — redirect by `user.role` (`Student` / `Tutor` / `Admin`). Tutors also get `user.status`.
```json
{ "token": "eyJhbGci...", "user": { "id": 3, "role": "Student", "fullName": "Kittipat Chaiyaporn", "email": "student3@tutormatch.com" } }
```

### POST /auth/logout
Returns `{ "message": "Logged out" }`. The frontend deletes its saved token.

### GET /auth/me
Returns the logged-in account, e.g. `{ "id": 8, "role": "Tutor", "fullName": "...", "email": "...", "bio": "...", "hourlyRate": 550, "status": "Approved" }`.

---

## Subjects & tutor search (public)

### GET /subjects
```json
[ { "subjectID": 8, "subjectName": "Database Systems", "tutorCount": 2 }, ... ]
```

### GET /tutors
Query (all optional):

| Param | Example | Meaning |
|---|---|---|
| `subjectID` | `1` or `1,3,4` | tutors who teach **any** of these subjects (for the subject checkboxes) |
| `minRate`, `maxRate` | `300`, `700` | price range slider |
| `minRating` | `4.5` | Any / 4.5+ / 4.8+ buttons |
| `q` | `ielts` | search box — matches tutor name **or** a subject name |
| `sort` | `rating` (default), `priceAsc`, `priceDesc`, `hours` | sort dropdown |
| `page`, `limit` | `2`, `6` | pagination (default page 1, limit 12, max 50) |

Example: `GET /tutors?subjectID=1,2&minRate=300&maxRate=700&minRating=4.5&sort=rating&page=1&limit=6`

Only Approved tutors are returned.
```json
{
  "page": 1, "limit": 12, "total": 12, "totalPages": 1,
  "tutors": [
    { "tutorID": 1, "fullName": "Dr. Anan Prasertsuk",
      "bio": "PhD in Mathematics, 8 years teaching calculus and linear algebra.",
      "hourlyRate": 600, "avgRating": 5, "totalReviews": 2, "totalHours": 3,
      "subjects": ["Mathematics", "Statistics"] }
  ]
}
```

### GET /tutors/:id
```json
{
  "tutorID": 1, "fullName": "Dr. Anan Prasertsuk", "bio": "...", "hourlyRate": 600,
  "avgRating": 5, "totalReviews": 2, "totalHours": 3, "activeStudents": 3,
  "subjects": [ { "subjectID": 1, "subjectName": "Mathematics" }, { "subjectID": 9, "subjectName": "Statistics" } ],
  "reviews": [ { "reviewID": 1, "rating": 5, "comment": "Explained integration clearly...",
                 "dateCreated": "2026-10-02 14:00:00", "studentName": "Natthapong Srisuk", "subjectName": "Mathematics" } ]
}
```
`404` if the tutor doesn't exist or isn't Approved.

### GET /tutors/:id/booked-slots?date=2026-11-10
Times already taken that day — grey them out in the time picker.
```json
{ "tutorID": 1, "date": "2026-11-10", "booked": [ { "startTime": "15:00:00", "endTime": "16:00:00" } ] }
```

---

## Student

### GET /students/me/home
```json
{
  "student": { "studentID": 1, "fullName": "...", "email": "...", "phone": "..." },
  "nextSessions": [ /* booking objects (see below), max 5 */ ],
  "topTutors": [ { "tutorID": 1, "fullName": "...", "hourlyRate": 600, "avgRating": 5,
                   "totalReviews": 2, "subjects": ["Mathematics", "Statistics"] } ]
}
```

### PATCH /students/me
`{ "fullName"?: "...", "phone"?: "..." }` → updated student.

---

## Bookings

### Booking object
Every booking endpoint returns this shape. `canPay`, `canCancel`, `canReview` tell the UI which buttons to show.
```json
{
  "bookingID": 3, "sessionDate": "2026-10-04", "startTime": "18:00:00", "endTime": "19:00:00",
  "status": "Completed", "totalPrice": 700, "meetingLink": "https://meet.google.com/tm-1003",
  "studentID": 3, "studentName": "Kittipat Chaiyaporn",
  "tutorID": 5, "tutorName": "James Carter",
  "subjectID": 11, "subjectName": "IELTS Preparation",
  "paymentID": 3, "paymentMethod": "Card", "paymentStatus": "Paid", "paymentDate": "2026-10-03 20:00:00",
  "reviewID": 3, "reviewRating": 5,
  "isUpcoming": false, "canPay": false, "canCancel": false, "canReview": false
}
```
Payment/review fields are `null` when there is no payment/review yet.
`status`: `Pending` (not paid) → `Confirmed` (paid) → `Completed`, or `Cancelled`.

### POST /bookings — Student
```json
{ "tutorID": 2, "subjectID": 2, "sessionDate": "2026-11-12", "startTime": "10:00", "endTime": "11:30" }
```
Runs the `CreateBooking` procedure. `201` → booking object with `status: "Pending"` and `totalPrice` calculated by the trigger (rate × hours).
`400` messages: `Session must be in the future`, `End time must be after start time`, `Tutor is not approved`,
`Tutor does not teach this subject`, `Tutor already has a booking at this time`, `You already have a booking at this time`.

### POST /bookings/:id/pay — Student (owner)
```json
{ "method": "QR", "amount": 675 }
```
`method`: `QR` | `Transfer` | `Card` | `Cash`. `amount` is optional (defaults to the booking's `totalPrice`).
Runs `PayBooking`. `200` → booking object with `status: "Confirmed"`, `paymentStatus: "Paid"`.
`400`: `Only pending bookings can be paid`, `Amount does not match the booking price`.

### GET /bookings/me?status= — Student or Tutor
Already grouped for the tabs:
```json
{ "upcoming": [ ... ], "completed": [ ... ], "cancelled": [ ... ], "all": [ ... ] }
```

### GET /bookings/:id
One booking object (owner or admin only).

### PATCH /bookings/:id/cancel — Student or Tutor (owner)
No body. Only `Pending`/`Confirmed` bookings that haven't started.
`200` → booking with `status: "Cancelled"`; if it was paid, `paymentStatus` becomes `"Refunded"` (trigger).

### POST /bookings/:id/review — Student (owner)
```json
{ "rating": 5, "comment": "Great session" }
```
`rating` 1–5, `comment` optional. `201` → `{ "reviewID": 14, "bookingID": 18, "rating": 5, "comment": "Great session" }`.
The tutor's `avgRating`/`totalReviews` update automatically (trigger).
`400 Only completed sessions can be reviewed` · `409 You have already reviewed this booking`.

---

## Tutor (logged in as Tutor)

### GET /tutors/me/dashboard?status=
`status` picks which bookings go in `bookings` (the All / Pending / Confirmed / Completed tabs):
`All` | `Pending` | `Confirmed` | `Completed` | `Cancelled`. Default: Pending + Confirmed.

Approved tutor:
```json
{
  "tutor": { "tutorID": 8, "fullName": "...", "email": "...", "bio": "...", "hourlyRate": 550,
             "status": "Approved", "avgRating": 4.5, "totalReviews": 2, "totalHours": 3.5 },
  "subjects": [ { "subjectID": 7, "subjectName": "Computer Programming" }, ... ],
  "approved": true,
  "stats": { "totalHours": 3.5, "avgRating": 4.5, "totalReviews": 2, "activeStudents": 3,
             "pendingBookings": 0, "upcomingSessions": 1, "completedSessions": 2, "monthlyEarnings": 3025 },
  "today": [ /* same shape as bookings — sessions on today's date, earliest first */ ],
  "sessionsPerWeek": [
    { "week": "W37", "weekStart": "2026-09-07", "sessions": 0 },
    ...
    { "week": "W44", "weekStart": "2026-10-26", "sessions": 1 }
  ],
  "bookings": [ { "bookingID": 26, "sessionDate": "2026-11-06", "startTime": "19:00:00", "endTime": "21:00:00",
                  "status": "Confirmed", "totalPrice": 1100, "meetingLink": "https://meet.google.com/tm-1026",
                  "studentID": 20, "studentName": "Benjamas Srithong", "studentPhone": null,
                  "subjectName": "Statistics", "hours": 2, "paymentStatus": "Paid",
                  "canComplete": false, "canCancel": true, "canEditLink": true } ],
  "recentReviews": [ { "rating": 4, "comment": "...", "dateCreated": "...", "studentName": "..." } ]
}
```
- `sessionsPerWeek` always has 8 items (oldest → this week), weeks with no sessions are `0` — draw the bar chart straight from it.
- `canComplete` → show **Mark completed**; `canEditLink` → show **Add link / Edit link**; `canCancel` → show **Cancel**.
- "You have N sessions today" = `today.length`.
Pending/Rejected tutor (show a waiting screen):
```json
{ "tutor": { ... }, "subjects": [ ... ], "approved": false, "message": "Your account is waiting for admin approval." }
```

### PATCH /tutors/me
`{ "fullName"?: "...", "bio"?: "...", "hourlyRate"?: 500 }` → updated tutor.

### GET /tutors/me/subjects · POST /tutors/me/subjects · DELETE /tutors/me/subjects/:subjectID
POST body `{ "subjectID": 3 }`. All three return the tutor's current subject list:
```json
[ { "subjectID": 7, "subjectName": "Computer Programming" }, { "subjectID": 8, "subjectName": "Database Systems" } ]
```
`409` on POST if already added; `409` on DELETE if the tutor still has Pending/Confirmed bookings for that subject.

### PATCH /bookings/:id/meeting-link — Approved Tutor (owner)
```json
{ "meetingLink": "https://meet.google.com/abc-defg-hij" }
```
Booking must be Pending/Confirmed and not ended. → booking object.

### PATCH /bookings/:id/complete — Approved Tutor (owner)
No body. Booking must be `Confirmed` (paid) and already ended. → booking with `status: "Completed"`;
the session length is added to the tutor's `totalHours` (trigger).

---

## Admin

### GET /admin/stats
```json
{
  "students": 20, "approvedTutors": 12, "pendingTutors": 2, "bookings": 28,
  "totalPaid": 19075, "totalRefunded": 500,
  "bookingsByStatus": [
    { "status": "Completed", "count": 16 }, { "status": "Confirmed", "count": 6 },
    { "status": "Pending", "count": 4 },    { "status": "Cancelled", "count": 2 }
  ],
  "topSubjects": [
    { "subjectID": 9, "subjectName": "Statistics", "bookings": 4 },
    { "subjectID": 7, "subjectName": "Computer Programming", "bookings": 3 }
  ]
}
```
- Revenue card = `totalPaid`.
- `bookingsByStatus` always has all 4 statuses in this order; bar width = `count / bookings`.
- `topSubjects` = top 5, cancelled bookings not counted.
- Comparison text like "+86 this month" / "+11% vs August" is **not** provided — leave it out of the UI.

### GET /admin/tutors?status=Pending
`status` optional (`Pending` | `Approved` | `Rejected`).
```json
[ { "tutorID": 13, "fullName": "Preecha Navarat", "email": "tutor13@tutormatch.com", "bio": "...",
    "hourlyRate": 380, "status": "Pending", "avgRating": 0, "totalReviews": 0, "totalHours": 0,
    "subjects": ["Mathematics", "Physics"] } ]
```

### PATCH /admin/tutors/:id/status
```json
{ "status": "Approved" }
```
`Approved` | `Rejected` | `Pending` → `{ "tutorID": 13, "fullName": "...", "email": "...", "status": "Approved" }`.
An approved tutor immediately appears in search and can be booked.

### GET /admin/bookings?status=
Array of booking objects.

### GET /admin/payments?status=
```json
[ { "paymentID": 22, "bookingID": 24, "amount": 500, "method": "Card", "paymentDate": "...",
    "status": "Refunded", "studentName": "...", "tutorName": "...", "sessionDate": "..." } ]
```

### Subjects
- `POST /admin/subjects` `{ "subjectName": "Art" }` → `201 { "subjectID": 13, "subjectName": "Art" }`
- `PUT /admin/subjects/:id` `{ "subjectName": "Fine Art" }`
- `DELETE /admin/subjects/:id` — `409` if any booking uses the subject
