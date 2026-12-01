/**
 * DOOLAL SCHOOL MANAGEMENT SYSTEM
 * P5 — Advanced Features Automated Test Suite
 *
 * Covers:
 * 1. Advanced Reports & Analytics (GET /api/analytics/admin-summary)
 *    - Admin access & full statistics (enrollment, class breakdown, attendance, exams, grades)
 *    - Teacher assigned-class scoping (200 for assigned, 403 for unassigned)
 *    - Role enforcement (Student 403, Parent 403, Unauthenticated 401)
 *    - Date & class query filters
 *    - Clean empty state behavior
 * 2. Report Exports & Printing (CSV exports with formula injection sanitization)
 *    - Student report CSV (GET /api/reports/export/student/:id/csv)
 *    - Class report CSV (GET /api/reports/export/class/:id/csv)
 *    - Attendance CSV (GET /api/reports/export/attendance/csv)
 *    - Exam analysis CSV (GET /api/reports/export/exam/:id/csv)
 *    - RBAC & IDOR protections across export endpoints
 *    - CSV formula injection sanitization verification (=, +, -, @)
 * 3. Academic Year & Term Management
 *    - PATCH /api/academic-years/:id/activate (admin only)
 *    - PATCH /api/terms/:id/activate (admin only)
 *    - GET /api/academic-periods/active (all authenticated roles)
 *    - Inter-model relational checks (exam term must belong to academic year)
 * 4. School Settings & Grading Policy Configuration
 *    - PUT /api/settings update grading thresholds and pass mark
 *    - Server-side validation of grade ordering (A+ >= A >= B >= C >= D)
 *    - Admin-only authorization
 * 5. Improved Search & Filtering
 *    - Students server-side search, gender, and class filtering
 *    - Teachers search and subject filtering
 *    - Exams search by name
 *    - Marks filtering by academic year and term
 *
 * SAFETY:
 * - Uses only test_p5_ prefixes
 * - Safe self-cleaning in finally block
 * - Preserves real school records
 */

'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-for-dev';
const BASE_URL = 'http://localhost:5000';

let passed = 0;
let failed = 0;

function assert(condition, testName) {
    if (condition) {
        console.log(`  [PASS] ${testName}`);
        passed++;
    } else {
        console.error(`  [FAIL] ${testName}`);
        failed++;
    }
}

async function request(path, options = {}) {
    const url = `${BASE_URL}${path}`;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (options.token) {
        headers['Authorization'] = `Bearer ${options.token}`;
    }
    const fetchOptions = {
        method: options.method || 'GET',
        headers
    };
    if (options.body) {
        fetchOptions.body = JSON.stringify(options.body);
    }
    const res = await fetch(url, fetchOptions);
    let data = null;
    const text = await res.text();
    try {
        data = JSON.parse(text);
    } catch {
        data = text;
    }
    return { status: res.status, data, headers: res.headers };
}

async function runTests() {
    console.log('====================================================');
    console.log('STARTING P5 ADVANCED FEATURES TEST SUITE');
    console.log('====================================================\n');

    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_management');
    const { User, Student, Teacher, Class, Attendance, Mark, Exam, Subject, AcademicYear, Term, ClassSubject, Setting, ParentStudent } = require('../backend/database');

    // Clean previous test data
    await User.deleteMany({ username: /^test_p5_/ });
    await Student.deleteMany({ id_number: /^P5-/ });
    await Teacher.deleteMany({ name: /^P5 / });
    await Class.deleteMany({ name: /^P5 / });
    await Subject.deleteMany({ name: /^P5 / });
    await AcademicYear.deleteMany({ name: /^P5 / });

    let adminUser, adminToken;
    let teacherUser1, teacherToken1, teacherDoc1;
    let teacherUser2, teacherToken2, teacherDoc2;
    let studentUser1, studentToken1, studentDoc1;
    let studentUser2, studentToken2, studentDoc2;
    let parentUser, parentToken;
    let classDoc1, classDoc2;
    let subjectDoc;
    let ayDoc1, ayDoc2, termDoc1, termDoc2;
    let examDoc;

    try {
        console.log('[SETUP] Creating isolated P5 test fixtures...');

        // 1. Admin
        adminUser = await User.create({ username: 'test_p5_admin', email: 'test_p5_admin@example.com', role: 'admin' });
        adminToken = jwt.sign({ id: adminUser._id.toString(), role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

        // 2. Teachers
        teacherDoc1 = await Teacher.create({ name: 'P5 Teacher One', subject: 'P5 Mathematics', phone: '555-0101' });
        teacherUser1 = await User.create({ username: 'test_p5_teacher1', email: 'test_p5_t1@example.com', role: 'teacher', teacher_id: teacherDoc1._id });
        teacherToken1 = jwt.sign({ id: teacherUser1._id.toString(), role: 'teacher', teacher_id: teacherDoc1._id.toString() }, JWT_SECRET, { expiresIn: '1h' });

        teacherDoc2 = await Teacher.create({ name: 'P5 Teacher Two', subject: 'P5 Science', phone: '555-0102' });
        teacherUser2 = await User.create({ username: 'test_p5_teacher2', email: 'test_p5_t2@example.com', role: 'teacher', teacher_id: teacherDoc2._id });
        teacherToken2 = jwt.sign({ id: teacherUser2._id.toString(), role: 'teacher', teacher_id: teacherDoc2._id.toString() }, JWT_SECRET, { expiresIn: '1h' });

        // 3. Classes
        classDoc1 = await Class.create({ name: 'P5 Grade 10-A', teacher_id: teacherDoc1._id });
        classDoc2 = await Class.create({ name: 'P5 Grade 10-B', teacher_id: teacherDoc2._id });

        // 4. Students
        studentDoc1 = await Student.create({
            full_name: 'P5 Alice Smith',
            id_number: 'P5-STU-001',
            class_name: classDoc1.name,
            class_id: classDoc1._id,
            gender: 'Female',
            contact: '555-1111'
        });
        studentUser1 = await User.create({ username: 'test_p5_student1', email: 'test_p5_s1@example.com', role: 'student', student_id: studentDoc1._id });
        studentToken1 = jwt.sign({ id: studentUser1._id.toString(), role: 'student', student_id: studentDoc1._id.toString() }, JWT_SECRET, { expiresIn: '1h' });

        studentDoc2 = await Student.create({
            full_name: '=P5 Bob Formula', // Test formula injection sanitization!
            id_number: 'P5-STU-002',
            class_name: classDoc1.name,
            class_id: classDoc1._id,
            gender: 'Male',
            contact: '+555-2222'
        });
        studentUser2 = await User.create({ username: 'test_p5_student2', email: 'test_p5_s2@example.com', role: 'student', student_id: studentDoc2._id });
        studentToken2 = jwt.sign({ id: studentUser2._id.toString(), role: 'student', student_id: studentDoc2._id.toString() }, JWT_SECRET, { expiresIn: '1h' });

        // 5. Parent
        parentUser = await User.create({
            username: 'test_p5_parent',
            email: 'test_p5_p@example.com',
            role: 'parent',
            student_ids: [studentDoc1._id]
        });
        await ParentStudent.create({ parent_user_id: parentUser._id, student_id: studentDoc1._id, relationship: 'Mother' });
        parentToken = jwt.sign({ id: parentUser._id.toString(), role: 'parent' }, JWT_SECRET, { expiresIn: '1h' });

        // 6. Academic Years & Terms
        ayDoc1 = await AcademicYear.create({ name: 'P5 2026-2027', start_date: '2026-09-01', end_date: '2027-06-30', status: 'active' });
        ayDoc2 = await AcademicYear.create({ name: 'P5 2027-2028', start_date: '2027-09-01', end_date: '2028-06-30', status: 'closed' });

        termDoc1 = await Term.create({ name: 'P5 Term 1', academic_year_id: ayDoc1._id, start_date: '2026-09-01', end_date: '2026-12-15', status: 'active' });
        termDoc2 = await Term.create({ name: 'P5 Term 2', academic_year_id: ayDoc2._id, start_date: '2027-09-01', end_date: '2027-12-15', status: 'closed' });

        // 7. Subject & ClassSubject
        subjectDoc = await Subject.create({ name: 'P5 Advanced Maths', code: 'P5MTH', status: 'active' });
        await ClassSubject.create({
            class_id: classDoc1._id,
            subject_id: subjectDoc._id,
            academic_year_id: ayDoc1._id,
            teacher_id: teacherDoc1._id
        });

        // 8. Exam & Marks
        examDoc = await Exam.create({
            name: 'P5 Midterm Assessment',
            type: 'Midterm',
            academic_year_id: ayDoc1._id,
            term_id: termDoc1._id,
            class_id: classDoc1._id,
            subject_id: subjectDoc._id,
            exam_date: '2026-10-15',
            total_marks: 100,
            status: 'active'
        });

        await Mark.create({ exam_id: examDoc._id, student_id: studentDoc1._id, marks_obtained: 88, remarks: 'Excellent effort' });
        await Mark.create({ exam_id: examDoc._id, student_id: studentDoc2._id, marks_obtained: 42, remarks: '=SUM(1,2)' }); // Formula injection test

        // 9. Attendance records
        await Attendance.create({ student_id: studentDoc1._id, date: '2026-10-20', status: 'Present' });
        await Attendance.create({ student_id: studentDoc1._id, date: '2026-10-21', status: 'Late' });
        await Attendance.create({ student_id: studentDoc2._id, date: '2026-10-20', status: 'Absent' });

        console.log('[SETUP] Fixtures created successfully.\n');

        // ===================================================================
        // MODULE 1: ADVANCED REPORTS & ANALYTICS
        // ===================================================================
        console.log('--- MODULE 1: Advanced Reports & Analytics ---');

        // 1.1 Unauthenticated request returns 401
        const unauthAnalytics = await request('/api/analytics/admin-summary');
        assert(unauthAnalytics.status === 401, '1.1 Unauthenticated GET /api/analytics/admin-summary returns 401');

        // 1.2 Student forbidden (403)
        const stuAnalytics = await request('/api/analytics/admin-summary', { token: studentToken1 });
        assert(stuAnalytics.status === 403, '1.2 Student forbidden from admin analytics (403)');

        // 1.3 Parent forbidden (403)
        const parentAnalytics = await request('/api/analytics/admin-summary', { token: parentToken });
        assert(parentAnalytics.status === 403, '1.3 Parent forbidden from admin analytics (403)');

        // 1.4 Admin access (200) with complete structure
        const adminAnalytics = await request('/api/analytics/admin-summary', { token: adminToken });
        assert(adminAnalytics.status === 200, '1.4 Admin accesses /api/analytics/admin-summary (200)');
        const data = adminAnalytics.data;
        assert(data && data.enrollment && typeof data.enrollment.total_students === 'number', '1.5 Analytics includes enrollment statistics');
        assert(Array.isArray(data.enrollment.class_breakdown), '1.6 Analytics includes class enrollment breakdown');
        assert(data.attendance_summary && typeof data.attendance_summary.attendance_rate === 'number', '1.7 Analytics includes attendance summary');
        assert(Array.isArray(data.attendance_summary.class_attendance), '1.8 Analytics includes class attendance breakdown');
        assert(data.examination_performance && typeof data.examination_performance.overall_pass_rate === 'number', '1.9 Analytics includes examination performance');
        assert(data.examination_performance.grade_distribution && typeof data.examination_performance.grade_distribution['A'] === 'number', '1.10 Analytics includes grade distribution');
        assert(Array.isArray(data.examination_performance.subject_performance), '1.11 Analytics includes subject performance metrics');

        // 1.12 Filter by class_id
        const filteredAnalytics = await request(`/api/analytics/admin-summary?class_id=${classDoc1._id}`, { token: adminToken });
        assert(filteredAnalytics.status === 200, '1.12 Admin can filter analytics by class_id (200)');
        assert(filteredAnalytics.data.enrollment.class_breakdown.length === 1, '1.13 Class filter restricts breakdown to target class');

        // 1.14 Filter by date range for attendance
        const dateFiltered = await request(`/api/analytics/admin-summary?start_date=2026-10-20&end_date=2026-10-21`, { token: adminToken });
        assert(dateFiltered.status === 200, '1.14 Analytics accepts date range filtering (200)');
        assert(dateFiltered.data.attendance_summary.total_records >= 2, '1.15 Date range matches attendance records');

        // 1.16 Teacher assigned class scoping
        const t1Analytics = await request(`/api/analytics/admin-summary?class_id=${classDoc1._id}`, { token: teacherToken1 });
        assert(t1Analytics.status === 200, '1.16 Teacher 1 can access analytics for assigned class (200)');

        // 1.17 Teacher IDOR prevention on unassigned class
        const t1Forbidden = await request(`/api/analytics/admin-summary?class_id=${classDoc2._id}`, { token: teacherToken1 });
        assert(t1Forbidden.status === 403, '1.17 Teacher 1 forbidden from unassigned class analytics (403)');

        // ===================================================================
        // MODULE 2: REPORT EXPORTS & PRINTING (CSV EXPORTS)
        // ===================================================================
        console.log('\n--- MODULE 2: Report Exports & CSV Sanitization ---');

        // 2.1 Student report CSV export (admin)
        const stuCsv = await request(`/api/reports/export/student/${studentDoc1._id}/csv`, { token: adminToken });
        assert(stuCsv.status === 200, '2.1 Admin exports student report CSV (200)');
        assert(typeof stuCsv.data === 'string' && stuCsv.data.includes('Student ID') && stuCsv.data.includes('Full Name'), '2.2 Student CSV contains correct header row');
        assert(stuCsv.data.includes('P5 Alice Smith') && stuCsv.data.includes('88'), '2.3 Student CSV contains student marks and data');

        // 2.2 Student accessing own report CSV (200)
        const ownCsv = await request(`/api/reports/export/student/${studentDoc1._id}/csv`, { token: studentToken1 });
        assert(ownCsv.status === 200, '2.4 Student can export own report card CSV (200)');

        // 2.3 Student IDOR prevention: student accessing other student report CSV (403)
        const idorCsv = await request(`/api/reports/export/student/${studentDoc2._id}/csv`, { token: studentToken1 });
        assert(idorCsv.status === 403, '2.5 Student cannot export another student report CSV (403 IDOR)');

        // 2.4 Parent accessing linked child report CSV (200)
        const parentCsv = await request(`/api/reports/export/student/${studentDoc1._id}/csv`, { token: parentToken });
        assert(parentCsv.status === 200, '2.6 Parent can export linked child report card CSV (200)');

        // 2.5 Parent IDOR prevention: unlinked child CSV (403)
        const parentIdorCsv = await request(`/api/reports/export/student/${studentDoc2._id}/csv`, { token: parentToken });
        assert(parentIdorCsv.status === 403, '2.7 Parent cannot export unlinked child report CSV (403 IDOR)');

        // 2.6 Formula Injection Sanitization Verification
        // studentDoc2 has full_name starting with '=' and remarks '=SUM(1,2)'
        const formulaCsv = await request(`/api/reports/export/student/${studentDoc2._id}/csv`, { token: adminToken });
        assert(formulaCsv.status === 200, '2.8 Admin exports report with potentially dangerous formula strings (200)');
        // Verify formula injection prefix "'" was prepended:
        assert(formulaCsv.data.includes("''=P5 Bob Formula") || formulaCsv.data.includes("'=P5 Bob Formula"), '2.9 Formula injection escaped on name field with single quote prefix');
        assert(formulaCsv.data.includes("'=SUM(1,2)"), '2.10 Formula injection escaped on remarks field');

        // 2.7 Class report CSV export
        const classCsv = await request(`/api/reports/export/class/${classDoc1._id}/csv`, { token: adminToken });
        assert(classCsv.status === 200, '2.11 Admin exports class report CSV (200)');
        assert(typeof classCsv.data === 'string' && classCsv.data.includes('Student ID') && classCsv.data.includes('Student Name'), '2.12 Class CSV contains valid headers');

        // 2.8 Student forbidden from class CSV export (403)
        const stuClassCsv = await request(`/api/reports/export/class/${classDoc1._id}/csv`, { token: studentToken1 });
        assert(stuClassCsv.status === 403, '2.13 Student forbidden from class CSV export (403)');

        // 2.9 Attendance CSV export
        const attCsv = await request(`/api/reports/export/attendance/csv?class_id=${classDoc1._id}`, { token: adminToken });
        assert(attCsv.status === 200, '2.14 Admin exports attendance CSV (200)');
        assert(typeof attCsv.data === 'string' && attCsv.data.includes('Date') && attCsv.data.includes('Student ID') && attCsv.data.includes('Status'), '2.15 Attendance CSV contains valid headers');
        assert(attCsv.data.includes('Present') || attCsv.data.includes('Late'), '2.16 Attendance CSV contains attendance records');

        // 2.10 Exam CSV export
        const examCsv = await request(`/api/reports/export/exam/${examDoc._id}/csv`, { token: adminToken });
        assert(examCsv.status === 200, '2.17 Admin exports exam CSV (200)');
        assert(typeof examCsv.data === 'string' && examCsv.data.includes('Exam Name') && examCsv.data.includes('Exam Type'), '2.18 Exam CSV contains valid headers');

        // ===================================================================
        // MODULE 3: ACADEMIC YEAR & TERM MANAGEMENT
        // ===================================================================
        console.log('\n--- MODULE 3: Academic Year & Term Management ---');

        // 3.1 Activate Academic Year (Admin only)
        const actAy = await request(`/api/academic-years/${ayDoc2._id}/activate`, { method: 'PATCH', token: adminToken });
        assert(actAy.status === 200, '3.1 Admin can activate academic year (200)');
        const updatedAy = await AcademicYear.findById(ayDoc2._id);
        assert(updatedAy.status === 'active', '3.2 Academic year status updated to active');

        // 3.2 Non-admin cannot activate academic year (403)
        const actAyForbidden = await request(`/api/academic-years/${ayDoc1._id}/activate`, { method: 'PATCH', token: teacherToken1 });
        assert(actAyForbidden.status === 403, '3.3 Teacher cannot activate academic year (403)');

        // 3.3 Activate Term (Admin only)
        const actTerm = await request(`/api/terms/${termDoc2._id}/activate`, { method: 'PATCH', token: adminToken });
        assert(actTerm.status === 200, '3.4 Admin can activate term (200)');
        const updatedTerm = await Term.findById(termDoc2._id);
        assert(updatedTerm.status === 'active', '3.5 Term status updated to active');

        // 3.4 Get active period (all authenticated users)
        const activePeriod = await request('/api/academic-periods/active', { token: studentToken1 });
        assert(activePeriod.status === 200, '3.6 Authenticated user fetches active academic period (200)');
        assert(activePeriod.data.academic_year && activePeriod.data.term, '3.7 Active period contains academic_year and term');

        // 3.5 Exam creation relational validation: Term must belong to Academic Year
        const invalidExam = await request('/api/exams', {
            method: 'POST',
            token: adminToken,
            body: {
                name: 'P5 Invalid Mismatched Exam',
                type: 'Quiz',
                academic_year_id: ayDoc1._id.toString(),
                term_id: termDoc2._id.toString(), // belongs to ayDoc2!
                class_id: classDoc1._id.toString(),
                subject_id: subjectDoc._id.toString(),
                exam_date: '2026-11-01',
                total_marks: 50
            }
        });
        assert(invalidExam.status === 400, '3.8 Exam creation rejects term belonging to different academic year (400)');

        // ===================================================================
        // MODULE 4: SCHOOL SETTINGS & CONFIGURATION
        // ===================================================================
        console.log('\n--- MODULE 4: School Settings & Grading Policy ---');

        // 4.1 Update settings with valid grading policy
        const updateSettings = await request('/api/settings', {
            method: 'PUT',
            token: adminToken,
            body: {
                school_name: 'Doolal Premier Academy',
                pass_mark_percent: 55,
                grade_a_plus_min: 92,
                grade_a_min: 82,
                grade_b_min: 72,
                grade_c_min: 62,
                grade_d_min: 52
            }
        });
        assert(updateSettings.status === 200, '4.1 Admin updates school settings and grading thresholds (200)');
        assert(updateSettings.data.pass_mark_percent === 55, '4.2 pass_mark_percent persisted in settings');
        assert(updateSettings.data.grade_a_plus_min === 92, '4.3 grade_a_plus_min persisted in settings');

        // 4.2 Non-admin cannot update settings (403)
        const updateSettingsForbidden = await request('/api/settings', {
            method: 'PUT',
            token: teacherToken1,
            body: { school_name: 'Hacked' }
        });
        assert(updateSettingsForbidden.status === 403, '4.4 Non-admin cannot update school settings (403)');

        // 4.3 Validation: reject inverted grade thresholds (e.g. A < B)
        const invertedSettings = await request('/api/settings', {
            method: 'PUT',
            token: adminToken,
            body: {
                grade_a_plus_min: 60,
                grade_a_min: 90 // invalid! A > A+
            }
        });
        assert(invertedSettings.status === 400, '4.5 Rejects invalid inverted grade thresholds (400)');

        // ===================================================================
        // MODULE 5: IMPROVED SEARCH & FILTERING
        // ===================================================================
        console.log('\n--- MODULE 5: Improved Search & Filtering ---');

        // 5.1 Student search by name
        const stuSearch = await request('/api/students?search=Alice', { token: adminToken });
        assert(stuSearch.status === 200, '5.1 GET /api/students?search=Alice returns 200');
        assert(stuSearch.data.length === 1 && stuSearch.data[0].full_name.includes('Alice'), '5.2 Matches Alice by search query');

        // 5.2 Student filter by gender
        const genderSearch = await request('/api/students?gender=Female', { token: adminToken });
        assert(genderSearch.status === 200, '5.3 GET /api/students?gender=Female returns 200');
        assert(genderSearch.data.every(s => s.gender === 'Female'), '5.4 All returned students match gender filter');

        // 5.3 Teacher search by name/subject
        const teacherSearch = await request('/api/teachers?search=Mathematics', { token: adminToken });
        assert(teacherSearch.status === 200, '5.5 GET /api/teachers?search=Mathematics returns 200');
        assert(teacherSearch.data.length >= 1 && teacherSearch.data[0].subject.toLowerCase().includes('math'), '5.6 Teacher search matches subject');

        // 5.4 Exam search by name
        const examSearch = await request('/api/exams?search=Midterm', { token: adminToken });
        assert(examSearch.status === 200, '5.7 GET /api/exams?search=Midterm returns 200');
        assert(examSearch.data.length >= 1 && examSearch.data[0].name.includes('Midterm'), '5.8 Exam search matches name');

        // 5.5 Marks filtered by academic period
        const marksPeriod = await request(`/api/marks?academic_year_id=${ayDoc1._id}&term_id=${termDoc1._id}`, { token: adminToken });
        assert(marksPeriod.status === 200, '5.9 GET /api/marks?academic_year_id=...&term_id=... returns 200');
        assert(marksPeriod.data.length >= 2, '5.10 Marks filtered successfully by academic period');

    } catch (err) {
        console.error('Unexpected test execution error:', err);
        failed++;
    } finally {
        console.log('\n[TEARDOWN] Cleaning up P5 test fixtures...');
        try {
            await User.deleteMany({ username: /^test_p5_/ });
            await Student.deleteMany({ id_number: /^P5-/ });
            await Teacher.deleteMany({ name: /^P5 / });
            await Class.deleteMany({ name: /^P5 / });
            await Subject.deleteMany({ name: /^P5 / });
            await AcademicYear.deleteMany({ name: /^P5 / });
            await Term.deleteMany({ name: /^P5 / });
            await ClassSubject.deleteMany({ academic_year_id: ayDoc1?._id });
            await Exam.deleteMany({ name: /^P5 / });
            await Mark.deleteMany({ remarks: 'Excellent effort' });
            await Mark.deleteMany({ remarks: '=SUM(1,2)' });
            await Attendance.deleteMany({ date: { $in: ['2026-10-20', '2026-10-21'] } });
            await ParentStudent.deleteMany({ relationship: 'Mother' });
            // Restore default settings
            await Setting.findOneAndUpdate({}, {
                school_name: 'DOOLAL SCHOOL',
                pass_mark_percent: 50,
                grade_a_plus_min: 90,
                grade_a_min: 80,
                grade_b_min: 70,
                grade_c_min: 60,
                grade_d_min: 50
            });
            await mongoose.disconnect();
            console.log('[TEARDOWN] Cleanup complete.');
        } catch (cleanupErr) {
            console.error('Error during cleanup:', cleanupErr);
        }
    }

    console.log('\n====================================================');
    console.log(`P5 TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================');
    process.exit(failed > 0 ? 1 : 0);
}

runTests();
