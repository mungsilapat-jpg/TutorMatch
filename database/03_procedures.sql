-- =============================================================
-- 03_procedures.sql : CreateBooking and PayBooking
-- =============================================================
USE tutormatch;

DROP PROCEDURE IF EXISTS CreateBooking;
DROP PROCEDURE IF EXISTS PayBooking;

DELIMITER $$

-- -------------------------------------------------------------
-- CreateBooking
-- Validates the request inside a transaction, locks the tutor row so two
-- students cannot grab the same slot at once, then inserts the booking.
-- totalPrice and status 'Pending' are filled in by trg_booking_before_insert.
-- Returns one row: bookingID
-- -------------------------------------------------------------
CREATE PROCEDURE CreateBooking(
  IN p_studentID   INT,
  IN p_tutorID     INT,
  IN p_subjectID   INT,
  IN p_sessionDate DATE,
  IN p_startTime   TIME,
  IN p_endTime     TIME
)
BEGIN
  DECLARE v_status VARCHAR(20) DEFAULT NULL;
  DECLARE v_id     INT;

  -- any error (including our own SIGNALs) -> undo everything and pass the error up
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  IF p_endTime <= p_startTime THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'End time must be after start time';
  END IF;

  IF TIMESTAMP(p_sessionDate, p_startTime) <= NOW() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Session must be in the future';
  END IF;

  -- lock the tutor row: concurrent CreateBooking calls for this tutor wait here
  SELECT status INTO v_status
  FROM Tutor
  WHERE tutorID = p_tutorID
  FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tutor not found';
  END IF;

  IF v_status <> 'Approved' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tutor is not approved';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM Tutor_Subject
                 WHERE tutorID = p_tutorID AND subjectID = p_subjectID) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tutor does not teach this subject';
  END IF;

  IF EXISTS (SELECT 1 FROM Booking
             WHERE tutorID = p_tutorID
               AND sessionDate = p_sessionDate
               AND status <> 'Cancelled'
               AND startTime < p_endTime
               AND endTime   > p_startTime) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tutor already has a booking at this time';
  END IF;

  IF EXISTS (SELECT 1 FROM Booking
             WHERE studentID = p_studentID
               AND sessionDate = p_sessionDate
               AND status <> 'Cancelled'
               AND startTime < p_endTime
               AND endTime   > p_startTime) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You already have a booking at this time';
  END IF;

  INSERT INTO Booking (studentID, tutorID, subjectID, sessionDate, startTime, endTime)
  VALUES (p_studentID, p_tutorID, p_subjectID, p_sessionDate, p_startTime, p_endTime);

  SET v_id = LAST_INSERT_ID();
  COMMIT;

  SELECT v_id AS bookingID;
END$$

-- -------------------------------------------------------------
-- PayBooking
-- Booking must be Pending and the amount must equal totalPrice.
-- Inserts a Paid payment and moves the booking to Confirmed.
-- Returns one row: paymentID
-- -------------------------------------------------------------
CREATE PROCEDURE PayBooking(
  IN p_bookingID INT,
  IN p_amount    DECIMAL(10,2),
  IN p_method    VARCHAR(10)
)
BEGIN
  DECLARE v_status VARCHAR(20) DEFAULT NULL;
  DECLARE v_price  DECIMAL(10,2);
  DECLARE v_id     INT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT status, totalPrice INTO v_status, v_price
  FROM Booking
  WHERE bookingID = p_bookingID
  FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found';
  END IF;

  IF v_status <> 'Pending' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only pending bookings can be paid';
  END IF;

  IF p_amount <> v_price THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Amount does not match the booking price';
  END IF;

  IF p_method NOT IN ('Cash','Transfer','QR','Card') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid payment method';
  END IF;

  INSERT INTO Payment (bookingID, amount, method, paymentDate, status)
  VALUES (p_bookingID, p_amount, p_method, NOW(), 'Paid');

  SET v_id = LAST_INSERT_ID();

  UPDATE Booking SET status = 'Confirmed' WHERE bookingID = p_bookingID;

  COMMIT;

  SELECT v_id AS paymentID;
END$$

DELIMITER ;
