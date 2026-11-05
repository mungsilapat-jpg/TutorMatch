-- =============================================================
-- demo_queries.sql — queries to run in MySQL Workbench during the demo
-- NOT part of the setup (01..05). Run one block at a time:
-- put the cursor in a block and press Ctrl+Enter.
-- =============================================================
USE tutormatch;

-- -------------------------------------------------------------
-- [Criterion 5] Passwords are bcrypt hashes, never plain text.
-- Every row has a different hash even though all demo passwords are Test@1234 (salt).
-- -------------------------------------------------------------
SELECT studentID, email, password FROM Student LIMIT 5;
SELECT tutorID,   email, password FROM Tutor   LIMIT 5;

-- After registering two new accounts with the SAME password on the website:
SELECT studentID, email, password FROM Student ORDER BY studentID DESC LIMIT 2;


-- -------------------------------------------------------------
-- [Criterion 4] Developer role = separate MySQL accounts
--   tutormatch_app : what the website uses (from .env) — data only
--   tutormatch_dev : developers — full access
-- -------------------------------------------------------------
SHOW GRANTS FOR 'tutormatch_app'@'localhost';
SHOW GRANTS FOR 'tutormatch_dev'@'localhost';

-- To show it live: open a NEW Workbench connection as tutormatch_app
-- (password from .env) and run the line below — it fails with
-- "DROP command denied to user 'tutormatch_app'".
--   DROP TABLE tutormatch.Review;
-- Do NOT run it as root or tutormatch_dev.


-- -------------------------------------------------------------
-- [Criterion 6] Triggers and stored procedures that exist
-- -------------------------------------------------------------
SHOW TRIGGERS FROM tutormatch;
SHOW PROCEDURE STATUS WHERE Db = 'tutormatch';


-- -------------------------------------------------------------
-- [Criterion 6] Trigger + procedure, live
-- Run step by step after booking and paying on the website,
-- or use these calls directly.
-- -------------------------------------------------------------

-- 1) CreateBooking procedure -> BEFORE INSERT trigger sets status + totalPrice
--    (student 2 books tutor 2, subject 2 = Physics, 1.5 h at 450/h -> 675.00)
CALL CreateBooking(2, 2, 2, CURDATE() + INTERVAL 20 DAY, '10:00', '11:30');
SELECT bookingID, status, totalPrice FROM Booking ORDER BY bookingID DESC LIMIT 1;

-- 2) The procedure blocks a double booking (same tutor, overlapping time) -> error
CALL CreateBooking(5, 2, 2, CURDATE() + INTERVAL 20 DAY, '11:00', '12:00');

-- 3) PayBooking procedure -> Payment row Paid, booking Confirmed
SET @b = (SELECT MAX(bookingID) FROM Booking);
CALL PayBooking(@b, 675.00, 'QR');
SELECT b.bookingID, b.status, p.amount, p.method, p.status AS paymentStatus
FROM Booking b JOIN Payment p ON p.bookingID = b.bookingID WHERE b.bookingID = @b;

-- 4) Cancel -> AFTER UPDATE trigger marks the payment Refunded
UPDATE Booking SET status = 'Cancelled' WHERE bookingID = @b;
SELECT bookingID, status FROM Payment WHERE bookingID = @b;

-- 5) Review triggers: rating aggregate before and after
SELECT tutorID, avgRating, totalReviews FROM Tutor WHERE tutorID = 8;
--    booking 18 (student 1, tutor 8) ended yesterday; complete it, then review it
UPDATE Booking SET status = 'Completed' WHERE bookingID = 18;          -- also adds hours to totalHours
INSERT INTO Review (studentID, bookingID, rating, comment) VALUES (1, 18, 3, 'Demo review');
SELECT tutorID, avgRating, totalReviews, totalHours FROM Tutor WHERE tutorID = 8;

-- 6) BEFORE INSERT trigger on Review rejects a review of a booking that is not Completed
INSERT INTO Review (studentID, bookingID, rating) VALUES (1, 20, 5);

-- Reset everything afterwards: run 01..05 again.
