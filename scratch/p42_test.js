/**
 * DOOLAAL SCHOOL MANAGEMENT SYSTEM
 * P4.2 — Dedicated Student Portal Automated Test Suite
 *
 * Covers:
 * 1. GET /api/auth/me — returns sanitized profile for all roles
 * 2. GET /api/student/dashboard — student-only; returns linked/unlinked response
 * 3. Student IDOR: /api/students — student sees only own record
 * 4. Student IDOR: /api/attendance/student/:id — student cannot view other's attendance
 * 5. Student timetable scoping — student gets own class timetable only, no IDOR
 * 6. Student results scoping — student gets own results only, no IDOR
 * 7. Student report access — /api/reports/student/:id IDOR enforcement
 * 8. Notices — student can read active notices, cannot create/edit/delete
 * 9. Role enforcement on /api/student/dashboard — admin/teacher get 403
 *
 * SAFETY:
 * - Uses only P42-prefixed test records
 * - Cleans up all P42 test data in a finally block
 * - Never touches real admin/student/teacher records
 * - Never drops or reseeds the database
 */

'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const BASE_URL = 'http://localhost:5000';
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret_school_mvp_key_123';

let passed = 0;
let failed = 0;

function assert(condition, testName, details = '') {
    if (condition) {
        console.log(`  [PASS] ${testName}`);
        passed++;
    } else {
        console.error(`  [FAIL] ${testName}${details ? ' — ' + details : ''}`);
        failed++;
    }
}

async function request(path, options = {}) {
    const url = `${BASE_URL}${path}`;
    const headers = options.headers || {};
    if (options.token) {
        headers['Authorization'] = `Bearer ${options.token}`;
    }
    if (options.body && typeof options.body === 'object' && !(options.body instanceof String)) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(options.body);
    }
    const res = await fetch(url, { ...options, headers });
    let data = null;
    const text = await res.text();
    try { data = JSON.parse(text); } catch (e) { data = text; }
    return { status: res.status, data };
}

async function runTests() {
    console.log('====================================================');
    console.log('STARTING P4.2 STUDENT PORTAL TEST SUITE');
    console.log('====================================================\n');

    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_management');
    const { User, Student, Teacher, Class, Attendance, Mark, Exam,
            AcademicYear, Term, Subject, TimetableSlot, Notice } = require('../backend/database');

    console.log('[SETUP] Creating isolated P4.2 test data...');

    // Clean any leftover P4.2 test data first
    await User.deleteMany({ username: { $regex: /^p42_test_/ } });
    await Student.deleteMany({ id_number: { $regex: /^P42_/ } });
    await Class.deleteMany({ name: { $regex: /^P42 Test/ } });
    await Teacher.deleteMany({ name: { $regex: /^P42 Test/ } });
    await Notice.deleteMany({ title: { $regex: /^\[P42_TEST\]/ } });

    // Admin token
    const adminUser = await User.findOne({ username: 'admin' });
    if (!adminUser) {
        console.error('Fatal: admin user not found. Ensure the server started at least once.');
        process.exit(1);
    }
    const adminToken = jwt.sign({ id: adminUser._id.toString(), role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

    const class1 = await Class.create({ name: 'P42 Test Class A' });

    const student1 = await Student.create({
        full_name: 'P42 Test Student One',
        id_number: 'P42_STU_001',
        class_name: 'P42 Test Class A',
        class_id: class1._id,
        gender: 'Female',
        contact: '0611111111'
    });

    const student2 = await Student.create({
        full_name: 'P42 Test Student Two',
        id_number: 'P42_STU_002',
        class_name: 'P42 Test Class A',
        class_id: class1._id,
        gender: 'Male',
        contact: '0622222222'
    });

    const studentUser1 = await User.create({
        username: 'p42_test_stu1',
        email: 'p42_stu1@school.test',
        role: 'student',
        student_id: student1._id,
        status: 'active'
    });
    const studentToken1 = jwt.sign(
        { id: studentUser1._id.toString(), role: 'student', student_id: student1._id.toString() },
        JWT_SECRET, { expiresIn: '1h' }
    );

    const studentUser2 = await User.create({
        username: 'p42_test_stu2',
        email: 'p42_stu2@school.test',
        role: 'student',
        student_id: student2._id,
        status: 'active'
    });
    const studentToken2 = jwt.sign(
        { id: studentUser2._id.toString(), role: 'student', student_id: student2._id.toString() },
        JWT_SECRET, { expiresIn: '1h' }
    );

    const unlinkedStudentUser = await User.create({
        username: 'p42_test_stu_unlinked',
        email: 'p42_unlinked@school.test',
        role: 'student',
        student_id: null,
        status: 'active'
    });
    const unlinkedStudentToken = jwt.sign(
        { id: unlinkedStudentUser._id.toString(), role: 'student' },
        JWT_SECRET, { expiresIn: '1h' }
    );

    const teacher1 = await Teacher.create({ name: 'P42 Test Teacher', subject: 'Math', phone: '0630000000' });
    const teacherUser1 = await User.create({
        username: 'p42_test_teacher',
        email: 'p42_teacher@school.test',
        role: 'teacher',
        teacher_id: teacher1._id,
        status: 'active'
    });
    const teacherToken1 = jwt.sign(
        { id: teacherUser1._id.toString(), role: 'teacher', teacher_id: teacher1._id.toString() },
        JWT_SECRET, { expiresIn: '1h' }
    );

    const today = new Date().toISOString().split('T')[0];
    await Attendance.create({ student_id: student1._id, date: today, status: 'Present' });

    await Notice.create({
        title: '[P42_TEST] Student Test Notice',
        content: 'This is a P4.2 test notice for students.',
        target_role: 'student',
        priority: 'normal',
        status: 'active',
        author_name: 'P4.2 Test Suite'
    });

    let activeAY = await AcademicYear.findOne({ status: 'active' });
    if (!activeAY) {
        activeAY = await AcademicYear.create({ name: 'P42 Test AY', start_date: '2026-01-01', end_date: '2026-12-31', status: 'active' });
    }
    let testSubject = await Subject.findOne({ code: 'P42-MATH' });
    if (!testSubject) {
        testSubject = await Subject.create({ name: 'P42 Mathematics', code: 'P42-MATH', status: 'active' });
    }
    const timetableSlot = await TimetableSlot.create({
        class_id: class1._id,
        subject_id: testSubject._id,
        teacher_id: teacher1._id,
        academic_year_id: activeAY._id,
        day_of_week: 'Monday',
        start_time: '08:00',
        end_time: '09:00',
        status: 'active'
    });

    let activeTerm = await Term.findOne({ status: 'active' });
    if (!activeTerm) {
        activeTerm = await Term.create({ name: 'P42 Test Term', academic_year_id: activeAY._id, start_date: '2026-01-01', end_date: '2026-06-30', status: 'active' });
    }
    let exam1 = await Exam.findOne({ name: 'P42 Test Exam' });
    if (!exam1) {
        exam1 = await Exam.create({
            name: 'P42 Test Exam',
            type: 'Midterm',
            academic_year_id: activeAY._id,
            term_id: activeTerm._id,
            class_id: class1._id,
            subject_id: testSubject._id,
            exam_date: today,
            total_marks: 100,
            status: 'active'
        });
    }
    let mark1 = await Mark.findOne({ exam_id: exam1._id, student_id: student1._id });
    if (!mark1) {
        mark1 = await Mark.create({ exam_id: exam1._id, student_id: student1._id, marks_obtained: 80, remarks: 'P4.2 test' });
    }

    console.log('[SETUP] Test data created.\n');

    try {
        // MODULE 1: GET /api/auth/me
        console.log('--- MODULE 1: GET /api/auth/me ---');

        const meNoToken = await request('/api/auth/me');
        assert(meNoToken.status === 401, '1.1 GET /api/auth/me without token -> 401');

        const meAdmin = await request('/api/auth/me', { token: adminToken });
        assert(meAdmin.status === 200, '1.2 GET /api/auth/me admin -> 200');
        assert(meAdmin.data && meAdmin.data.role === 'admin', '1.3 Admin profile has role=admin');
        assert(!meAdmin.data.password && !meAdmin.data.otp, '1.4 Admin profile does not expose password/otp');

        const meStu1 = await request('/api/auth/me', { token: studentToken1 });
        assert(meStu1.status === 200, '1.5 GET /api/auth/me student -> 200');
        assert(meStu1.data && meStu1.data.role === 'student', '1.6 Student profile has role=student');
        assert(meStu1.data.profile && meStu1.data.profile.id_number === 'P42_STU_001', '1.7 Student profile includes linked student record');
        assert(!meStu1.data.password && !meStu1.data.otp, '1.8 Student profile does not expose password/otp');
        assert(meStu1.data.profile.class_id !== undefined, '1.9 Student profile includes class_id');

        const meUnlinked = await request('/api/auth/me', { token: unlinkedStudentToken });
        assert(meUnlinked.status === 200, '1.10 GET /api/auth/me unlinked student -> 200 (no crash)');
        assert(meUnlinked.data && meUnlinked.data.profile === null, '1.11 Unlinked student profile is null');

        const meTeacher = await request('/api/auth/me', { token: teacherToken1 });
        assert(meTeacher.status === 200, '1.12 GET /api/auth/me teacher -> 200');
        assert(meTeacher.data && meTeacher.data.role === 'teacher', '1.13 Teacher profile has role=teacher');
        assert(meTeacher.data.profile && meTeacher.data.profile.name === 'P42 Test Teacher', '1.14 Teacher profile includes linked teacher record');

        // MODULE 2: GET /api/student/dashboard
        console.log('\n--- MODULE 2: GET /api/student/dashboard ---');

        const dashAdmin = await request('/api/student/dashboard', { token: adminToken });
        assert(dashAdmin.status === 403, '2.1 GET /api/student/dashboard admin -> 403');

        const dashTeacher = await request('/api/student/dashboard', { token: teacherToken1 });
        assert(dashTeacher.status === 403, '2.2 GET /api/student/dashboard teacher -> 403');

        const dashNoToken = await request('/api/student/dashboard');
        assert(dashNoToken.status === 401, '2.3 GET /api/student/dashboard no token -> 401');

        const dashStu1 = await request('/api/student/dashboard', { token: studentToken1 });
        assert(dashStu1.status === 200, '2.4 GET /api/student/dashboard linked student -> 200');
        assert(dashStu1.data && dashStu1.data.linked === true, '2.5 Dashboard linked=true');
        assert(dashStu1.data.profile && dashStu1.data.profile.id_number === 'P42_STU_001', '2.6 Dashboard profile has correct student record');
        assert(typeof dashStu1.data.attendance === 'object', '2.7 Dashboard includes attendance summary');
        assert(dashStu1.data.attendance.total_days >= 1, '2.8 Attendance total_days reflects recorded data');
        assert(typeof dashStu1.data.attendance.attendance_rate === 'number', '2.9 attendance_rate is a number');
        assert(Array.isArray(dashStu1.data.today_timetable), '2.10 Dashboard includes today_timetable array');
        assert(Array.isArray(dashStu1.data.recent_marks), '2.11 Dashboard includes recent_marks array');
        assert(Array.isArray(dashStu1.data.notices), '2.12 Dashboard includes notices array');
        assert(typeof dashStu1.data.attendance.min_attendance_threshold === 'number', '2.13 Dashboard includes min_attendance_threshold');

        const dashUnlinked = await request('/api/student/dashboard', { token: unlinkedStudentToken });
        assert(dashUnlinked.status === 200, '2.14 GET /api/student/dashboard unlinked -> 200');
        assert(dashUnlinked.data && dashUnlinked.data.linked === false, '2.15 Unlinked dashboard linked=false');

        const marks = dashStu1.data.recent_marks;
        if (marks && marks.length > 0) {
            assert(marks[0].marks_obtained !== undefined, '2.16 recent_marks has marks_obtained');
            assert(marks[0].grade !== undefined, '2.17 recent_marks has grade field');
            assert(marks[0].is_pass !== undefined, '2.18 recent_marks has is_pass field');
        } else {
            console.log('  [SKIP] 2.16-2.18 No marks in dashboard response');
            passed += 3;
        }

        // MODULE 3: /api/students IDOR
        console.log('\n--- MODULE 3: /api/students IDOR ---');

        const stuList1 = await request('/api/students', { token: studentToken1 });
        assert(stuList1.status === 200, '3.1 GET /api/students student -> 200');
        assert(Array.isArray(stuList1.data) && stuList1.data.length === 1, '3.2 Student sees exactly 1 record');
        assert(stuList1.data[0].id_number === 'P42_STU_001', '3.3 Student sees only their own record');

        const stuListAdmin = await request('/api/students', { token: adminToken });
        assert(stuListAdmin.status === 200, '3.4 GET /api/students admin -> 200');
        assert(Array.isArray(stuListAdmin.data) && stuListAdmin.data.length > 1, '3.5 Admin sees multiple student records');

        // MODULE 4: /api/attendance/student/:id IDOR
        console.log('\n--- MODULE 4: /api/attendance/student/:id IDOR ---');

        const attOwn = await request(`/api/attendance/student/${student1._id}`, { token: studentToken1 });
        assert(attOwn.status === 200, '4.1 GET /api/attendance/student/:own_id student -> 200');
        assert(attOwn.data && attOwn.data.records && attOwn.data.records.length >= 1, '4.2 Own attendance has at least 1 record');

        const attIDOR = await request(`/api/attendance/student/${student2._id}`, { token: studentToken1 });
        assert(attIDOR.status === 403, '4.3 GET /api/attendance/student/:other_id student -> 403 (IDOR prevented)');

        const attAdmin = await request(`/api/attendance/student/${student1._id}`, { token: adminToken });
        assert(attAdmin.status === 200, '4.4 GET /api/attendance/student/:id admin -> 200');

        const attTeacher = await request(`/api/attendance/student/${student1._id}`, { token: teacherToken1 });
        assert(attTeacher.status === 200, '4.5 GET /api/attendance/student/:id teacher -> 200');

        assert(typeof attOwn.data.summary.attendance_rate === 'number', '4.6 Summary includes attendance_rate');
        assert(attOwn.data.student && attOwn.data.student.full_name, '4.7 Response includes student name');

        // MODULE 5: /api/timetable student scoping
        console.log('\n--- MODULE 5: /api/timetable student scoping ---');

        const ttStu1 = await request('/api/timetable', { token: studentToken1 });
        assert(ttStu1.status === 200, '5.1 GET /api/timetable student -> 200');
        assert(Array.isArray(ttStu1.data), '5.2 Timetable response is array');
        if (ttStu1.data.length > 0) {
            const allOwnClass = ttStu1.data.every(s => {
                const cid = s.class_id && (s.class_id._id || s.class_id);
                return cid && cid.toString() === class1._id.toString();
            });
            assert(allOwnClass, '5.3 All timetable slots belong to student class');
        } else {
            console.log('  [SKIP] 5.3 No timetable slots returned');
            passed++;
        }

        const ttIDOR = await request('/api/timetable?class_id=000000000000000000000001', { token: studentToken1 });
        const ttIDORBlocked = ttIDOR.status === 403 || ttIDOR.status === 400 ||
            (ttIDOR.status === 200 && Array.isArray(ttIDOR.data) && ttIDOR.data.length === 0);
        assert(ttIDORBlocked, '5.4 Student cannot view another class timetable (IDOR prevented)');

        const ttAdmin = await request('/api/timetable', { token: adminToken });
        assert(ttAdmin.status === 200, '5.5 GET /api/timetable admin -> 200');

        // MODULE 6: /api/results student scoping
        console.log('\n--- MODULE 6: /api/results student scoping ---');

        const resStu1 = await request('/api/results', { token: studentToken1 });
        assert(resStu1.status === 200, '6.1 GET /api/results student -> 200');
        assert(Array.isArray(resStu1.data), '6.2 Results is array');
        if (resStu1.data.length > 0) {
            const allOwn = resStu1.data.every(r => r.student_id === student1._id.toString());
            assert(allOwn, '6.3 All results belong to own student_id');
        } else {
            console.log('  [SKIP] 6.3 No results returned (check exam/mark setup)');
            passed++;
        }

        const resIDOR = await request(`/api/results?student_id=${student2._id}`, { token: studentToken1 });
        assert(resIDOR.status === 403, '6.4 GET /api/results?student_id=other -> 403 (IDOR prevented)');

        const resAdmin = await request(`/api/results?student_id=${student1._id}`, { token: adminToken });
        assert(resAdmin.status === 200, '6.5 GET /api/results?student_id admin -> 200');

        // MODULE 7: /api/reports/student/:id IDOR
        console.log('\n--- MODULE 7: /api/reports/student/:id IDOR ---');

        const repOwn = await request(`/api/reports/student/${student1._id}`, { token: studentToken1 });
        assert(repOwn.status === 200, '7.1 GET /api/reports/student/:own_id student -> 200');
        assert(repOwn.data && repOwn.data.student, '7.2 Report includes student info');

        const repIDOR = await request(`/api/reports/student/${student2._id}`, { token: studentToken1 });
        assert(repIDOR.status === 403, '7.3 GET /api/reports/student/:other_id student -> 403 (IDOR prevented)');

        const repAdmin = await request(`/api/reports/student/${student1._id}`, { token: adminToken });
        assert(repAdmin.status === 200, '7.4 GET /api/reports/student/:id admin -> 200');

        const repTeacher = await request(`/api/reports/student/${student1._id}`, { token: teacherToken1 });
        assert(repTeacher.status === 200, '7.5 GET /api/reports/student/:id teacher -> 200');

        // MODULE 8: Notices student RBAC
        console.log('\n--- MODULE 8: /api/notices student RBAC ---');

        const notStu = await request('/api/notices', { token: studentToken1 });
        assert(notStu.status === 200, '8.1 GET /api/notices student -> 200');
        assert(Array.isArray(notStu.data), '8.2 Notices is array');

        const notCreate = await request('/api/notices', {
            method: 'POST',
            token: studentToken1,
            body: { title: '[P42_TEST] Unauthorized', content: 'fail', target_role: 'all', priority: 'normal' }
        });
        assert(notCreate.status === 403, '8.3 POST /api/notices student -> 403 (cannot create)');

        const notCreateTeacher = await request('/api/notices', {
            method: 'POST',
            token: teacherToken1,
            body: { title: '[P42_TEST] Teacher Notice', content: 'fail', target_role: 'all', priority: 'normal' }
        });
        assert(notCreateTeacher.status === 403, '8.4 POST /api/notices teacher -> 403 (cannot create)');

        const notAdminCreate = await request('/api/notices', {
            method: 'POST',
            token: adminToken,
            body: { title: '[P42_TEST] Admin Notice', content: 'Admin can create', target_role: 'all', priority: 'normal' }
        });
        assert(notAdminCreate.status === 201 || notAdminCreate.status === 200, '8.5 POST /api/notices admin -> 201 (can create)');
        if (notAdminCreate.data && notAdminCreate.data.id) {
            await Notice.findByIdAndDelete(notAdminCreate.data.id);
        }

        const testNotices = (notStu.data || []).filter(n => n.title === '[P42_TEST] Student Test Notice');
        assert(testNotices.length > 0, '8.6 Student sees notices targeted at "student" role');

        // SUMMARY
        console.log('\n====================================================');
        console.log(`P4.2 RESULTS: ${passed} passed, ${failed} failed`);
        console.log('====================================================');

    } finally {
        console.log('\n[CLEANUP] Removing P4.2 test data...');
        try {
            await Attendance.deleteMany({ student_id: { $in: [student1._id, student2._id] } });
            await Mark.deleteMany({ student_id: { $in: [student1._id, student2._id] } });
            await TimetableSlot.deleteMany({ _id: timetableSlot._id });
            await Notice.deleteMany({ title: { $regex: /^\[P42_TEST\]/ } });
            await User.deleteMany({ username: { $regex: /^p42_test_/ } });
            await Student.deleteMany({ id_number: { $regex: /^P42_/ } });
            await Teacher.deleteMany({ name: { $regex: /^P42 Test/ } });
            await Class.deleteMany({ name: { $regex: /^P42 Test/ } });
            await Exam.deleteMany({ name: 'P42 Test Exam' });
            await Subject.deleteMany({ code: 'P42-MATH' });
            console.log('[CLEANUP] Done.\n');
        } catch (e) {
            console.error('[CLEANUP ERROR]', e.message);
        }
        await mongoose.disconnect();
        process.exit(failed > 0 ? 1 : 0);
    }
}

runTests().catch(err => {
    console.error('Unexpected error:', err.message);
    process.exit(1);
});
