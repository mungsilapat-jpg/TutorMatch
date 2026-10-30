-- =============================================================
-- TutorMatch — CSS326 Sec 7 Group 12
-- 01_schema.sql : database + tables
-- Run order: 01_schema -> 02_triggers -> 03_procedures -> 04_seed -> 05_users
-- =============================================================

DROP DATABASE IF EXISTS tutormatch;
CREATE DATABASE tutormatch CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tutormatch;

-- -------------------------------------------------------------
-- Student
-- -------------------------------------------------------------
CREATE TABLE Student (
  studentID   INT          NOT NULL AUTO_INCREMENT,
  fullName    VARCHAR(70)  NOT NULL,
  email       VARCHAR(100) NOT NULL,
  password    VARCHAR(255) NOT NULL,          -- bcrypt hash, never plain text
  phone       VARCHAR(15)  NULL,
  PRIMARY KEY (studentID),
  UNIQUE KEY uq_student_email (email)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Tutor
-- avgRating / totalReviews / totalHours are maintained by triggers
-- -------------------------------------------------------------
CREATE TABLE Tutor (
  tutorID       INT           NOT NULL AUTO_INCREMENT,
  fullName      VARCHAR(70)   NOT NULL,
  email         VARCHAR(100)  NOT NULL,
  password      VARCHAR(255)  NOT NULL,       -- bcrypt hash
  bio           VARCHAR(255)  NULL,
  hourlyRate    DECIMAL(10,2) NOT NULL,
  status        ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  avgRating     DECIMAL(3,2)  NOT NULL DEFAULT 0.00,
  totalReviews  INT           NOT NULL DEFAULT 0,
  totalHours    DECIMAL(8,2)  NOT NULL DEFAULT 0.00,
  PRIMARY KEY (tutorID),
  UNIQUE KEY uq_tutor_email (email),
  KEY idx_tutor_search (status, hourlyRate, avgRating),
  CONSTRAINT chk_tutor_rate   CHECK (hourlyRate > 0),
  CONSTRAINT chk_tutor_rating CHECK (avgRating BETWEEN 0 AND 5)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Admin  (added: the proposal has an Administrator role but no table for it)
-- -------------------------------------------------------------
CREATE TABLE Admin (
  adminID   INT          NOT NULL AUTO_INCREMENT,
  fullName  VARCHAR(70)  NOT NULL,
  email     VARCHAR(100) NOT NULL,
  password  VARCHAR(255) NOT NULL,            -- bcrypt hash
  PRIMARY KEY (adminID),
  UNIQUE KEY uq_admin_email (email)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Subject
-- -------------------------------------------------------------
CREATE TABLE Subject (
  subjectID    INT         NOT NULL AUTO_INCREMENT,
  subjectName  VARCHAR(50) NOT NULL,
  PRIMARY KEY (subjectID),
  UNIQUE KEY uq_subject_name (subjectName)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Tutor_Subject  (M:N junction: Tutor teaches Subject)
-- -------------------------------------------------------------
CREATE TABLE Tutor_Subject (
  tutorID    INT NOT NULL,
  subjectID  INT NOT NULL,
  PRIMARY KEY (tutorID, subjectID),
  KEY idx_ts_subject (subjectID),
  CONSTRAINT fk_ts_tutor   FOREIGN KEY (tutorID)   REFERENCES Tutor(tutorID)     ON DELETE CASCADE,
  CONSTRAINT fk_ts_subject FOREIGN KEY (subjectID) REFERENCES Subject(subjectID) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Booking
-- status and totalPrice are set by trg_booking_before_insert
-- -------------------------------------------------------------
CREATE TABLE Booking (
  bookingID    INT           NOT NULL AUTO_INCREMENT,
  studentID    INT           NOT NULL,
  tutorID      INT           NOT NULL,
  subjectID    INT           NOT NULL,
  sessionDate  DATE          NOT NULL,
  startTime    TIME          NOT NULL,
  endTime      TIME          NOT NULL,
  meetingLink  VARCHAR(255)  NULL,
  status       ENUM('Pending','Confirmed','Completed','Cancelled') NOT NULL DEFAULT 'Pending',
  totalPrice   DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (bookingID),
  KEY idx_booking_tutor_date   (tutorID, sessionDate),
  KEY idx_booking_student_date (studentID, sessionDate),
  KEY idx_booking_subject      (subjectID),
  CONSTRAINT fk_booking_student FOREIGN KEY (studentID) REFERENCES Student(studentID),
  CONSTRAINT fk_booking_tutor   FOREIGN KEY (tutorID)   REFERENCES Tutor(tutorID),
  CONSTRAINT fk_booking_subject FOREIGN KEY (subjectID) REFERENCES Subject(subjectID),
  CONSTRAINT chk_booking_time   CHECK (endTime > startTime),
  CONSTRAINT chk_booking_price  CHECK (totalPrice >= 0)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Payment  (Booking has Payment 1 : 0..1)
-- -------------------------------------------------------------
CREATE TABLE Payment (
  paymentID    INT           NOT NULL AUTO_INCREMENT,
  bookingID    INT           NOT NULL,
  amount       DECIMAL(10,2) NOT NULL,
  method       ENUM('Cash','Transfer','QR','Card') NOT NULL,
  paymentDate  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status       ENUM('Paid','Refunded','Pending') NOT NULL DEFAULT 'Pending',
  PRIMARY KEY (paymentID),
  UNIQUE KEY uq_payment_booking (bookingID),
  CONSTRAINT fk_payment_booking FOREIGN KEY (bookingID) REFERENCES Booking(bookingID),
  CONSTRAINT chk_payment_amount CHECK (amount > 0)
) ENGINE=InnoDB;

-- -------------------------------------------------------------
-- Review  (Booking has Review 1 : 0..1; Student writes Review 1 : M)
-- -------------------------------------------------------------
CREATE TABLE Review (
  reviewID     INT          NOT NULL AUTO_INCREMENT,
  studentID    INT          NOT NULL,
  bookingID    INT          NOT NULL,
  rating       INT          NOT NULL,
  comment      VARCHAR(255) NULL,
  dateCreated  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reviewID),
  UNIQUE KEY uq_review_booking (bookingID),
  KEY idx_review_student (studentID),
  CONSTRAINT fk_review_student FOREIGN KEY (studentID) REFERENCES Student(studentID),
  CONSTRAINT fk_review_booking FOREIGN KEY (bookingID) REFERENCES Booking(bookingID),
  CONSTRAINT chk_review_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;
