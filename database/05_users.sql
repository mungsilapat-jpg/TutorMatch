-- =============================================================
-- 05_users.sql : database accounts (run as root)
--   tutormatch_app : what the Node.js app uses in production — data only
--   tutormatch_dev : the team's full-access account for development
-- Change both passwords before running, and put the app one in .env
-- =============================================================

DROP USER IF EXISTS 'tutormatch_app'@'localhost';
DROP USER IF EXISTS 'tutormatch_dev'@'localhost';

CREATE USER 'tutormatch_app'@'localhost' IDENTIFIED BY 'App#Tutor2026';
CREATE USER 'tutormatch_dev'@'localhost' IDENTIFIED BY 'Dev#Tutor2026';

-- app: read/write rows and call the procedures, but cannot DROP/ALTER/CREATE anything
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON tutormatch.* TO 'tutormatch_app'@'localhost';

-- developers: everything on this database only
GRANT ALL PRIVILEGES ON tutormatch.* TO 'tutormatch_dev'@'localhost';

FLUSH PRIVILEGES;

SELECT b.bookingID, b.status, p.paymentID, p.amount, p.method, p.status AS paymentStatus
FROM tutormatch.Booking b
LEFT JOIN tutormatch.Payment p ON p.bookingID = b.bookingID
WHERE b.bookingID = 29;

