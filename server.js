const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON and serve files directly from this folder
app.use(express.json());
app.use(express.static(__dirname));

// MySQL Connection Pool Configuration
// Update these values if your MySQL username or password is different
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'student_management_db',
    port: Number(process.env.DB_PORT) || 3306,
    waitForConnections: true,
    connectionLimit: 10
};

const pool = mysql.createPool(dbConfig);

// Helper to handle database errors cleanly
function handleDbError(res, err, fallbackMessage) {
    console.error(fallbackMessage, err);
    if (err.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ error: 'A record with that ID, email, or course name already exists.' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(400).json({ error: 'Selected student or course does not exist.' });
    }
    if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ER_BAD_DB_ERROR') {
        return res.status(500).json({
            error: 'Cannot connect to MySQL database. Check your MySQL server, credentials in server.js, and make sure database.sql has been imported.'
        });
    }
    return res.status(500).json({ error: fallbackMessage });
}

// ============================================================
// 1. DASHBOARD SUMMARY (COUNT, AVG, MAX, Subquery, JOIN, GROUP BY)
// ============================================================
app.get('/api/dashboard', async (req, res) => {
    try {
        // COUNT: Total students
        const [[studentCountRow]] = await pool.query(
            'SELECT COUNT(*) AS total_students FROM Students'
        );

        // COUNT: Total courses
        const [[courseCountRow]] = await pool.query(
            'SELECT COUNT(*) AS total_courses FROM Courses'
        );

        // AVG: Overall average marks across all subjects
        const [[avgMarksRow]] = await pool.query(
            'SELECT ROUND(COALESCE(AVG(marks), 0), 2) AS average_marks FROM Marks'
        );

        // Subquery + MAX + INNER JOIN + GROUP BY: Highest scoring student by total marks
        const [topScorers] = await pool.query(`
            SELECT
                s.student_id,
                s.name,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                SUM(m.marks) AS total_marks,
                ROUND(AVG(m.marks), 2) AS average_marks
            FROM Students s
            INNER JOIN Marks m ON s.student_id = m.student_id
            LEFT JOIN Courses c ON s.course_id = c.course_id
            GROUP BY s.student_id, s.name, c.course_name
            HAVING SUM(m.marks) = (
                SELECT MAX(student_total)
                FROM (
                    SELECT SUM(marks) AS student_total
                    FROM Marks
                    GROUP BY student_id
                ) AS totals
            )
            ORDER BY s.student_id ASC
        `);

        // Recent students list with course names (LEFT JOIN + ORDER BY)
        const [recentStudents] = await pool.query(`
            SELECT
                s.student_id,
                s.name,
                s.age,
                s.email,
                COALESCE(c.course_name, 'Unassigned') AS course_name
            FROM Students s
            LEFT JOIN Courses c ON s.course_id = c.course_id
            ORDER BY s.student_id DESC
            LIMIT 5
        `);

        // Leaderboard preview (INNER JOIN + SUM + AVG + GROUP BY + ORDER BY)
        const [leaderboard] = await pool.query(`
            SELECT
                s.student_id,
                s.name,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                COUNT(m.mark_id) AS subjects_count,
                SUM(m.marks) AS total_marks,
                ROUND(AVG(m.marks), 2) AS average_marks
            FROM Students s
            INNER JOIN Marks m ON s.student_id = m.student_id
            LEFT JOIN Courses c ON s.course_id = c.course_id
            GROUP BY s.student_id, s.name, c.course_name
            ORDER BY total_marks DESC, average_marks DESC
            LIMIT 5
        `);

        res.json({
            totalStudents: studentCountRow.total_students,
            totalCourses: courseCountRow.total_courses,
            averageMarks: Number(avgMarksRow.average_marks) || 0,
            highestScorer: topScorers.length > 0 ? topScorers[0] : null,
            topScorers,
            recentStudents,
            leaderboard
        });
    } catch (err) {
        handleDbError(res, err, 'Failed to load dashboard data.');
    }
});

// ============================================================
// 2. STUDENTS CRUD & SEARCH (SELECT, WHERE, INSERT, UPDATE, DELETE, LEFT JOIN)
// ============================================================

// Get all students or search by student_id or name
app.get('/api/students', async (req, res) => {
    try {
        const search = (req.query.search || '').trim();

        let query = `
            SELECT
                s.student_id,
                s.name,
                s.age,
                s.email,
                s.course_id,
                COALESCE(c.course_name, 'Unassigned') AS course_name
            FROM Students s
            LEFT JOIN Courses c ON s.course_id = c.course_id
        `;
        const params = [];

        if (search) {
            query += ' WHERE s.name LIKE ? OR CAST(s.student_id AS CHAR) LIKE ?';
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ' ORDER BY s.student_id ASC';

        const [rows] = await pool.query(query, params);
        res.json(rows);
    } catch (err) {
        handleDbError(res, err, 'Failed to fetch students.');
    }
});

// Add a new student (INSERT)
app.post('/api/students', async (req, res) => {
    const { student_id, name, age, email, course_id } = req.body;

    if (!student_id || !name || !age || !email || !course_id) {
        return res.status(400).json({ error: 'All fields (Student ID, Name, Age, Email, Course) are required.' });
    }

    const parsedId = Number(student_id);
    const parsedAge = Number(age);
    const parsedCourseId = Number(course_id);

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
        return res.status(400).json({ error: 'Student ID must be a positive whole number.' });
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 5 || parsedAge > 100) {
        return res.status(400).json({ error: 'Age must be between 5 and 100.' });
    }

    try {
        await pool.query(
            'INSERT INTO Students (student_id, name, age, email, course_id) VALUES (?, ?, ?, ?, ?)',
            [parsedId, name.trim(), parsedAge, email.trim(), parsedCourseId]
        );
        res.status(201).json({ message: 'Student added successfully.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to add student.');
    }
});

// Update an existing student (UPDATE + WHERE)
app.put('/api/students/:id', async (req, res) => {
    const studentId = Number(req.params.id);
    const { name, age, email, course_id } = req.body;

    if (!name || !age || !email || !course_id) {
        return res.status(400).json({ error: 'Name, Age, Email, and Course are required.' });
    }

    try {
        const [result] = await pool.query(
            'UPDATE Students SET name = ?, age = ?, email = ?, course_id = ? WHERE student_id = ?',
            [name.trim(), Number(age), email.trim(), Number(course_id), studentId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Student not found.' });
        }

        res.json({ message: 'Student updated successfully.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to update student.');
    }
});

// Delete a student (DELETE + WHERE)
app.delete('/api/students/:id', async (req, res) => {
    const studentId = Number(req.params.id);

    try {
        const [result] = await pool.query(
            'DELETE FROM Students WHERE student_id = ?',
            [studentId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Student not found.' });
        }

        res.json({ message: 'Student deleted successfully.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to delete student.');
    }
});

// ============================================================
// 3. COURSES MANAGEMENT (LEFT JOIN, COUNT, GROUP BY, INSERT)
// ============================================================
app.get('/api/courses', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                c.course_id,
                c.course_name,
                COUNT(s.student_id) AS enrolled_students
            FROM Courses c
            LEFT JOIN Students s ON c.course_id = s.course_id
            GROUP BY c.course_id, c.course_name
            ORDER BY c.course_id ASC
        `);
        res.json(rows);
    } catch (err) {
        handleDbError(res, err, 'Failed to fetch courses.');
    }
});

app.post('/api/courses', async (req, res) => {
    const { course_name } = req.body;

    if (!course_name || !course_name.trim()) {
        return res.status(400).json({ error: 'Course name is required.' });
    }

    try {
        const [result] = await pool.query(
            'INSERT INTO Courses (course_name) VALUES (?)',
            [course_name.trim()]
        );
        res.status(201).json({
            message: 'Course added successfully.',
            course_id: result.insertId
        });
    } catch (err) {
        handleDbError(res, err, 'Failed to add course.');
    }
});

app.delete('/api/courses/:id', async (req, res) => {
    const courseId = Number(req.params.id);
    try {
        const [result] = await pool.query('DELETE FROM Courses WHERE course_id = ?', [courseId]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Course not found.' });
        }
        res.json({ message: 'Course deleted successfully.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to delete course.');
    }
});

// ============================================================
// 4. MARKS & RESULTS (INNER JOIN, SUM, AVG, MAX, GROUP BY, ORDER BY, Subquery)
// ============================================================
app.get('/api/marks', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                m.mark_id,
                m.student_id,
                s.name AS student_name,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                m.subject,
                m.marks
            FROM Marks m
            INNER JOIN Students s ON m.student_id = s.student_id
            LEFT JOIN Courses c ON s.course_id = c.course_id
            ORDER BY m.mark_id DESC
        `);
        res.json(rows);
    } catch (err) {
        handleDbError(res, err, 'Failed to fetch marks.');
    }
});

app.post('/api/marks', async (req, res) => {
    const { student_id, subject, marks } = req.body;

    if (!student_id || !subject || marks === undefined || marks === '') {
        return res.status(400).json({ error: 'Student, Subject, and Marks are required.' });
    }

    const numericMarks = Number(marks);
    if (!Number.isInteger(numericMarks) || numericMarks < 0 || numericMarks > 100) {
        return res.status(400).json({ error: 'Marks must be a whole number between 0 and 100.' });
    }

    try {
        await pool.query(
            'INSERT INTO Marks (student_id, subject, marks) VALUES (?, ?, ?)',
            [Number(student_id), subject.trim(), numericMarks]
        );
        res.status(201).json({ message: 'Marks recorded successfully.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to add marks.');
    }
});

app.delete('/api/marks/:id', async (req, res) => {
    const markId = Number(req.params.id);
    try {
        const [result] = await pool.query('DELETE FROM Marks WHERE mark_id = ?', [markId]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Mark record not found.' });
        }
        res.json({ message: 'Mark record deleted.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to delete mark record.');
    }
});

// Calculate student results (total, average, highest scorer)
app.get('/api/results', async (req, res) => {
    try {
        // Per-student totals and averages using LEFT JOIN so every student appears
        const [studentResults] = await pool.query(`
            SELECT
                s.student_id,
                s.name,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                COUNT(m.mark_id) AS subject_count,
                COALESCE(SUM(m.marks), 0) AS total_marks,
                ROUND(COALESCE(AVG(m.marks), 0), 2) AS average_marks,
                COALESCE(MAX(m.marks), 0) AS highest_subject_mark
            FROM Students s
            LEFT JOIN Courses c ON s.course_id = c.course_id
            LEFT JOIN Marks m ON s.student_id = m.student_id
            GROUP BY s.student_id, s.name, c.course_name
            ORDER BY total_marks DESC, average_marks DESC, s.student_id ASC
        `);

        // Highest scorer using a Subquery + MAX
        const [highestScorerRows] = await pool.query(`
            SELECT
                s.student_id,
                s.name,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                SUM(m.marks) AS total_marks,
                ROUND(AVG(m.marks), 2) AS average_marks
            FROM Students s
            INNER JOIN Marks m ON s.student_id = m.student_id
            LEFT JOIN Courses c ON s.course_id = c.course_id
            GROUP BY s.student_id, s.name, c.course_name
            HAVING SUM(m.marks) = (
                SELECT MAX(student_total)
                FROM (
                    SELECT SUM(marks) AS student_total
                    FROM Marks
                    GROUP BY student_id
                ) AS totals
            )
            ORDER BY s.student_id ASC
        `);

        res.json({
            results: studentResults,
            highestScorer: highestScorerRows.length > 0 ? highestScorerRows[0] : null
        });
    } catch (err) {
        handleDbError(res, err, 'Failed to calculate results.');
    }
});

// ============================================================
// 5. ATTENDANCE MANAGEMENT (INNER JOIN, SELECT, WHERE, INSERT)
// ============================================================
app.get('/api/attendance', async (req, res) => {
    try {
        const studentFilter = req.query.student_id ? Number(req.query.student_id) : null;
        const dateFilter = (req.query.date || '').trim();

        let query = `
            SELECT
                a.attendance_id,
                a.student_id,
                s.name AS student_name,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                DATE_FORMAT(a.date, '%Y-%m-%d') AS date,
                a.status
            FROM Attendance a
            INNER JOIN Students s ON a.student_id = s.student_id
            LEFT JOIN Courses c ON s.course_id = c.course_id
            WHERE 1 = 1
        `;
        const params = [];

        if (studentFilter) {
            query += ' AND a.student_id = ?';
            params.push(studentFilter);
        }
        if (dateFilter) {
            query += ' AND a.date = ?';
            params.push(dateFilter);
        }

        query += ' ORDER BY a.date DESC, a.attendance_id DESC';

        const [rows] = await pool.query(query, params);
        res.json(rows);
    } catch (err) {
        handleDbError(res, err, 'Failed to fetch attendance records.');
    }
});

app.post('/api/attendance', async (req, res) => {
    const { student_id, date, status } = req.body;
    const validStatuses = ['Present', 'Absent', 'Late'];

    if (!student_id || !date || !validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Valid Student, Date, and Status (Present/Absent/Late) are required.' });
    }

    try {
        await pool.query(
            'INSERT INTO Attendance (student_id, date, status) VALUES (?, ?, ?)',
            [Number(student_id), date, status]
        );
        res.status(201).json({ message: 'Attendance saved successfully.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to record attendance.');
    }
});

app.delete('/api/attendance/:id', async (req, res) => {
    const attendanceId = Number(req.params.id);
    try {
        const [result] = await pool.query('DELETE FROM Attendance WHERE attendance_id = ?', [attendanceId]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Attendance record not found.' });
        }
        res.json({ message: 'Attendance record deleted.' });
    } catch (err) {
        handleDbError(res, err, 'Failed to delete attendance record.');
    }
});

// ============================================================
// 6. RESULT REPORTS (Combines LEFT JOIN, Subqueries, GROUP BY, SUM, AVG, COUNT)
// ============================================================
app.get('/api/reports', async (req, res) => {
    try {
        // Class-wide overall average marks using scalar query
        const [[classAvgRow]] = await pool.query(
            'SELECT ROUND(COALESCE(AVG(marks), 0), 2) AS class_average FROM Marks'
        );

        // Detailed performance report per student using subqueries for marks & attendance
        const [reportRows] = await pool.query(`
            SELECT
                s.student_id,
                s.name,
                s.email,
                COALESCE(c.course_name, 'Unassigned') AS course_name,
                COALESCE(m_summary.subjects_taken, 0) AS subjects_taken,
                COALESCE(m_summary.total_marks, 0) AS total_marks,
                COALESCE(m_summary.average_marks, 0) AS average_marks,
                COALESCE(a_summary.total_days, 0) AS total_days,
                COALESCE(a_summary.present_days, 0) AS present_days,
                CASE
                    WHEN COALESCE(m_summary.subjects_taken, 0) = 0 THEN 'No Marks'
                    WHEN m_summary.average_marks >= (SELECT COALESCE(AVG(marks), 0) FROM Marks) THEN 'Above Average'
                    ELSE 'Needs Improvement'
                END AS benchmark_status
            FROM Students s
            LEFT JOIN Courses c ON s.course_id = c.course_id
            LEFT JOIN (
                SELECT
                    student_id,
                    COUNT(mark_id) AS subjects_taken,
                    SUM(marks) AS total_marks,
                    ROUND(AVG(marks), 2) AS average_marks
                FROM Marks
                GROUP BY student_id
            ) AS m_summary ON s.student_id = m_summary.student_id
            LEFT JOIN (
                SELECT
                    student_id,
                    COUNT(attendance_id) AS total_days,
                    SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_days
                FROM Attendance
                GROUP BY student_id
            ) AS a_summary ON s.student_id = a_summary.student_id
            ORDER BY total_marks DESC, s.student_id ASC
        `);

        // Subject-wise averages (GROUP BY + AVG + MAX)
        const [subjectStats] = await pool.query(`
            SELECT
                subject,
                COUNT(*) AS entries,
                ROUND(AVG(marks), 2) AS average_marks,
                MAX(marks) AS highest_mark
            FROM Marks
            GROUP BY subject
            ORDER BY average_marks DESC
        `);

        res.json({
            classAverage: Number(classAvgRow.class_average) || 0,
            reports: reportRows,
            subjectStats
        });
    } catch (err) {
        handleDbError(res, err, 'Failed to generate result reports.');
    }
});

// Serve index.html for the root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Student Management System running at http://localhost:${PORT}`);
});
