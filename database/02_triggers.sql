-- =============================================================
-- 02_triggers.sql : the 4 triggers from the proposal
-- =============================================================
USE tutormatch;

DROP TRIGGER IF EXISTS trg_booking_before_insert;
DROP TRIGGER IF EXISTS trg_booking_after_update;
DROP TRIGGER IF EXISTS trg_review_before_insert;
DROP TRIGGER IF EXISTS trg_review_after_insert;

DELIMITER $$

-- -------------------------------------------------------------
-- BEFORE INSERT on Booking
-- Sets status = 'Pending' and totalPrice = hourlyRate x duration (hours).
-- Must be BEFORE: MySQL only lets a trigger change NEW.* before the row is written.
-- -------------------------------------------------------------
CREATE TRIGGER trg_booking_before_insert
BEFORE INSERT ON Booking
FOR EACH ROW
BEGIN
  DECLARE v_rate DECIMAL(10,2);

  SELECT hourlyRate INTO v_rate
  FROM Tutor
  WHERE tutorID = NEW.tutorID;

  IF v_rate IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tutor not found';
  END IF;

  SET NEW.status     = 'Pending';
  SET NEW.totalPrice = ROUND(v_rate * TIME_TO_SEC(TIMEDIFF(NEW.endTime, NEW.startTime)) / 3600, 2);
END$$

-- -------------------------------------------------------------
-- AFTER UPDATE on Booking
--  * -> Completed : add session length (hours) to Tutor.totalHours
--  * -> Cancelled : mark a Paid payment as Refunded
-- -------------------------------------------------------------
CREATE TRIGGER trg_booking_after_update
AFTER UPDATE ON Booking
FOR EACH ROW
BEGIN
  IF NEW.status = 'Completed' AND OLD.status <> 'Completed' THEN
    UPDATE Tutor
    SET totalHours = totalHours + ROUND(TIME_TO_SEC(TIMEDIFF(NEW.endTime, NEW.startTime)) / 3600, 2)
    WHERE tutorID = NEW.tutorID;
  END IF;

  IF NEW.status = 'Cancelled' AND OLD.status <> 'Cancelled' THEN
    UPDATE Payment
    SET status = 'Refunded'
    WHERE bookingID = NEW.bookingID AND status = 'Paid';
  END IF;
END$$

-- -------------------------------------------------------------
-- BEFORE INSERT on Review
-- Booking must exist, be Completed, and belong to the reviewing student.
-- (UNIQUE(bookingID) separately limits each booking to one review.)
-- -------------------------------------------------------------
CREATE TRIGGER trg_review_before_insert
BEFORE INSERT ON Review
FOR EACH ROW
BEGIN
  DECLARE v_status  VARCHAR(20);
  DECLARE v_student INT;

  SELECT status, studentID INTO v_status, v_student
  FROM Booking
  WHERE bookingID = NEW.bookingID;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found';
  ELSEIF v_student <> NEW.studentID THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You can only review your own bookings';
  ELSEIF v_status <> 'Completed' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only completed sessions can be reviewed';
  END IF;
END$$

-- -------------------------------------------------------------
-- AFTER INSERT on Review
-- Recalculate the tutor's avgRating and totalReviews from all their reviews.
-- -------------------------------------------------------------
CREATE TRIGGER trg_review_after_insert
AFTER INSERT ON Review
FOR EACH ROW
BEGIN
  DECLARE v_tutor INT;

  SELECT tutorID INTO v_tutor FROM Booking WHERE bookingID = NEW.bookingID;

  UPDATE Tutor t
  SET t.avgRating = (
        SELECT ROUND(AVG(r.rating), 2)
        FROM Review r JOIN Booking b ON b.bookingID = r.bookingID
        WHERE b.tutorID = v_tutor),
      t.totalReviews = (
        SELECT COUNT(*)
        FROM Review r JOIN Booking b ON b.bookingID = r.bookingID
        WHERE b.tutorID = v_tutor)
  WHERE t.tutorID = v_tutor;
END$$

DELIMITER ;
