-- =============================================================
-- 04_seed.sql : demo data (dates are relative to the day you run it)
-- Every demo account uses the password:  Test@1234
--   admin@tutormatch.com | student1..20@tutormatch.com | tutor1..15@tutormatch.com
-- Each account has its own bcrypt hash (own salt), so equal passwords show different hashes.
-- Bookings are inserted directly so the triggers fill in status/totalPrice,
-- then paid with PayBooking and moved to Completed/Cancelled so every trigger runs.
-- =============================================================
USE tutormatch;
-- MySQL Workbench has "Safe Updates" on by default, which blocks the UPDATE ... JOIN
-- statements below (they backdate payments/reviews). Turn it off for this script only.
SET SQL_SAFE_UPDATES = 0;

INSERT INTO Admin (fullName, email, password) VALUES
  ('Platform Admin', 'admin@tutormatch.com', '$2b$10$cBw1LcSTzD8W1nPUuua7g.Fu7oMwlJqzftl4Hn8QLrTIWcv9HCzgu'),
  ('Support Admin',  'admin2@tutormatch.com', '$2b$10$b0IzFf9zfrsO8E4rl67Muu6B3A8HlwGwMK7XXxyvrCyMeMAb3GslK');

INSERT INTO Subject (subjectName) VALUES
  ('Mathematics'),
  ('Physics'),
  ('Chemistry'),
  ('Biology'),
  ('English'),
  ('Thai'),
  ('Computer Programming'),
  ('Database Systems'),
  ('Statistics'),
  ('Economics'),
  ('IELTS Preparation'),
  ('TOEIC Preparation');

INSERT INTO Student (fullName, email, password, phone) VALUES
  ('Natthapong Srisuk', 'student1@tutormatch.com', '$2b$10$Sk1avQrxy3IZwBSpv8phSuq0O45ySGO6tr/bJZf8.W1GcauGT611C', '0812345601'),
  ('Pimchanok Wongsa', 'student2@tutormatch.com', '$2b$10$Hhl83gQoLjjdommxRDKrHeSBVg0VW2GayPml0GLUTO1at9z2j6wUS', '0812345602'),
  ('Kittipat Chaiyaporn', 'student3@tutormatch.com', '$2b$10$5H7xqPJMtZ9aFpkiB/JXD.yo2bri6QUMNQ1RrnKcb3XX4eqkfvVxa', '0812345603'),
  ('Siriporn Thongdee', 'student4@tutormatch.com', '$2b$10$/tpO4vb74k/F1vhkbqnv0uz3Euc1SZTWmBrgJVxubFeNR90fgOe4e', '0812345604'),
  ('Thanakorn Boonmee', 'student5@tutormatch.com', '$2b$10$s3ZdouO70kbb4mio5lIYZOV0QZpaOOjCeG9wMbYehOxbQWUAf.Xx.', '0812345605'),
  ('Chutima Kaewkla', 'student6@tutormatch.com', '$2b$10$aPHwNGnjWyKSwPlHGhbssOUog/gV7n2zbWNV5aUMd71v0.9ayIogu', '0812345606'),
  ('Warut Phongphan', 'student7@tutormatch.com', '$2b$10$z/WwqpOIHeCbRND8SyCTKOYlt/3b7wuhX7qNcFuulmrN6gP1bQcVu', '0812345607'),
  ('Nicha Saelim', 'student8@tutormatch.com', '$2b$10$NtWzgNBLr8bove5u3OjfWep/jSgnju6.5QvAoM4JOrdx/uHkyPdhe', '0812345608'),
  ('Pakorn Rattanakul', 'student9@tutormatch.com', '$2b$10$YPFCAQtAoXdYd69FZjfeWe62SJNP3fl3pZVL.kaBz/4kDGMqIjFkC', '0812345609'),
  ('Arisa Jantarat', 'student10@tutormatch.com', '$2b$10$mR1xqd1VcWKYmLjvkv7AVuLGhxToUfjdY4ELYEAmAk6UCTI5zJSqa', '0812345610'),
  ('Teerapat Somboon', 'student11@tutormatch.com', '$2b$10$hUbyFeGHEsAqFtYW/wnAvur/dw2oxvFSvOBrMpyR.Z18h2Ds5KPCK', '0812345611'),
  ('Kanokwan Meesuk', 'student12@tutormatch.com', '$2b$10$2pX9I7eKuDsZv4z4sW4oOOVWBaZOleHoDc5JZffRCqPXEARlzARla', '0812345612'),
  ('Phuwadol Inthasorn', 'student13@tutormatch.com', '$2b$10$GN2qybM92D9kycXxKbuW9.86g0/GUthGloUKikXBLMGIM1WIezuK2', '0812345613'),
  ('Supitcha Nakprasert', 'student14@tutormatch.com', '$2b$10$jDIVDJ/iDFsFsml9AwLF7OdMWrlNyyJTG2w9BIyMxfr3vJlSADomK', '0812345614'),
  ('Jirayu Thammasak', 'student15@tutormatch.com', '$2b$10$bUnbTre57nw7ZDINyaFbj.DPLVGKRdnXAfUc2O0S8sfUUcRhAwP06', '0812345615'),
  ('Ploypailin Rungrot', 'student16@tutormatch.com', '$2b$10$G4wIXIJ3bPucCgVqFjQcOOwkGyPzPaQNGhlzqEM232ty7ktDx0Q0m', NULL),
  ('Chanon Kitisak', 'student17@tutormatch.com', '$2b$10$f.Y4UzhTtimQPz8/XmgIruAl.fpmc6DBLaeXZ3QhhysZEFVW8gwxu', '0812345617'),
  ('Wanida Sukjai', 'student18@tutormatch.com', '$2b$10$/gmCAwCA6iI4.BzzIPrHZOoXIPAsLxqatXtbI5Kmlte3KeqqHV7..', '0812345618'),
  ('Sorawit Panyadee', 'student19@tutormatch.com', '$2b$10$RYyMFRNYDGEwYp626a7zC.dn73.6Fc13ugWvqcIRNWMPlSyJ5p2zS', '0812345619'),
  ('Benjamas Srithong', 'student20@tutormatch.com', '$2b$10$XWXToGySb8Dl9OL1ZutdqulnQyKzKHpC6Q98tAw7XEek/tmQt/MYm', NULL);

INSERT INTO Tutor (fullName, email, password, bio, hourlyRate, status) VALUES
  ('Dr. Anan Prasertsuk', 'tutor1@tutormatch.com', '$2b$10$WWg0fvdJ2aita/gR6ZxQmuuv6ZcyF2p0.5AFEv5vOjHXuWVJHK7bi', 'PhD in Mathematics, 8 years teaching calculus and linear algebra.', 600.00, 'Approved'),
  ('Kanya Rojanawong', 'tutor2@tutormatch.com', '$2b$10$JEWIpIUp0eKEZ7jCqAMSiuh6pS7/qrUFBv.sf70/26oef9xaSF27K', 'Physics graduate from Chulalongkorn. Patient with beginners.', 450.00, 'Approved'),
  ('Somchai Limthong', 'tutor3@tutormatch.com', '$2b$10$To2IMCOxeCYOYASCG2T26O0KW8.AOrfmGvWFD7QR/GvZmh1ZllVem', 'Chemistry teacher, specialises in organic chemistry for entrance exams.', 500.00, 'Approved'),
  ('Mali Chotiwan', 'tutor4@tutormatch.com', '$2b$10$.JeDKagZUVPLBY13fYHj/Og/fAxwy.kUKcudsH6roEpT3Y.kbhkKy', 'Biology tutor and medical student. Makes hard topics simple.', 400.00, 'Approved'),
  ('James Carter', 'tutor5@tutormatch.com', '$2b$10$GDhxFpPRuLemdAuIrZcHYuDheh.viutm4tamnsDT0iZt3Fh9eSHSm', 'Native English speaker, CELTA certified, 5 years in Bangkok.', 700.00, 'Approved'),
  ('Orathai Siriwat', 'tutor6@tutormatch.com', '$2b$10$M8LJVq.LmtKM9ubHfD5zmO9qc0.PBW6hKv.fEgkwM1gbxpE0Hikru', 'Thai language and literature, prepares students for A-Level Thai.', 350.00, 'Approved'),
  ('Pongsakorn Dee', 'tutor7@tutormatch.com', '$2b$10$WtOiILztcSvKLzcT253CkuhM/uykwZYRB7oHr/YO7hLltcb.4cVea', 'Software engineer teaching Python, Java and problem solving.', 650.00, 'Approved'),
  ('Ratchanee Mongkol', 'tutor8@tutormatch.com', '$2b$10$laWjyuF4bvpZEsb5aZGpAeJ/qXgRfVEWkJrXdwEG/qJt0Fe5x.LSi', 'Database and SQL tutor, works as a data engineer.', 550.00, 'Approved'),
  ('Wichai Thanasarn', 'tutor9@tutormatch.com', '$2b$10$jbWZ3WCKGpiuZbcwySFIb.7AheqhYa6bQLaMsjjtcUqsL3CBhK/h2', 'Statistics lecturer. Data analysis, probability and R.', 500.00, 'Approved'),
  ('Nattaya Suwan', 'tutor10@tutormatch.com', '$2b$10$/fsT1DEqt4YXq9UjG36Wa.Hvs8HytEdGtOJC9htIi8EWQZzL/C17a', 'Economics graduate, micro and macro for university students.', 450.00, 'Approved'),
  ('Emily Brooks', 'tutor11@tutormatch.com', '$2b$10$ufq7vU3LeSwZ3RT7CpNLteXsFFQQ4Gw7J.c92li2N8GnPFkAflLAC', 'IELTS 8.5 holder, focused on writing and speaking scores.', 750.00, 'Approved'),
  ('Tanawat Khemkaew', 'tutor12@tutormatch.com', '$2b$10$9D7NQJOOQU.jhusbabEHSuwFLoqjTREcbKqtkRdRn2UO4Fub8Ri8O', 'TOEIC 990, business English and listening practice.', 400.00, 'Approved'),
  ('Preecha Navarat', 'tutor13@tutormatch.com', '$2b$10$AUVK20kmMUHvp3LRa1Iz3OWOmBDijZHiOwK.RwoKAYexoTRzJaVMG', 'New tutor waiting for approval: Mathematics and Physics.', 380.00, 'Pending'),
  ('Sasithorn Ploy', 'tutor14@tutormatch.com', '$2b$10$m3ObLJs1JSaCOvruXAl9ZO6X4D3KYin2Gxg6NIPEKlEgoVHBacg12', 'New tutor waiting for approval: Chemistry.', 420.00, 'Pending'),
  ('Fake Account', 'tutor15@tutormatch.com', '$2b$10$WxG9xaoMHd12kRpNbnPNtepUdRHQXluLMnPUDZHi5qHflBWW9GkmS', 'Incomplete profile.', 100.00, 'Rejected');

INSERT INTO Tutor_Subject (tutorID, subjectID) VALUES
  (1, 1), (1, 9), (2, 2), (2, 1), (3, 3), (3, 4), (4, 4), (4, 3), (5, 5), (5, 11), (5, 12), (6, 6), (7, 7), (7, 8), (8, 8), (8, 7), (8, 9), (9, 9), (9, 1), (9, 10), (10, 10), (10, 9), (11, 11), (11, 5), (12, 12), (12, 5), (13, 1), (13, 2), (14, 3), (15, 5);

-- ---------- bookings ----------
INSERT INTO Booking (bookingID, studentID, tutorID, subjectID, sessionDate, startTime, endTime, meetingLink) VALUES
  (1, 1, 1, 1, DATE_ADD(CURDATE(), INTERVAL -28 DAY), '10:00:00', '12:00:00', 'https://meet.google.com/tm-1001'),
  (2, 2, 2, 2, DATE_ADD(CURDATE(), INTERVAL -27 DAY), '13:00:00', '14:30:00', 'https://meet.google.com/tm-1002'),
  (3, 3, 5, 11, DATE_ADD(CURDATE(), INTERVAL -26 DAY), '18:00:00', '19:00:00', 'https://meet.google.com/tm-1003'),
  (4, 4, 7, 7, DATE_ADD(CURDATE(), INTERVAL -25 DAY), '09:00:00', '11:00:00', 'https://meet.google.com/tm-1004'),
  (5, 5, 8, 8, DATE_ADD(CURDATE(), INTERVAL -24 DAY), '14:00:00', '16:00:00', 'https://meet.google.com/tm-1005'),
  (6, 6, 3, 3, DATE_ADD(CURDATE(), INTERVAL -23 DAY), '10:00:00', '11:30:00', 'https://meet.google.com/tm-1006'),
  (7, 7, 11, 11, DATE_ADD(CURDATE(), INTERVAL -21 DAY), '17:00:00', '19:00:00', 'https://meet.google.com/tm-1007'),
  (8, 8, 4, 4, DATE_ADD(CURDATE(), INTERVAL -20 DAY), '15:00:00', '16:00:00', 'https://meet.google.com/tm-1008'),
  (9, 9, 9, 9, DATE_ADD(CURDATE(), INTERVAL -18 DAY), '10:00:00', '12:00:00', 'https://meet.google.com/tm-1009'),
  (10, 10, 1, 9, DATE_ADD(CURDATE(), INTERVAL -16 DAY), '13:00:00', '14:00:00', 'https://meet.google.com/tm-1010'),
  (11, 1, 8, 7, DATE_ADD(CURDATE(), INTERVAL -14 DAY), '19:00:00', '20:30:00', 'https://meet.google.com/tm-1011'),
  (12, 11, 6, 6, DATE_ADD(CURDATE(), INTERVAL -12 DAY), '11:00:00', '12:00:00', 'https://meet.google.com/tm-1012'),
  (13, 12, 10, 10, DATE_ADD(CURDATE(), INTERVAL -10 DAY), '16:00:00', '17:30:00', 'https://meet.google.com/tm-1013'),
  (14, 2, 12, 12, DATE_ADD(CURDATE(), INTERVAL -8 DAY), '18:00:00', '19:00:00', 'https://meet.google.com/tm-1014'),
  (15, 13, 7, 8, DATE_ADD(CURDATE(), INTERVAL -6 DAY), '09:00:00', '10:30:00', 'https://meet.google.com/tm-1015'),
  (16, 3, 5, 5, DATE_ADD(CURDATE(), INTERVAL -5 DAY), '10:00:00', '11:00:00', NULL),
  (17, 14, 2, 1, DATE_ADD(CURDATE(), INTERVAL -3 DAY), '14:00:00', '15:00:00', 'https://meet.google.com/tm-1017'),
  (18, 1, 8, 8, DATE_ADD(CURDATE(), INTERVAL -1 DAY), '10:00:00', '12:00:00', 'https://meet.google.com/tm-1018'),
  (19, 15, 1, 1, DATE_ADD(CURDATE(), INTERVAL 1 DAY), '10:00:00', '12:00:00', 'https://meet.google.com/tm-1019'),
  (20, 1, 7, 7, DATE_ADD(CURDATE(), INTERVAL 2 DAY), '13:00:00', '15:00:00', NULL),
  (21, 16, 11, 11, DATE_ADD(CURDATE(), INTERVAL 2 DAY), '17:00:00', '18:30:00', 'https://meet.google.com/tm-1021'),
  (22, 17, 3, 4, DATE_ADD(CURDATE(), INTERVAL 3 DAY), '09:00:00', '10:00:00', NULL),
  (23, 18, 5, 12, DATE_ADD(CURDATE(), INTERVAL 4 DAY), '18:00:00', '19:30:00', 'https://meet.google.com/tm-1023'),
  (24, 2, 9, 10, DATE_ADD(CURDATE(), INTERVAL 5 DAY), '10:00:00', '11:00:00', NULL),
  (25, 19, 4, 3, DATE_ADD(CURDATE(), INTERVAL 6 DAY), '14:00:00', '16:00:00', NULL),
  (26, 20, 8, 9, DATE_ADD(CURDATE(), INTERVAL 7 DAY), '19:00:00', '21:00:00', 'https://meet.google.com/tm-1026'),
  (27, 4, 2, 2, DATE_ADD(CURDATE(), INTERVAL 9 DAY), '13:00:00', '14:00:00', NULL),
  (28, 1, 1, 9, DATE_ADD(CURDATE(), INTERVAL 10 DAY), '15:00:00', '16:00:00', 'https://meet.google.com/tm-1028'),
  (29, 3, 8, 8, DATE_ADD(CURDATE(), INTERVAL 0 DAY), '19:00:00', '20:00:00', 'https://meet.google.com/tm-1029'),
  (30, 6, 8, 7, DATE_ADD(CURDATE(), INTERVAL 0 DAY), '20:30:00', '22:00:00', NULL);

-- ---------- payments (through the PayBooking procedure) ----------
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 1; CALL PayBooking(1, @p, 'QR');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 2; CALL PayBooking(2, @p, 'Transfer');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 3; CALL PayBooking(3, @p, 'Card');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 4; CALL PayBooking(4, @p, 'Cash');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 5; CALL PayBooking(5, @p, 'QR');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 6; CALL PayBooking(6, @p, 'Transfer');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 7; CALL PayBooking(7, @p, 'Card');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 8; CALL PayBooking(8, @p, 'Cash');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 9; CALL PayBooking(9, @p, 'QR');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 10; CALL PayBooking(10, @p, 'Transfer');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 11; CALL PayBooking(11, @p, 'Card');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 12; CALL PayBooking(12, @p, 'Cash');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 13; CALL PayBooking(13, @p, 'QR');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 14; CALL PayBooking(14, @p, 'Transfer');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 15; CALL PayBooking(15, @p, 'Card');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 17; CALL PayBooking(17, @p, 'QR');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 18; CALL PayBooking(18, @p, 'Transfer');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 19; CALL PayBooking(19, @p, 'Card');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 21; CALL PayBooking(21, @p, 'QR');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 23; CALL PayBooking(23, @p, 'Card');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 24; CALL PayBooking(24, @p, 'Cash');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 26; CALL PayBooking(26, @p, 'Transfer');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 28; CALL PayBooking(28, @p, 'Cash');
SELECT totalPrice INTO @p FROM Booking WHERE bookingID = 29; CALL PayBooking(29, @p, 'QR');

-- backdate payments of past sessions to the day before the session
UPDATE Payment p JOIN Booking b ON b.bookingID = p.bookingID
SET p.paymentDate = TIMESTAMP(DATE_SUB(b.sessionDate, INTERVAL 1 DAY), '20:00:00')
WHERE b.sessionDate < CURDATE();

-- ---------- status changes (fire trg_booking_after_update) ----------
UPDATE Booking SET status = 'Completed' WHERE bookingID IN (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17);
UPDATE Booking SET status = 'Cancelled' WHERE bookingID IN (24, 16);

-- ---------- reviews (fire both review triggers) ----------
INSERT INTO Review (studentID, bookingID, rating, comment) VALUES
  (1, 1, 5, 'Explained integration clearly, highly recommended.'),
  (2, 2, 4, 'Good pace, would like more practice problems.'),
  (3, 3, 5, 'Very helpful for my IELTS writing.'),
  (4, 4, 5, 'Finally understand recursion!'),
  (5, 5, 5, 'Real-world SQL examples, excellent.'),
  (6, 6, 4, 'Clear organic chemistry tricks.'),
  (7, 7, 5, 'Speaking practice boosted my confidence.'),
  (8, 8, 3, 'Okay, but session felt rushed.'),
  (9, 9, 4, 'Good statistics explanations.'),
  (10, 10, 5, NULL),
  (1, 11, 4, 'Helped me with normalization.'),
  (12, 13, 5, 'Made economics easy to follow.'),
  (13, 15, 4, 'Nice Java walkthrough.');

UPDATE Review r JOIN Booking b ON b.bookingID = r.bookingID
SET r.dateCreated = TIMESTAMP(b.sessionDate, b.endTime) + INTERVAL 2 HOUR;

SET SQL_SAFE_UPDATES = 1;   -- back to the Workbench default
