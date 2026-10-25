/**
 * DOOLAL SCHOOL MANAGEMENT SYSTEM
 * P4.5 — Parent Portal Automated Test Suite
 *
 * Covers:
 * 1. User Creation with role 'parent' (admin only)
 * 2. RBAC protection on parent endpoints
 * 3. Admin Link Child (POST /api/admin/parents/:parentId/link-child)
 * 4. Admin List Parent's Children (GET /api/admin/parents/:parentId/children)
 * 5. Parent List Linked Children (GET /api/parent/children)
 * 6. Parent Dashboard (GET /api/parent/dashboard)
 * 7. Parent Dashboard IDOR prevention (accessing unlinked student returns 403)
 * 8. Parent Scoped Access & IDOR on Attendance (linked=200, unlinked=403)
 * 9. Parent Scoped Access & IDOR on Results (linked=200, unlinked=403)
 * 10. Parent Scoped Access & IDOR on Student Reports (linked=200, unlinked=403)
 * 11. Parent Timetable Access & Scoping
 * 12. Parent Notice Board Scoping (target_role: 'all' and 'parent' only)
 * 13. Inactive parent account blocked (403)
 * 14. Admin Unlink Child (DELETE /api/admin/parents/:parentId/children/:studentId)
 * 15. Post-unlink access verification (unlinked child now returns 403)
 *
 * SAFETY:
 * - Uses only test_p45_ prefixes
 * - Safe self-cleaning in finally block
 * - Never modifies real records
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
    return { status: res.status, data };
}

async function runTests() {
    console.log('====================================================');
    console.log('STARTING P4.5 PARENT PORTAL TEST SUITE');
    console.log('====================================================\n');

    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_management');
    const { User, Student, Teacher, Class, Attendance, Mark, Exam, Subject, AcademicYear, Term, TimetableSlot, Notice, ParentStudent } = require('../backend/database');

    // Clean any prior residue
    await User.deleteMany({ username: /^test_p45_/ });
    await Student.deleteMany({ id_number: /^P45-/ });
    await Teacher.deleteMany({ name: /^P45 / });
    await Class.deleteMany({ name: /^P45 / });
    await Subject.deleteMany({ name: /^P45 / });
    await Notice.deleteMany({ title: /^P45 / });

    let adminUser, adminToken;
    let parentUser1, parentToken1;
    let parentUser2, parentToken2;
    let studentUser, studentToken;
    let teacherUser, teacherToken;
    let teacherDoc;
    let studentDoc1, studentDoc2, studentDoc3;
    let classDoc1, classDoc2;
    let subjectDoc;
    let ayDoc, termDoc, examDoc;
    let noticeAll, noticeParent, noticeTeacher;

    try {
        console.log('[SETUP] Creating isolated test fixtures...');

        // 1. Admin Token
        adminUser = await User.findOne({ role: 'admin' });
        if (!adminUser) {
            adminUser = await User.create({ username: 'test_p45_admin', email: 'p45_admin@test.com', role: 'admin', status: 'active' });
        }
        adminToken = jwt.sign({ id: adminUser._id.toString(), role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

        // 2. Classes
        classDoc1 = await Class.create({ name: 'P45 Grade 10-A' });
        classDoc2 = await Class.create({ name: 'P45 Grade 11-B' });

        // 3. Students
        studentDoc1 = await Student.create({
            full_name: 'P45 Alice Student',
            id_number: 'P45-STU-001',
            class_name: classDoc1.name,
            class_id: classDoc1._id,
            gender: 'Female',
            contact: '111-222-3333'
        });

        studentDoc2 = await Student.create({
            full_name: 'P45 Bob Student',
            id_number: 'P45-STU-002',
            class_name: classDoc1.name,
            class_id: classDoc1._id,
            gender: 'Male',
            contact: '444-555-6666'
        });

        studentDoc3 = await Student.create({
            full_name: 'P45 Charlie Unlinked',
            id_number: 'P45-STU-003',
            class_name: classDoc2.name,
            class_id: classDoc2._id,
            gender: 'Male',
            contact: '777-888-9999'
        });

        // 4. Academic Foundation & Marks
        ayDoc = await AcademicYear.create({ name: 'P45 Year 2026', start_date: new Date('2026-01-01'), end_date: new Date('2026-12-31'), status: 'active' });
        termDoc = await Term.create({ name: 'P45 Term 1', academic_year_id: ayDoc._id, start_date: new Date('2026-01-01'), end_date: new Date('2026-06-30'), status: 'active' });
        subjectDoc = await Subject.create({ name: 'P45 Mathematics', code: 'P45-MATH' });
        examDoc = await Exam.create({
            name: 'P45 Midterm Exam',
            type: 'Midterm',
            academic_year_id: ayDoc._id,
            term_id: termDoc._id,
            class_id: classDoc1._id,
            subject_id: subjectDoc._id,
            exam_date: '2026-10-10',
            total_marks: 100,
            status: 'active'
        });

        await Mark.create({
            exam_id: examDoc._id,
            student_id: studentDoc1._id,
            marks_obtained: 88,
            remarks: 'Great performance'
        });

        // 5. Attendance Records for student 1
        await Attendance.create({
            student_id: studentDoc1._id,
            date: new Date('2026-10-15'),
            status: 'Present'
        });
        await Attendance.create({
            student_id: studentDoc1._id,
            date: new Date('2026-10-16'),
            status: 'Present'
        });
        await Attendance.create({
            student_id: studentDoc1._id,
            date: new Date('2026-10-17'),
            status: 'Late'
        });

        // Attendance Record for student 3 (unlinked)
        await Attendance.create({
            student_id: studentDoc3._id,
            date: new Date('2026-10-15'),
            status: 'Absent'
        });

        // 5b. Teacher for timetable
        teacherDoc = await Teacher.create({ name: 'P45 Teacher', subject: 'Mathematics', phone: '111-222-3333' });

        // 6. Timetable Slot
        const daysMap = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const todayDay = daysMap[new Date().getDay()];
        await TimetableSlot.create({
            academic_year_id: ayDoc._id,
            teacher_id: teacherDoc._id,
            class_id: classDoc1._id,
            subject_id: subjectDoc._id,
            day_of_week: todayDay,
            start_time: '08:00',
            end_time: '09:00',
            room: 'Room 101',
            status: 'active'
        });

        // 7. Notices
        noticeAll = await Notice.create({
            title: 'P45 All School Notice',
            content: 'Notice for all roles',
            target_role: 'all',
            priority: 'normal',
            status: 'active'
        });
        noticeParent = await Notice.create({
            title: 'P45 Parent Exclusive Notice',
            content: 'Notice only for parents',
            target_role: 'parent',
            priority: 'urgent',
            status: 'active'
        });
        noticeTeacher = await Notice.create({
            title: 'P45 Teacher Notice',
            content: 'Notice for teachers only',
            target_role: 'teacher',
            priority: 'normal',
            status: 'active'
        });

        // 8. Other Role Accounts for RBAC testing
        studentUser = await User.create({ username: 'test_p45_student', email: 'p45_stu@test.com', role: 'student', status: 'active', student_id: studentDoc1._id });
        studentToken = jwt.sign({ id: studentUser._id.toString(), role: 'student' }, JWT_SECRET, { expiresIn: '1h' });

        teacherUser = await User.create({ username: 'test_p45_teacher', email: 'p45_tch@test.com', role: 'teacher', status: 'active' });
        teacherToken = jwt.sign({ id: teacherUser._id.toString(), role: 'teacher' }, JWT_SECRET, { expiresIn: '1h' });

        console.log('[SETUP] Isolated fixtures created.\n');

        // ====================================================================
        // MODULE 1: User Account Creation with Role 'parent'
        // ====================================================================
        console.log('--- MODULE 1: Parent User Account Creation & Management ---');

        // Test 1.1: Admin creates parent account
        const createParentRes = await request('/api/users', {
            method: 'POST',
            token: adminToken,
            body: {
                username: 'test_p45_parent_1',
                email: 'parent1@p45.test',
                role: 'parent',
                password: 'password123',
                status: 'active'
            }
        });
        assert(createParentRes.status === 201, 'POST /api/users allows creating user with role: parent (201)');
        parentUser1 = await User.findOne({ username: 'test_p45_parent_1' });
        assert(parentUser1 && parentUser1.role === 'parent', 'Parent account persisted with role: parent');
        parentToken1 = jwt.sign({ id: parentUser1._id.toString(), role: 'parent' }, JWT_SECRET, { expiresIn: '1h' });

        // Test 1.2: Student cannot create parent account (403)
        const stuCreateRes = await request('/api/users', {
            method: 'POST',
            token: studentToken,
            body: { username: 'test_p45_hacker', email: 'hacker@test.com', role: 'parent', password: 'password123' }
        });
        assert(stuCreateRes.status === 403, 'Non-admin cannot create users (403)');

        // Test 1.3: Parent user 2 (for multi-parent tests)
        parentUser2 = await User.create({
            username: 'test_p45_parent_2',
            email: 'parent2@p45.test',
            role: 'parent',
            status: 'active'
        });
        parentToken2 = jwt.sign({ id: parentUser2._id.toString(), role: 'parent' }, JWT_SECRET, { expiresIn: '1h' });

        // ====================================================================
        // MODULE 2: Admin Parent-Child Link Endpoints
        // ====================================================================
        console.log('\n--- MODULE 2: Admin Parent-Child Link Management ---');

        // Test 2.1: Admin links child to parent
        const linkRes1 = await request(`/api/admin/parents/${parentUser1._id}/link-child`, {
            method: 'POST',
            token: adminToken,
            body: {
                student_id: studentDoc1._id.toString(),
                relationship: 'Father'
            }
        });
        assert(linkRes1.status === 201 && linkRes1.data.success, 'POST /api/admin/parents/:id/link-child links student 1 as Father (201)');

        // Test 2.2: Admin links second child to same parent (multi-child)
        const linkRes2 = await request(`/api/admin/parents/${parentUser1._id}/link-child`, {
            method: 'POST',
            token: adminToken,
            body: {
                student_id: studentDoc2._id.toString(),
                relationship: 'Guardian'
            }
        });
        assert(linkRes2.status === 201, 'Admin can link multiple children to one parent (201)');

        // Test 2.3: Duplicate link returns 409 Conflict
        const dupLinkRes = await request(`/api/admin/parents/${parentUser1._id}/link-child`, {
            method: 'POST',
            token: adminToken,
            body: {
                student_id: studentDoc1._id.toString(),
                relationship: 'Father'
            }
        });
        assert(dupLinkRes.status === 409, 'Duplicate parent-student link returns 409 Conflict');

        // Test 2.4: Non-parent account cannot have children linked (400)
        const nonParentLinkRes = await request(`/api/admin/parents/${teacherUser._id}/link-child`, {
            method: 'POST',
            token: adminToken,
            body: { student_id: studentDoc1._id.toString() }
        });
        assert(nonParentLinkRes.status === 400, 'Linking child to non-parent account returns 400');

        // Test 2.5: Non-admin cannot call link endpoint (403)
        const unauthLinkRes = await request(`/api/admin/parents/${parentUser1._id}/link-child`, {
            method: 'POST',
            token: parentToken1,
            body: { student_id: studentDoc3._id.toString() }
        });
        assert(unauthLinkRes.status === 403, 'Parent cannot call admin link-child endpoint (403)');

        // Test 2.6: Admin lists parent linked children
        const listChildrenRes = await request(`/api/admin/parents/${parentUser1._id}/children`, {
            token: adminToken
        });
        assert(listChildrenRes.status === 200 && Array.isArray(listChildrenRes.data.children) && listChildrenRes.data.children.length === 2,
            'GET /api/admin/parents/:id/children returns linked children array of 2 (200)');

        // ====================================================================
        // MODULE 3: Parent Portal Endpoints & Role Guard
        // ====================================================================
        console.log('\n--- MODULE 3: Parent Portal Endpoints & RBAC Protection ---');

        // Test 3.1: Parent lists their own children
        const parentChildrenRes = await request('/api/parent/children', { token: parentToken1 });
        assert(parentChildrenRes.status === 200 && parentChildrenRes.data.total === 2,
            'GET /api/parent/children returns parent\'s 2 linked children (200)');

        // Test 3.2: Student blocked from /api/parent/children (403)
        const studentParentCall = await request('/api/parent/children', { token: studentToken });
        assert(studentParentCall.status === 403, 'Student blocked from GET /api/parent/children (403)');

        // Test 3.3: Unauthenticated request blocked (401)
        const noAuthCall = await request('/api/parent/children');
        assert(noAuthCall.status === 401, 'Unauthenticated request to /api/parent/children blocked (401)');

        // Test 3.4: Parent dashboard default
        const parentDashRes = await request('/api/parent/dashboard', { token: parentToken1 });
        assert(parentDashRes.status === 200 && parentDashRes.data.linked === true && parentDashRes.data.selected_child !== null,
            'GET /api/parent/dashboard returns complete dashboard for linked parent (200)');
        assert(parentDashRes.data.attendance_summary && parentDashRes.data.attendance_summary.attendance_rate > 0,
            'Parent dashboard includes calculated attendance summary for selected child');
        assert(Array.isArray(parentDashRes.data.recent_marks) && parentDashRes.data.recent_marks.length > 0,
            'Parent dashboard includes recent marks with calculated grades');
        assert(Array.isArray(parentDashRes.data.notices),
            'Parent dashboard includes notices array');

        // Test 3.5: Parent dashboard with specific linked child (?student_id=...)
        const parentDashChild2 = await request(`/api/parent/dashboard?student_id=${studentDoc2._id}`, { token: parentToken1 });
        assert(parentDashChild2.status === 200 && parentDashChild2.data.selected_child.id === studentDoc2._id.toString(),
            'Parent can query dashboard for specific linked child via query param (200)');

        // Test 3.6: IDOR Protection on Parent Dashboard
        // Parent 1 queries dashboard for student 3 (unlinked) -> 403 Forbidden
        const idorDashRes = await request(`/api/parent/dashboard?student_id=${studentDoc3._id}`, { token: parentToken1 });
        assert(idorDashRes.status === 403, 'IDOR Protection: Parent accessing unlinked student on dashboard returns 403');

        // Test 3.7: Parent 2 has no linked children -> dashboard returns linked: false cleanly
        const unlinkedParentDash = await request('/api/parent/dashboard', { token: parentToken2 });
        assert(unlinkedParentDash.status === 200 && unlinkedParentDash.data.linked === false,
            'Parent with no linked children gets clean empty dashboard state (linked: false)');

        // ====================================================================
        // MODULE 4: Cross-Module Scoping & IDOR Protections
        // ====================================================================
        console.log('\n--- MODULE 4: Cross-Module Scoping & IDOR Protections ---');

        // Test 4.1: Attendance Scoping
        // Parent 1 reads linked child 1 attendance (200)
        const attLinked = await request(`/api/attendance/student/${studentDoc1._id}`, { token: parentToken1 });
        const attRecords = Array.isArray(attLinked.data) ? attLinked.data : (attLinked.data && attLinked.data.records ? attLinked.data.records : []);
        assert(attLinked.status === 200 && attRecords.length === 3,
            'Parent can read linked child\'s attendance records (200)');

        // Parent 1 tries to read unlinked child 3 attendance -> 403 IDOR
        const attUnlinked = await request(`/api/attendance/student/${studentDoc3._id}`, { token: parentToken1 });
        assert(attUnlinked.status === 403, 'IDOR Protection: Parent reading unlinked student attendance returns 403');

        // Test 4.2: Results Scoping
        // Parent 1 reads linked child 1 results (200)
        const resLinked = await request(`/api/results?student_id=${studentDoc1._id}`, { token: parentToken1 });
        assert(resLinked.status === 200 && Array.isArray(resLinked.data) && resLinked.data.length > 0,
            'Parent can read linked child\'s exam marks (200)');

        // Parent 1 tries to read unlinked child 3 results -> 403 IDOR
        const resUnlinked = await request(`/api/results?student_id=${studentDoc3._id}`, { token: parentToken1 });
        assert(resUnlinked.status === 403, 'IDOR Protection: Parent reading unlinked student results returns 403');

        // Test 4.3: Student Report Scoping
        // Parent 1 reads linked child 1 report (200)
        const repLinked = await request(`/api/reports/student/${studentDoc1._id}`, { token: parentToken1 });
        assert(repLinked.status === 200 && repLinked.data.student, 'Parent can read linked child\'s report card (200)');

        // Parent 1 tries to read unlinked child 3 report -> 403 IDOR
        const repUnlinked = await request(`/api/reports/student/${studentDoc3._id}`, { token: parentToken1 });
        assert(repUnlinked.status === 403, 'IDOR Protection: Parent reading unlinked student report returns 403');

        // Test 4.4: Timetable Scoping
        // Parent 1 lists timetable -> only receives slots for linked child's class
        const ttRes = await request('/api/timetable', { token: parentToken1 });
        assert(ttRes.status === 200 && Array.isArray(ttRes.data), 'Parent can read timetable slots (200)');
        const ttClassIds = ttRes.data.map(s => s.class_id?._id?.toString() || s.class_id?.toString());
        assert(!ttClassIds.includes(classDoc2._id.toString()), 'Timetable slots for unlinked classes are filtered out');

        // Parent 1 passes unlinked student_id to timetable -> 403
        const ttIdor = await request(`/api/timetable?student_id=${studentDoc3._id}`, { token: parentToken1 });
        assert(ttIdor.status === 403, 'IDOR Protection: Timetable query with unlinked student_id returns 403');

        // Test 4.5: Notice Board Scoping
        // Parent 1 lists notices -> sees 'all' and 'parent' notices, but NOT 'teacher'
        const noticesRes = await request('/api/notices', { token: parentToken1 });
        assert(noticesRes.status === 200 && Array.isArray(noticesRes.data), 'Parent can list active notices (200)');
        const noticeTitles = noticesRes.data.map(n => n.title);
        assert(noticeTitles.includes('P45 All School Notice'), 'Parent sees notice targeted to "all"');
        assert(noticeTitles.includes('P45 Parent Exclusive Notice'), 'Parent sees notice targeted to "parent"');
        assert(!noticeTitles.includes('P45 Teacher Notice'), 'Notice targeted to "teacher" is hidden from parent');

        // ====================================================================
        // MODULE 5: Account Inactivation & Admin Unlink
        // ====================================================================
        console.log('\n--- MODULE 5: Account Inactivation & Admin Unlink ---');

        // Test 5.1: Inactive parent account is blocked
        await User.findByIdAndUpdate(parentUser2._id, { status: 'inactive' });
        const inactiveRes = await request('/api/parent/dashboard', { token: parentToken2 });
        assert(inactiveRes.status === 403, 'Inactive parent account is blocked from parent dashboard (403)');

        // Test 5.2: Admin unlinks child 1 from parent 1
        const unlinkRes = await request(`/api/admin/parents/${parentUser1._id}/children/${studentDoc1._id}`, {
            method: 'DELETE',
            token: adminToken
        });
        assert(unlinkRes.status === 200 && unlinkRes.data.success, 'DELETE /api/admin/parents/:id/children/:studentId unlinks child (200)');

        // Test 5.3: Verify child 1 is no longer in parent 1's children list
        const afterUnlinkList = await request('/api/parent/children', { token: parentToken1 });
        assert(afterUnlinkList.status === 200 && afterUnlinkList.data.total === 1,
            'After unlink, parent has only 1 child remaining (200)');

        // Test 5.4: Post-unlink IDOR: Parent 1 can no longer access child 1's attendance
        const postUnlinkAtt = await request(`/api/attendance/student/${studentDoc1._id}`, { token: parentToken1 });
        assert(postUnlinkAtt.status === 403, 'After unlink, parent can no longer access previously linked child\'s data (403)');

        // Test 5.5: Unlinking child that is not linked returns 404
        const nonLinkUnlink = await request(`/api/admin/parents/${parentUser1._id}/children/${studentDoc3._id}`, {
            method: 'DELETE',
            token: adminToken
        });
        assert(nonLinkUnlink.status === 404, 'Unlinking non-linked child returns 404');

    } catch (err) {
        console.error('UNEXPECTED TEST ERROR:', err);
        failed++;
    } finally {
        console.log('\n[TEARDOWN] Cleaning up P4.5 test fixtures...');
        try {
            await User.deleteMany({ username: /^test_p45_/ });
            await Student.deleteMany({ id_number: /^P45-/ });
            await Teacher.deleteMany({ name: /^P45 / });
            await Class.deleteMany({ name: /^P45 / });
            await Subject.deleteMany({ name: /^P45 / });
            await AcademicYear.deleteMany({ name: /^P45 / });
            await Term.deleteMany({ name: /^P45 / });
            await Exam.deleteMany({ name: /^P45 / });
            await Notice.deleteMany({ title: /^P45 / });
            if (studentDoc1) {
                await Attendance.deleteMany({ student_id: { $in: [studentDoc1._id, studentDoc2?._id, studentDoc3?._id].filter(Boolean) } });
                await Mark.deleteMany({ student_id: { $in: [studentDoc1._id, studentDoc2?._id, studentDoc3?._id].filter(Boolean) } });
                await ParentStudent.deleteMany({ student_id: { $in: [studentDoc1._id, studentDoc2?._id, studentDoc3?._id].filter(Boolean) } });
            }
            if (parentUser1) {
                await ParentStudent.deleteMany({ parent_user_id: { $in: [parentUser1._id, parentUser2?._id].filter(Boolean) } });
            }
            if (classDoc1) {
                await TimetableSlot.deleteMany({ class_id: { $in: [classDoc1._id, classDoc2?._id].filter(Boolean) } });
            }
            await mongoose.disconnect();
            console.log('[TEARDOWN] Cleanup complete.');
        } catch (cleanupErr) {
            console.error('Teardown error:', cleanupErr);
        }

        console.log('\n====================================================');
        console.log(`P4.5 TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
        console.log('====================================================\n');
        process.exit(failed > 0 ? 1 : 0);
    }
}

runTests();
