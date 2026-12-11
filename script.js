// ============================================================
// Student Management System - Frontend Logic
// Connects every form, search bar, and table to server.js APIs
// ============================================================

let allStudents = [];
let allCourses = [];
let searchTimeout = null;

const sectionMetadata = {
    dashboard: {
        title: 'Dashboard Overview',
        subtitle: 'Real-time academic summary from MySQL'
    },
    students: {
        title: 'Student Management',
        subtitle: 'Add, search, edit, and remove student records'
    },
    courses: {
        title: 'Course Management',
        subtitle: 'Create courses and monitor student enrollment'
    },
    marks: {
        title: 'Marks & Results',
        subtitle: 'Record subject marks and calculate totals, averages, and top scorer'
    },
    attendance: {
        title: 'Attendance Tracker',
        subtitle: 'Record and filter daily student attendance'
    },
    reports: {
        title: 'Result Reports',
        subtitle: 'Complete academic performance and attendance reports'
    }
};

// Utility: Escape HTML to prevent injection when rendering user data
function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Utility: Show toast notification
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast toast-${type}`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 3200);
}

// Utility: API fetch wrapper with friendly error handling
async function apiRequest(url, options = {}) {
    const banner = document.getElementById('dbErrorBanner');
    const response = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = data.error || `Request failed (${response.status})`;
        if (response.status >= 500) {
            banner.textContent = message;
            banner.classList.remove('hidden');
        }
        throw new Error(message);
    }

    banner.classList.add('hidden');
    return data;
}

// Utility: Compute letter grade from average marks
function getGradeBadge(average, subjectCount) {
    if (!subjectCount || Number(subjectCount) === 0) {
        return '<span class="badge badge-neutral">N/A</span>';
    }
    const avg = Number(average);
    if (avg >= 90) return '<span class="badge badge-success">A+</span>';
    if (avg >= 80) return '<span class="badge badge-success">A</span>';
    if (avg >= 70) return '<span class="badge badge-blue">B</span>';
    if (avg >= 60) return '<span class="badge badge-warning">C</span>';
    return '<span class="badge badge-danger">Needs Work</span>';
}

// Navigation between sidebar sections
function switchSection(sectionName) {
    document.querySelectorAll('.nav-link').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.section === sectionName);
    });

    document.querySelectorAll('.content-section').forEach((section) => {
        section.classList.toggle('active', section.id === `section-${sectionName}`);
    });

    const meta = sectionMetadata[sectionName];
    if (meta) {
        document.getElementById('pageTitle').textContent = meta.title;
        document.getElementById('pageSubtitle').textContent = meta.subtitle;
    }

    // Close mobile sidebar after selection
    document.getElementById('sidebar').classList.remove('open');
}

// Populate dropdown menus used across forms
function populateCourseDropdowns() {
    const optionsHtml = ['<option value="">Select a course</option>']
        .concat(
            allCourses.map(
                (c) => `<option value="${c.course_id}">${escapeHtml(c.course_name)}</option>`
            )
        )
        .join('');

    document.getElementById('studentCourse').innerHTML = optionsHtml;
    document.getElementById('editStudentCourse').innerHTML = optionsHtml;
}

function populateStudentDropdowns() {
    const baseOptions = ['<option value="">Select a student</option>']
        .concat(
            allStudents.map(
                (s) => `<option value="${s.student_id}">${s.student_id} - ${escapeHtml(s.name)}</option>`
            )
        )
        .join('');

    document.getElementById('marksStudent').innerHTML = baseOptions;
    document.getElementById('attendanceStudent').innerHTML = baseOptions;

    const filterOptions = ['<option value="">All Students</option>']
        .concat(
            allStudents.map(
                (s) => `<option value="${s.student_id}">${s.student_id} - ${escapeHtml(s.name)}</option>`
            )
        )
        .join('');
    document.getElementById('filterAttendanceStudent').innerHTML = filterOptions;
}

// ============================================================
// DATA LOADERS
// ============================================================

async function loadDashboard() {
    const data = await apiRequest('/api/dashboard');

    document.getElementById('kpiTotalStudents').textContent = data.totalStudents;
    document.getElementById('kpiTotalCourses').textContent = data.totalCourses;
    document.getElementById('kpiAverageMarks').textContent = `${data.averageMarks}%`;

    if (data.highestScorer) {
        document.getElementById('kpiHighestName').textContent = data.highestScorer.name;
        document.getElementById('kpiHighestScore').textContent =
            `${data.highestScorer.total_marks} total (${data.highestScorer.average_marks}% avg)`;
    } else {
        document.getElementById('kpiHighestName').textContent = 'No Data';
        document.getElementById('kpiHighestScore').textContent = 'Add marks to compute';
    }

    const leaderboardBody = document.getElementById('dashboardLeaderboardBody');
    if (data.leaderboard.length === 0) {
        leaderboardBody.innerHTML = '<tr><td colspan="5" class="empty-cell">No marks recorded yet.</td></tr>';
    } else {
        leaderboardBody.innerHTML = data.leaderboard
            .map(
                (row) => `
                <tr>
                    <td>#${row.student_id}</td>
                    <td><strong>${escapeHtml(row.name)}</strong></td>
                    <td>${escapeHtml(row.course_name)}</td>
                    <td>${row.total_marks}</td>
                    <td>${row.average_marks}%</td>
                </tr>`
            )
            .join('');
    }

    const recentBody = document.getElementById('dashboardRecentBody');
    if (data.recentStudents.length === 0) {
        recentBody.innerHTML = '<tr><td colspan="4" class="empty-cell">No students registered yet.</td></tr>';
    } else {
        recentBody.innerHTML = data.recentStudents
            .map(
                (row) => `
                <tr>
                    <td>#${row.student_id}</td>
                    <td><strong>${escapeHtml(row.name)}</strong></td>
                    <td>${row.age}</td>
                    <td>${escapeHtml(row.course_name)}</td>
                </tr>`
            )
            .join('');
    }
}

async function loadCourses() {
    allCourses = await apiRequest('/api/courses');
    populateCourseDropdowns();

    const tbody = document.getElementById('coursesTableBody');
    if (allCourses.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-cell">No courses found. Add one on the left.</td></tr>';
        return;
    }

    tbody.innerHTML = allCourses
        .map(
            (course) => `
            <tr>
                <td>#${course.course_id}</td>
                <td><strong>${escapeHtml(course.course_name)}</strong></td>
                <td><span class="badge badge-blue">${course.enrolled_students} students</span></td>
                <td>
                    <button class="btn btn-danger btn-sm" onclick="deleteCourse(${course.course_id})">Delete</button>
                </td>
            </tr>`
        )
        .join('');
}

async function loadStudents(searchTerm = '') {
    const query = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
    const students = await apiRequest(`/api/students${query}`);

    // Keep full student list synced for dropdowns when not filtering
    if (!searchTerm) {
        allStudents = students;
        populateStudentDropdowns();
    }

    const tbody = document.getElementById('studentsTableBody');
    if (students.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No matching students found.</td></tr>';
        return;
    }

    tbody.innerHTML = students
        .map(
            (student) => `
            <tr>
                <td>#${student.student_id}</td>
                <td><strong>${escapeHtml(student.name)}</strong></td>
                <td>${student.age}</td>
                <td>${escapeHtml(student.email)}</td>
                <td><span class="badge badge-neutral">${escapeHtml(student.course_name)}</span></td>
                <td>
                    <div class="action-group">
                        <button class="btn btn-edit btn-sm" onclick="openEditStudentModal(${student.student_id})">Edit</button>
                        <button class="btn btn-danger btn-sm" onclick="deleteStudent(${student.student_id})">Delete</button>
                    </div>
                </td>
            </tr>`
        )
        .join('');
}

async function loadMarksAndResults() {
    const [marksList, resultsData] = await Promise.all([
        apiRequest('/api/marks'),
        apiRequest('/api/results')
    ]);

    const scorerNameEl = document.getElementById('bannerScorerName');
    const scorerDetailsEl = document.getElementById('bannerScorerDetails');

    if (resultsData.highestScorer) {
        const top = resultsData.highestScorer;
        scorerNameEl.textContent = `${top.name} (ID #${top.student_id})`;
        scorerDetailsEl.textContent = `Course: ${top.course_name} | Total Marks: ${top.total_marks} | Average: ${top.average_marks}%`;
    } else {
        scorerNameEl.textContent = 'No marks recorded yet';
        scorerDetailsEl.textContent = 'Add subject marks below to calculate totals, averages, and the highest scorer.';
    }

    const resultsBody = document.getElementById('calculatedResultsBody');
    if (resultsData.results.length === 0) {
        resultsBody.innerHTML = '<tr><td colspan="7" class="empty-cell">No students found.</td></tr>';
    } else {
        resultsBody.innerHTML = resultsData.results
            .map((r) => {
                const isTop =
                    resultsData.highestScorer &&
                    resultsData.highestScorer.student_id === r.student_id;
                return `
                <tr>
                    <td>#${r.student_id}</td>
                    <td>
                        <strong>${escapeHtml(r.name)}</strong>
                        ${isTop ? '<span class="badge badge-purple">Top</span>' : ''}
                    </td>
                    <td>${escapeHtml(r.course_name)}</td>
                    <td>${r.subject_count}</td>
                    <td><strong>${r.total_marks}</strong></td>
                    <td>${r.average_marks}%</td>
                    <td>${getGradeBadge(r.average_marks, r.subject_count)}</td>
                </tr>`;
            })
            .join('');
    }

    const marksBody = document.getElementById('marksTableBody');
    if (marksList.length === 0) {
        marksBody.innerHTML = '<tr><td colspan="6" class="empty-cell">No subject marks recorded yet.</td></tr>';
    } else {
        marksBody.innerHTML = marksList
            .map(
                (m) => `
                <tr>
                    <td>#${m.mark_id}</td>
                    <td>${escapeHtml(m.student_name)} (#${m.student_id})</td>
                    <td>${escapeHtml(m.course_name)}</td>
                    <td>${escapeHtml(m.subject)}</td>
                    <td><strong>${m.marks}</strong> / 100</td>
                    <td>
                        <button class="btn btn-danger btn-sm" onclick="deleteMark(${m.mark_id})">Delete</button>
                    </td>
                </tr>`
            )
            .join('');
    }
}

async function loadAttendance() {
    const studentId = document.getElementById('filterAttendanceStudent').value;
    const date = document.getElementById('filterAttendanceDate').value;

    const params = new URLSearchParams();
    if (studentId) params.set('student_id', studentId);
    if (date) params.set('date', date);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const records = await apiRequest(`/api/attendance${queryString}`);

    const tbody = document.getElementById('attendanceTableBody');
    if (records.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No attendance records match your filter.</td></tr>';
        return;
    }

    tbody.innerHTML = records
        .map((row) => {
            let statusClass = 'badge-success';
            if (row.status === 'Absent') statusClass = 'badge-danger';
            if (row.status === 'Late') statusClass = 'badge-warning';

            return `
            <tr>
                <td>#${row.attendance_id}</td>
                <td>#${row.student_id}</td>
                <td><strong>${escapeHtml(row.student_name)}</strong></td>
                <td>${escapeHtml(row.course_name)}</td>
                <td>${escapeHtml(row.date)}</td>
                <td><span class="badge ${statusClass}">${escapeHtml(row.status)}</span></td>
                <td>
                    <button class="btn btn-danger btn-sm" onclick="deleteAttendance(${row.attendance_id})">Delete</button>
                </td>
            </tr>`;
        })
        .join('');
}

async function loadReports() {
    const data = await apiRequest('/api/reports');
    document.getElementById('reportClassAverage').textContent = `${data.classAverage}%`;

    const reportsBody = document.getElementById('reportsTableBody');
    if (data.reports.length === 0) {
        reportsBody.innerHTML = '<tr><td colspan="8" class="empty-cell">No student report data available.</td></tr>';
    } else {
        reportsBody.innerHTML = data.reports
            .map((r) => {
                const attendanceSummary =
                    r.total_days > 0
                        ? `${r.present_days}/${r.total_days} (${Math.round((r.present_days / r.total_days) * 100)}%)`
                        : 'No logs';

                let statusBadge = '<span class="badge badge-neutral">No Marks</span>';
                if (r.benchmark_status === 'Above Average') {
                    statusBadge = '<span class="badge badge-success">Above Average</span>';
                } else if (r.benchmark_status === 'Needs Improvement') {
                    statusBadge = '<span class="badge badge-warning">Below Average</span>';
                }

                return `
                <tr>
                    <td>#${r.student_id}</td>
                    <td><strong>${escapeHtml(r.name)}</strong></td>
                    <td>${escapeHtml(r.course_name)}</td>
                    <td>${r.subjects_taken}</td>
                    <td><strong>${r.total_marks}</strong></td>
                    <td>${r.average_marks}%</td>
                    <td>${attendanceSummary}</td>
                    <td>${statusBadge}</td>
                </tr>`;
            })
            .join('');
    }

    const subjectBody = document.getElementById('subjectStatsBody');
    if (data.subjectStats.length === 0) {
        subjectBody.innerHTML = '<tr><td colspan="4" class="empty-cell">No subjects recorded yet.</td></tr>';
    } else {
        subjectBody.innerHTML = data.subjectStats
            .map(
                (s) => `
                <tr>
                    <td><strong>${escapeHtml(s.subject)}</strong></td>
                    <td>${s.entries}</td>
                    <td>${s.average_marks}%</td>
                    <td>${s.highest_mark}</td>
                </tr>`
            )
            .join('');
    }
}

// Refresh all views together so KPIs and dropdowns stay synchronized
async function refreshAllData() {
    try {
        await loadCourses();
        await loadStudents(document.getElementById('studentSearchInput').value.trim());
        await Promise.all([
            loadDashboard(),
            loadMarksAndResults(),
            loadAttendance(),
            loadReports()
        ]);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ============================================================
// FORM & ACTION HANDLERS
// ============================================================

document.getElementById('addStudentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        student_id: document.getElementById('studentId').value,
        name: document.getElementById('studentName').value,
        age: document.getElementById('studentAge').value,
        email: document.getElementById('studentEmail').value,
        course_id: document.getElementById('studentCourse').value
    };

    try {
        await apiRequest('/api/students', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        e.target.reset();
        showToast('Student added successfully!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

window.openEditStudentModal = function (studentId) {
    const student = allStudents.find((s) => s.student_id === studentId);
    if (!student) return;

    document.getElementById('editStudentId').value = student.student_id;
    document.getElementById('editStudentIdDisplay').value = `#${student.student_id}`;
    document.getElementById('editStudentName').value = student.name;
    document.getElementById('editStudentAge').value = student.age;
    document.getElementById('editStudentEmail').value = student.email;
    document.getElementById('editStudentCourse').value = student.course_id || '';

    document.getElementById('editStudentModal').classList.remove('hidden');
};

function closeEditModal() {
    document.getElementById('editStudentModal').classList.add('hidden');
}

document.getElementById('closeEditModalBtn').addEventListener('click', closeEditModal);
document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);

document.getElementById('editStudentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const studentId = document.getElementById('editStudentId').value;
    const payload = {
        name: document.getElementById('editStudentName').value,
        age: document.getElementById('editStudentAge').value,
        email: document.getElementById('editStudentEmail').value,
        course_id: document.getElementById('editStudentCourse').value
    };

    try {
        await apiRequest(`/api/students/${studentId}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        closeEditModal();
        showToast('Student updated successfully!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

window.deleteStudent = async function (studentId) {
    if (!confirm(`Delete student #${studentId}? This will also remove their marks and attendance.`)) {
        return;
    }

    try {
        await apiRequest(`/api/students/${studentId}`, { method: 'DELETE' });
        showToast('Student deleted successfully!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

document.getElementById('studentSearchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    const term = e.target.value.trim();
    searchTimeout = setTimeout(() => {
        loadStudents(term).catch((err) => showToast(err.message, 'error'));
    }, 220);
});

document.getElementById('clearSearchBtn').addEventListener('click', () => {
    document.getElementById('studentSearchInput').value = '';
    loadStudents('').catch((err) => showToast(err.message, 'error'));
});

document.getElementById('addCourseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const courseName = document.getElementById('courseName').value;

    try {
        await apiRequest('/api/courses', {
            method: 'POST',
            body: JSON.stringify({ course_name: courseName })
        });
        e.target.reset();
        showToast('Course added successfully!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

window.deleteCourse = async function (courseId) {
    if (!confirm('Delete this course? Enrolled students will become Unassigned.')) {
        return;
    }

    try {
        await apiRequest(`/api/courses/${courseId}`, { method: 'DELETE' });
        showToast('Course deleted successfully!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

document.getElementById('addMarksForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        student_id: document.getElementById('marksStudent').value,
        subject: document.getElementById('marksSubject').value,
        marks: document.getElementById('marksValue').value
    };

    try {
        await apiRequest('/api/marks', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        e.target.reset();
        showToast('Marks saved and results recalculated!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

window.deleteMark = async function (markId) {
    if (!confirm('Delete this mark record?')) return;

    try {
        await apiRequest(`/api/marks/${markId}`, { method: 'DELETE' });
        showToast('Mark record deleted!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

document.getElementById('addAttendanceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        student_id: document.getElementById('attendanceStudent').value,
        date: document.getElementById('attendanceDate').value,
        status: document.getElementById('attendanceStatus').value
    };

    try {
        await apiRequest('/api/attendance', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        showToast('Attendance recorded!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

window.deleteAttendance = async function (attendanceId) {
    if (!confirm('Delete this attendance record?')) return;

    try {
        await apiRequest(`/api/attendance/${attendanceId}`, { method: 'DELETE' });
        showToast('Attendance record deleted!');
        await refreshAllData();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

document.getElementById('filterAttendanceStudent').addEventListener('change', () => {
    loadAttendance().catch((err) => showToast(err.message, 'error'));
});

document.getElementById('filterAttendanceDate').addEventListener('change', () => {
    loadAttendance().catch((err) => showToast(err.message, 'error'));
});

document.getElementById('clearAttendanceFilterBtn').addEventListener('click', () => {
    document.getElementById('filterAttendanceStudent').value = '';
    document.getElementById('filterAttendanceDate').value = '';
    loadAttendance().catch((err) => showToast(err.message, 'error'));
});

// Sidebar, jump buttons, print, and refresh
document.querySelectorAll('.nav-link').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
});

document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.jump));
});

document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
});

document.getElementById('refreshBtn').addEventListener('click', refreshAllData);
document.getElementById('printReportBtn').addEventListener('click', () => window.print());

// Initialize app on load
document.addEventListener('DOMContentLoaded', () => {
    // Default attendance date to today
    document.getElementById('attendanceDate').value = new Date().toISOString().split('T')[0];
    refreshAllData();
});
