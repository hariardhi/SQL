-- ============================================================
-- Student Management System - MySQL Database Script
-- Demonstrates: CREATE, INSERT, PRIMARY KEY, FOREIGN KEY,
-- SELECT, WHERE, UPDATE, DELETE, INNER JOIN, LEFT JOIN,
-- GROUP BY, ORDER BY, COUNT, SUM, AVG, MAX, and Subqueries.
-- ============================================================

-- 1. Create and select the database
CREATE DATABASE IF NOT EXISTS student_management_db;
USE student_management_db;

-- Drop existing tables in reverse dependency order (for clean re-runs)
DROP TABLE IF EXISTS Attendance;
DROP TABLE IF EXISTS Marks;
DROP TABLE IF EXISTS Students;
DROP TABLE IF EXISTS Courses;

-- 2. Courses Table (Parent table)
CREATE TABLE Courses (
    course_id INT PRIMARY KEY AUTO_INCREMENT,
    course_name VARCHAR(100) NOT NULL UNIQUE
);

-- 3. Students Table (References Courses)
CREATE TABLE Students (
    student_id INT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    age INT NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    course_id INT,
    CONSTRAINT fk_student_course
        FOREIGN KEY (course_id) REFERENCES Courses(course_id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

-- 4. Marks Table (References Students)
CREATE TABLE Marks (
    mark_id INT PRIMARY KEY AUTO_INCREMENT,
    student_id INT NOT NULL,
    subject VARCHAR(100) NOT NULL,
    marks INT NOT NULL,
    CONSTRAINT chk_marks_range CHECK (marks >= 0 AND marks <= 100),
    CONSTRAINT fk_marks_student
        FOREIGN KEY (student_id) REFERENCES Students(student_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- 5. Attendance Table (References Students)
CREATE TABLE Attendance (
    attendance_id INT PRIMARY KEY AUTO_INCREMENT,
    student_id INT NOT NULL,
    date DATE NOT NULL,
    status ENUM('Present', 'Absent', 'Late') NOT NULL,
    CONSTRAINT fk_attendance_student
        FOREIGN KEY (student_id) REFERENCES Students(student_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- Sample Data (INSERT)
-- ============================================================

INSERT INTO Courses (course_id, course_name) VALUES
(1, 'Computer Science'),
(2, 'Data Science'),
(3, 'Web Development'),
(4, 'Business Analytics');

INSERT INTO Students (student_id, name, age, email, course_id) VALUES
(101, 'Aarav Sharma', 20, 'aarav.sharma@example.com', 1),
(102, 'Priya Patel', 21, 'priya.patel@example.com', 2),
(103, 'Rohan Verma', 19, 'rohan.verma@example.com', 1),
(104, 'Ananya Iyer', 22, 'ananya.iyer@example.com', 3),
(105, 'Kabir Mehta', 20, 'kabir.mehta@example.com', 4),
(106, 'Sneha Nair', 21, 'sneha.nair@example.com', 2);

INSERT INTO Marks (student_id, subject, marks) VALUES
(101, 'Database Systems', 92),
(101, 'Algorithms', 88),
(101, 'Operating Systems', 85),
(102, 'Statistics', 95),
(102, 'Machine Learning', 94),
(102, 'Python Programming', 91),
(103, 'Database Systems', 76),
(103, 'Algorithms', 81),
(103, 'Computer Networks', 79),
(104, 'HTML & CSS', 90),
(104, 'JavaScript', 87),
(104, 'Node.js', 84),
(105, 'Excel & BI', 72),
(105, 'SQL Analytics', 78),
(106, 'Statistics', 86),
(106, 'Machine Learning', 89);

INSERT INTO Attendance (student_id, date, status) VALUES
(101, '2026-12-01', 'Present'),
(101, '2026-12-02', 'Present'),
(102, '2026-12-01', 'Present'),
(102, '2026-12-02', 'Present'),
(103, '2026-12-01', 'Absent'),
(103, '2026-12-02', 'Present'),
(104, '2026-12-01', 'Present'),
(104, '2026-12-02', 'Late'),
(105, '2026-12-01', 'Present'),
(106, '2026-12-01', 'Present');

-- ============================================================
-- Example SQL Concepts Queries (Used in server.js)
-- ============================================================

-- SELECT & WHERE: Search a student by ID or name
-- SELECT * FROM Students WHERE student_id = 101 OR name LIKE '%Aarav%';

-- LEFT JOIN + GROUP BY + COUNT + ORDER BY: Courses with enrolled student count
-- SELECT c.course_id, c.course_name, COUNT(s.student_id) AS student_count
-- FROM Courses c
-- LEFT JOIN Students s ON c.course_id = s.course_id
-- GROUP BY c.course_id, c.course_name
-- ORDER BY c.course_id ASC;

-- INNER JOIN + SUM + AVG + GROUP BY + ORDER BY: Calculate total & average marks
-- SELECT s.student_id, s.name, SUM(m.marks) AS total_marks, ROUND(AVG(m.marks), 2) AS average_marks
-- FROM Students s
-- INNER JOIN Marks m ON s.student_id = m.student_id
-- GROUP BY s.student_id, s.name
-- ORDER BY total_marks DESC;

-- Subquery + MAX: Find the highest scoring student
-- SELECT s.student_id, s.name, SUM(m.marks) AS total_marks
-- FROM Students s
-- INNER JOIN Marks m ON s.student_id = m.student_id
-- GROUP BY s.student_id, s.name
-- HAVING SUM(m.marks) = (
--     SELECT MAX(total_score)
--     FROM (
--         SELECT SUM(marks) AS total_score
--         FROM Marks
--         GROUP BY student_id
--     ) AS student_totals
-- );
