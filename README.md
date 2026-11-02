# TutorMatch — Backend

CSS326 Database Programming Lab · Section 7 · Group 12
Node.js + Express + MySQL 8 (mysql2/promise)

- `API.md` — every endpoint with request/response examples (send this to the frontend team)
- `public/js/api.js` — fetch helper the frontend can include

## Folder layout

```
database/
  01_schema.sql       8 tables (the 7 from the proposal + Admin)
  02_triggers.sql     trg_booking_before_insert, trg_booking_after_update,
                      trg_review_before_insert, trg_review_after_insert
  03_procedures.sql   CreateBooking, PayBooking
  04_seed.sql         demo data — dates are relative to the day you run it
  05_users.sql        tutormatch_app (limited) and tutormatch_dev (full) accounts
src/
  server.js           starts the server
  app.js              express setup + error handler
  db.js               MySQL connection pool
  middleware/auth.js  JWT login check + role checks
  routes/index.js     every route in one file
  controllers/        auth, subject, tutor, booking, student, admin
  utils/http.js       validation helpers
tests/smoke.js        tests all endpoints (71 checks)
public/               put the frontend here (served at http://localhost:3000)
```

## Setup

Requirements: Node.js 18+ and MySQL 8.

**1. Create the database** — run the five files in order as root, either in MySQL Workbench
(File → Open SQL Script → run each) or in a terminal:

```bash
mysql -u root -p < database/01_schema.sql
mysql -u root -p < database/02_triggers.sql
mysql -u root -p < database/03_procedures.sql
mysql -u root -p < database/04_seed.sql
mysql -u root -p < database/05_users.sql
```

Running them again resets everything back to the demo data.
If you change the passwords in `05_users.sql`, use the new app password in `.env`.

**2. Install and configure**

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Edit `.env` if needed. Keep the quotes around `DB_PASSWORD` — the `#` in it would otherwise be read as a comment.

**3. Run**

```bash
npm run dev     # restarts automatically when you save a file
# or
npm start
```

You should see `TutorMatch API running at http://localhost:3000`.
Check http://localhost:3000/api/health and http://localhost:3000/api/tutors in the browser.

**4. Test everything (optional)**

With the server running, in another terminal:

```bash
npm run smoke
```

The tests change data, so run the SQL files again afterwards.

## Demo accounts

Password for all: `Test@1234`

| Role | Email | Useful for |
|---|---|---|
| Admin | admin@tutormatch.com | approve `tutor13` / `tutor14` (UPDATE demo) |
| Student | student1@tutormatch.com | booking #20 is Pending → pay it; booking #28 is Confirmed → cancel it (refund) |
| Tutor | tutor8@tutormatch.com | booking #18 ended yesterday → mark Completed; delete a subject (DELETE demo) |
| Tutor (Pending) | tutor13@tutormatch.com | shows the "waiting for approval" dashboard |

## How the demo requirements are covered

| Requirement | Where |
|---|---|
| CRUD with `?` placeholders | every query in `src/controllers` uses `?`; sort columns come from a fixed list |
| CREATE | `POST /api/bookings` → `CALL CreateBooking(?, ?, ?, ?, ?, ?)` |
| READ | `GET /api/tutors` (filters, joins, pagination) |
| UPDATE | `PATCH /api/admin/tutors/:id/status` |
| DELETE | `DELETE /api/tutors/me/subjects/:subjectID` |
| Stored procedures | `CreateBooking` (transaction + `FOR UPDATE` lock against double booking), `PayBooking` |
| Triggers | price + Pending on insert, refund on cancel, hours on complete, review checks, rating recalculation |
| Three roles | Student / Tutor / Admin checked by `requireRole` on every route |
| Password security | bcrypt hashes; the plain password is never stored or returned |
| Developer vs app account | `tutormatch_app` can only SELECT/INSERT/UPDATE/DELETE/EXECUTE; `tutormatch_dev` has full access |

## Changes from the proposal

- **Admin table added** — the proposal has an Administrator role but no table to log in from.
- **DELETE operation = Tutor_Subject.** Cancelling a booking is an UPDATE (status → Cancelled), so the
  real DELETE is a tutor removing a subject they teach.
- **bcrypt only** — the Canva slide mentions "salt + pepper"; bcrypt already salts each hash.
- **CreateBooking also blocks a student double-booking themselves** (same time, different tutor).
- Email is checked across Student, Tutor and Admin in the backend, because `UNIQUE` only works inside one table.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Access denied for user 'tutormatch_app'` | run `05_users.sql`; check `DB_PASSWORD` in `.env` is in quotes |
| `Unknown database 'tutormatch'` | run `01_schema.sql` |
| Error creating triggers: *you do not have the SUPER privilege and binary logging is enabled* | run the SQL as root, or run `SET GLOBAL log_bin_trust_function_creators = 1;` first |
| Frontend gets a CORS error | the server already allows all origins — make sure the server is running on port 3000 |
| `Session must be in the future` for a date that is in the future | MySQL uses its own clock/timezone; check `SELECT NOW();` |
Mung test test

Mung test test2