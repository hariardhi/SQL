# Student Management System

A beginner-friendly, full-stack **Student Management System** built with **HTML, CSS, JavaScript, Node.js (Express), and MySQL**. All project files live in this single `StudentManagementSystem` folder so it is easy to explore and run locally.

## Project Structure

```text
StudentManagementSystem/
├── index.html      # Dashboard UI, forms, tables, and edit modal
├── style.css       # Clean responsive layout, cards, and print styles
├── script.js       # Frontend logic connecting all forms/tables to the API
├── server.js       # Node.js + Express backend API connected to MySQL
├── database.sql    # MySQL schema (4 tables) + sample student records
├── package.json    # Project dependencies (express, mysql2)
└── README.md       # Setup and usage instructions
```

## Features Included

1. **Dashboard Overview**: Total Students, Total Courses, Average Marks, Highest Scoring Student, Top Performers, and Recently Registered Students.
2. **Add / View / Update / Delete Students**: Full CRUD operations on the `Students` table with course assignment.
3. **Search Students**: Live search by Student ID or Student Name (`WHERE` + `LIKE`).
4. **Manage Courses**: Add and view courses with enrolled student counts (`LEFT JOIN` + `COUNT` + `GROUP BY`).
5. **Manage Marks & Calculate Results**: Record subject marks and automatically compute total marks, average marks, and grades.
6. **Highest Scorer**: Automatically highlights the highest scoring student using a SQL subquery and `MAX()`.
7. **Attendance Tracker**: Record daily attendance (`Present`, `Absent`, `Late`) and filter by student or date.
8. **Result Reports**: View combined marks, attendance percentages, subject-wise summaries, class average comparisons, and print reports.

## SQL Concepts Demonstrated

- `CREATE` and `INSERT`: Creating the database, 4 tables, and inserting sample records in `database.sql`, plus `INSERT` endpoints in `server.js`.
- `SELECT` and `WHERE`: Searching students, filtering attendance by student/date, and fetching records.
- `UPDATE` and `DELETE`: Editing student records and deleting students, courses, marks, or attendance entries.
- `PRIMARY KEY` and `FOREIGN KEY`: Relational links across `Courses`, `Students`, `Marks`, and `Attendance`.
- `INNER JOIN` and `LEFT JOIN`: Combining student, course, marks, and attendance data.
- `GROUP BY` and `ORDER BY`: Aggregating per-student totals, per-course enrollments, and sorting leaderboards.
- `COUNT`, `SUM`, `AVG`, `MAX`: Computing dashboard KPIs, student totals, and subject statistics.
- **Subqueries**: Finding the highest scoring student (`HAVING SUM(m.marks) = (SELECT MAX(...))`), benchmarking against class average, and aggregating marks/attendance in `GET /api/reports`.

---

## Step-by-Step Instructions to Run Locally

### 1. Prerequisites
Make sure you have installed:
- **Node.js** (v18 or newer recommended): https://nodejs.org/
- **MySQL Server** (and optionally MySQL Workbench): https://dev.mysql.com/downloads/

### 2. Create the MySQL Database & Import Sample Data
Open your terminal (or MySQL Workbench) and run `database.sql`:

**Option A — Using MySQL Command Line:**
```bash
cd StudentManagementSystem
mysql -u root -p < database.sql
```

**Option B — Using MySQL Workbench:**
1. Open MySQL Workbench and connect to your local MySQL server.
2. Open the file `StudentManagementSystem/database.sql`.
3. Click the lightning bolt icon (**Execute**) to run the entire script.

This creates the `student_management_db` database, all 4 tables (`Courses`, `Students`, `Marks`, `Attendance`), and sample records so you can test right away.

### 3. Configure MySQL Credentials
Open `server.js` and check `dbConfig`:
```js
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'student_management_db',
    port: Number(process.env.DB_PORT) || 3306,
    ...
};
```
If your MySQL `root` user has a password, either replace `''` with your MySQL password in `server.js`, or set the `DB_PASSWORD` environment variable before starting the server.

### 4. Install Dependencies
Open a terminal inside the `StudentManagementSystem` folder and run:
```bash
npm install
```

### 5. Start the Application
```bash
npm start
```
You should see:
```text
Student Management System running at http://localhost:3000
```
Open **http://localhost:3000** in your browser to use the dashboard.
