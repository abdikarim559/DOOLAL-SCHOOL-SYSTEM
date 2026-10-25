/**
 * DOOLAAL SCHOOL MANAGEMENT SYSTEM
 * P4.3 — Dedicated Teacher Portal Automated Test Suite
 *
 * Covers:
 * 1. GET /api/teacher/dashboard — RBAC (teacher only, 403 for admin/student, 401 unauth)
 * 2. Unlinked teacher dashboard returns linked=false without crashing
 * 3. Linked teacher dashboard returns correct assigned classes, subjects, timetable, stats
 * 4. Marks authorization — Teacher can create/update marks ONLY for assigned ClassSubject
 * 5. Marks authorization — Teacher cannot enter marks for unassigned subject (403)
 * 6. Marks authorization — Teacher cannot enter marks for student outside authorized class (403)
 * 7. Marks authorization — Teacher cannot edit another teacher's marks (403)
 * 8. Attendance authorization — Teacher can only record/modify attendance for students in assigned classes
 * 9. Attendance authorization — Teacher cannot record attendance for student in unassigned class (403)
 * 10. Timetable scoping — Teacher can fetch own timetable
 * 11. Admin retains full permission across all operations
 *
 * SAFETY:
 * - Uses only P43-prefixed test fixtures
 * - Guaranteed self-cleaning in finally block
 * - Never modifies real accounts or data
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
    console.log('STARTING P4.3 TEACHER PORTAL TEST SUITE');
    console.log('====================================================\n');

    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_management');
    const {
        User, Student, Teacher, Class, Attendance,
        AcademicYear, Term, Subject, ClassSubject, Exam, Mark, TimetableSlot
    } = require('../backend/database');

    // Clean any prior residue
    await User.deleteMany({ username: /^test_p43_/ });
    await Student.deleteMany({ id_number: /^P43_/ });
    await Teacher.deleteMany({ name: /^P43 / });
    await Class.deleteMany({ name: /^P43 / });
    await Subject.deleteMany({ code: /^P43/ });
    await AcademicYear.deleteMany({ name: /^P43 / });
    await Term.deleteMany({ name: /^P43 / });
    await Exam.deleteMany({ name: /^P43 / });

    let adminToken, teacher1Token, teacher2Token, unlinkedTeacherToken, studentToken;
    let t1, t2, userT1, userT2, userUnlinked, userStu;
    let clsA, clsB, subA, subB, ay, term;
    let stuA, stuB, csA, csB, examA, examB, slotA;
    let createdMarkA, createdMarkB;

    try {
        console.log('[SETUP] Creating isolated P4.3 test fixtures...');

        // 1. Academic foundation
        ay = await AcademicYear.create({
            name: 'P43 Academic Year',
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            status: 'active'
        });

        term = await Term.create({
            name: 'P43 Term 1',
            academic_year_id: ay._id,
            start_date: '2026-01-01',
            end_date: '2026-04-30',
            status: 'active'
        });

        subA = await Subject.create({
            name: 'P43 Mathematics',
            code: 'P43MTH',
            status: 'active'
        });

        subB = await Subject.create({
            name: 'P43 Science',
            code: 'P43SCI',
            status: 'active'
        });

        // 2. Teachers
        t1 = await Teacher.create({
            name: 'P43 Teacher One',
            subject: 'Mathematics',
            phone: '555-0101'
        });

        t2 = await Teacher.create({
            name: 'P43 Teacher Two',
            subject: 'Science',
            phone: '555-0202'
        });

        // 3. Classes
        clsA = await Class.create({
            name: 'P43 Class A',
            teacher_id: t1._id // T1 is homeroom for Class A
        });

        clsB = await Class.create({
            name: 'P43 Class B',
            teacher_id: t2._id // T2 is homeroom for Class B
        });

        // 4. ClassSubjects:
        // Teacher 1 teaches Math in Class A
        csA = await ClassSubject.create({
            class_id: clsA._id,
            subject_id: subA._id,
            academic_year_id: ay._id,
            teacher_id: t1._id,
            status: 'active'
        });

        // Teacher 2 teaches Science in Class B
        csB = await ClassSubject.create({
            class_id: clsB._id,
            subject_id: subB._id,
            academic_year_id: ay._id,
            teacher_id: t2._id,
            status: 'active'
        });

        // 5. Students
        stuA = await Student.create({
            full_name: 'P43 Student Alice',
            id_number: 'P43_STU_A',
            class_name: 'P43 Class A',
            class_id: clsA._id,
            gender: 'Female',
            contact: '111-1111'
        });

        stuB = await Student.create({
            full_name: 'P43 Student Bob',
            id_number: 'P43_STU_B',
            class_name: 'P43 Class B',
            class_id: clsB._id,
            gender: 'Male',
            contact: '222-2222'
        });

        // 6. Exams
        examA = await Exam.create({
            name: 'P43 Math Midterm',
            type: 'Midterm',
            academic_year_id: ay._id,
            term_id: term._id,
            class_id: clsA._id,
            subject_id: subA._id,
            exam_date: '2026-03-15',
            total_marks: 100,
            status: 'active'
        });

        examB = await Exam.create({
            name: 'P43 Science Midterm',
            type: 'Midterm',
            academic_year_id: ay._id,
            term_id: term._id,
            class_id: clsB._id,
            subject_id: subB._id,
            exam_date: '2026-03-16',
            total_marks: 100,
            status: 'active'
        });

        // 7. Timetable slot for Teacher 1
        slotA = await TimetableSlot.create({
            class_id: clsA._id,
            subject_id: subA._id,
            teacher_id: t1._id,
            academic_year_id: ay._id,
            day_of_week: 'Monday',
            start_time: '08:00',
            end_time: '09:00',
            room_number: 'Room 101',
            status: 'active'
        });

        // 8. Users & Tokens
        userT1 = await User.create({
            username: 'test_p43_t1',
            email: 'test_p43_t1@school.test',
            role: 'teacher',
            status: 'active',
            teacher_id: t1._id
        });

        userT2 = await User.create({
            username: 'test_p43_t2',
            email: 'test_p43_t2@school.test',
            role: 'teacher',
            status: 'active',
            teacher_id: t2._id
        });

        userUnlinked = await User.create({
            username: 'test_p43_unlinked',
            email: 'test_p43_unlinked@school.test',
            role: 'teacher',
            status: 'active',
            teacher_id: null
        });

        userStu = await User.create({
            username: 'test_p43_stu',
            email: 'test_p43_stu@school.test',
            role: 'student',
            status: 'active',
            student_id: stuA._id
        });

        const admin = await User.findOne({ role: 'admin' });
        adminToken = jwt.sign({ id: admin._id.toString(), role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
        teacher1Token = jwt.sign({ id: userT1._id.toString(), role: 'teacher' }, JWT_SECRET, { expiresIn: '1h' });
        teacher2Token = jwt.sign({ id: userT2._id.toString(), role: 'teacher' }, JWT_SECRET, { expiresIn: '1h' });
        unlinkedTeacherToken = jwt.sign({ id: userUnlinked._id.toString(), role: 'teacher' }, JWT_SECRET, { expiresIn: '1h' });
        studentToken = jwt.sign({ id: userStu._id.toString(), role: 'student' }, JWT_SECRET, { expiresIn: '1h' });

        console.log('[SETUP] Test fixtures created successfully.\n');

        // ====================================================
        // MODULE 1: Teacher Dashboard
        // ====================================================
        console.log('--- MODULE 1: GET /api/teacher/dashboard ---');
        {
            const unauth = await request('/api/teacher/dashboard');
            assert(unauth.status === 401, '1.1 Unauthenticated request returns 401');

            const studentAttempt = await request('/api/teacher/dashboard', { token: studentToken });
            assert(studentAttempt.status === 403, '1.2 Student cannot access teacher dashboard (403)');

            const adminAttempt = await request('/api/teacher/dashboard', { token: adminToken });
            assert(adminAttempt.status === 403, '1.3 Admin cannot access teacher-only dashboard (403)');

            const unlinked = await request('/api/teacher/dashboard', { token: unlinkedTeacherToken });
            assert(unlinked.status === 200, '1.4 Unlinked teacher request returns 200 without crashing');
            assert(unlinked.data.linked === false, '1.5 Unlinked teacher has linked=false');
            assert(unlinked.data.profile === null, '1.6 Unlinked teacher profile is null');

            const linkedT1 = await request('/api/teacher/dashboard', { token: teacher1Token });
            assert(linkedT1.status === 200, '1.7 Linked teacher request returns 200');
            assert(linkedT1.data.linked === true, '1.8 Linked teacher has linked=true');
            assert(linkedT1.data.profile && linkedT1.data.profile.name === 'P43 Teacher One', '1.9 Dashboard profile matches Teacher One');
            assert(Array.isArray(linkedT1.data.assigned_classes), '1.10 assigned_classes is an array');

            const t1ClassNames = linkedT1.data.assigned_classes.map(c => c.name);
            assert(t1ClassNames.includes('P43 Class A'), '1.11 Dashboard includes assigned Class A');
            assert(!t1ClassNames.includes('P43 Class B'), '1.12 Dashboard strictly excludes unassigned Class B');

            const t1SubjectCodes = linkedT1.data.assigned_subjects.map(s => s.code);
            assert(t1SubjectCodes.includes('P43MTH'), '1.13 Dashboard includes assigned Subject A (P43MTH)');
            assert(!t1SubjectCodes.includes('P43SCI'), '1.14 Dashboard strictly excludes unassigned Subject B (P43SCI)');

            assert(linkedT1.data.stats && typeof linkedT1.data.stats.assigned_classes === 'number', '1.15 Dashboard stats has valid assigned_classes count');
            assert(Array.isArray(linkedT1.data.today_timetable), '1.16 today_timetable is an array');
        }

        // ====================================================
        // MODULE 2: Marks Creation Authorization (ClassSubject RBAC)
        // ====================================================
        console.log('\n--- MODULE 2: Marks Creation Authorization (ClassSubject RBAC) ---');
        {
            // Teacher 1 creates marks for assigned Exam A and Student A
            const validMark = await request('/api/marks', {
                method: 'POST',
                token: teacher1Token,
                body: {
                    exam_id: examA._id.toString(),
                    student_id: stuA._id.toString(),
                    marks_obtained: 88,
                    remarks: 'Excellent work'
                }
            });
            assert(validMark.status === 201, '2.1 Teacher 1 creates mark for assigned subject/class (201)');
            assert(validMark.data.marks_obtained === 88, '2.2 Mark record reflects submitted marks');
            createdMarkA = validMark.data;

            // Teacher 1 attempts to create mark for unassigned Exam B (Science in Class B)
            const unassignedExam = await request('/api/marks', {
                method: 'POST',
                token: teacher1Token,
                body: {
                    exam_id: examB._id.toString(),
                    student_id: stuB._id.toString(),
                    marks_obtained: 75
                }
            });
            assert(unassignedExam.status === 403, '2.3 Teacher 1 cannot create mark for unassigned subject/class (403)');

            // Teacher 1 attempts to create mark for Exam A with Student B (student outside Class A)
            const wrongStudent = await request('/api/marks', {
                method: 'POST',
                token: teacher1Token,
                body: {
                    exam_id: examA._id.toString(),
                    student_id: stuB._id.toString(),
                    marks_obtained: 70
                }
            });
            assert(wrongStudent.status === 403, '2.4 Teacher 1 cannot enter mark for student outside the authorized class (403)');

            // Unlinked teacher attempts to create mark
            const unlinkedAttempt = await request('/api/marks', {
                method: 'POST',
                token: unlinkedTeacherToken,
                body: {
                    exam_id: examA._id.toString(),
                    student_id: stuA._id.toString(),
                    marks_obtained: 90
                }
            });
            assert(unlinkedAttempt.status === 403, '2.5 Unlinked teacher cannot create marks (403)');

            // Teacher 2 attempts to create mark for Teacher 1's Exam A
            const t2Attempt = await request('/api/marks', {
                method: 'POST',
                token: teacher2Token,
                body: {
                    exam_id: examA._id.toString(),
                    student_id: stuA._id.toString(),
                    marks_obtained: 80
                }
            });
            assert(t2Attempt.status === 403, '2.6 Teacher 2 cannot create mark for Teacher 1 exam (403)');

            // Admin creates mark for Exam B + Student B (Admin retains full management)
            const adminMark = await request('/api/marks', {
                method: 'POST',
                token: adminToken,
                body: {
                    exam_id: examB._id.toString(),
                    student_id: stuB._id.toString(),
                    marks_obtained: 92
                }
            });
            assert(adminMark.status === 201, '2.7 Admin can create mark for any exam/class (201)');
            createdMarkB = adminMark.data;
        }

        // ====================================================
        // MODULE 3: Marks Update Authorization (ClassSubject RBAC)
        // ====================================================
        console.log('\n--- MODULE 3: Marks Update Authorization (ClassSubject RBAC) ---');
        {
            // Teacher 1 updates their own mark (Mark A)
            const t1Update = await request(`/api/marks/${createdMarkA.id}`, {
                method: 'PUT',
                token: teacher1Token,
                body: { marks_obtained: 95, remarks: 'Updated to 95 after re-check' }
            });
            assert(t1Update.status === 200, '3.1 Teacher 1 can update marks for assigned subject (200)');

            // Verify update in DB
            const updatedA = await Mark.findById(createdMarkA.id);
            assert(updatedA.marks_obtained === 95, '3.2 Marks in DB updated to 95');

            // Teacher 2 attempts to update Teacher 1's mark (Mark A)
            const t2Tamper = await request(`/api/marks/${createdMarkA.id}`, {
                method: 'PUT',
                token: teacher2Token,
                body: { marks_obtained: 50 }
            });
            assert(t2Tamper.status === 403, '3.3 Teacher 2 cannot edit Teacher 1 marks (403 IDOR prevention)');

            // Teacher 1 attempts to update Mark B (Teacher 2 / Admin assignment)
            const t1TamperB = await request(`/api/marks/${createdMarkB.id}`, {
                method: 'PUT',
                token: teacher1Token,
                body: { marks_obtained: 60 }
            });
            assert(t1TamperB.status === 403, '3.4 Teacher 1 cannot edit marks for unassigned exam (403)');

            // Teacher 1 attempts to swap student in Mark A to Student B (outside Class A)
            const studentSwap = await request(`/api/marks/${createdMarkA.id}`, {
                method: 'PUT',
                token: teacher1Token,
                body: { student_id: stuB._id.toString() }
            });
            assert(studentSwap.status === 403, '3.5 Teacher cannot reassign mark to student outside class (403)');

            // Admin updates Mark A
            const adminUpdate = await request(`/api/marks/${createdMarkA.id}`, {
                method: 'PUT',
                token: adminToken,
                body: { remarks: 'Admin verified' }
            });
            assert(adminUpdate.status === 200, '3.6 Admin can update any mark (200)');
        }

        // ====================================================
        // MODULE 4: Attendance Authorization
        // ====================================================
        console.log('\n--- MODULE 4: Attendance Authorization ---');
        {
            const testDate = '2026-05-10';

            // Teacher 1 records attendance for Student A (Class A)
            const validAtt = await request('/api/attendance', {
                method: 'POST',
                token: teacher1Token,
                body: {
                    student_id: stuA._id.toString(),
                    date: testDate,
                    status: 'Present'
                }
            });
            assert(validAtt.status === 201, '4.1 Teacher 1 records attendance for student in assigned class (201)');

            // Teacher 1 attempts to record attendance for Student B (Class B)
            const invalidAtt = await request('/api/attendance', {
                method: 'POST',
                token: teacher1Token,
                body: {
                    student_id: stuB._id.toString(),
                    date: testDate,
                    status: 'Present'
                }
            });
            assert(invalidAtt.status === 403, '4.2 Teacher 1 cannot record attendance for student in unauthorized class (403)');

            // Teacher 1 attempts batch attendance with unauthorized student
            const batchAttempt = await request('/api/attendance/batch', {
                method: 'POST',
                token: teacher1Token,
                body: {
                    date: '2026-05-11',
                    records: [
                        { student_id: stuA._id.toString(), status: 'Present' },
                        { student_id: stuB._id.toString(), status: 'Absent' }
                    ]
                }
            });
            assert(batchAttempt.status === 403, '4.3 Teacher 1 cannot record batch attendance containing unauthorized student (403)');

            // Teacher 2 attempts to update Student A's attendance record
            const t2AttTamper = await request(`/api/attendance/${validAtt.data.id}`, {
                method: 'PUT',
                token: teacher2Token,
                body: { status: 'Absent' }
            });
            assert(t2AttTamper.status === 403, '4.4 Teacher 2 cannot modify attendance for Student A (403)');

            // Teacher 1 updates Student A's attendance record
            const t1AttUpdate = await request(`/api/attendance/${validAtt.data.id}`, {
                method: 'PUT',
                token: teacher1Token,
                body: { status: 'Late' }
            });
            assert(t1AttUpdate.status === 200, '4.5 Teacher 1 can update attendance for student in assigned class (200)');

            // Admin records attendance for Student B
            const adminAtt = await request('/api/attendance', {
                method: 'POST',
                token: adminToken,
                body: {
                    student_id: stuB._id.toString(),
                    date: testDate,
                    status: 'Excused'
                }
            });
            assert(adminAtt.status === 201, '4.6 Admin can record attendance for any student (201)');
        }

        // ====================================================
        // MODULE 5: Timetable Scoping for Teacher
        // ====================================================
        console.log('\n--- MODULE 5: Timetable Scoping for Teacher ---');
        {
            const t1Schedule = await request('/api/timetable?my_timetable=true', { token: teacher1Token });
            assert(t1Schedule.status === 200, '5.1 Teacher 1 can fetch own timetable (200)');
            assert(Array.isArray(t1Schedule.data), '5.2 Timetable result is an array');

            const allBelongToT1 = t1Schedule.data.every(s => s.teacher_id && (s.teacher_id._id === t1._id.toString() || s.teacher_id.name === t1.name));
            assert(allBelongToT1, '5.3 All slots in my_timetable belong to Teacher 1');
        }

    } finally {
        console.log('\n[CLEANUP] Removing P4.3 test fixtures...');
        await Mark.deleteMany({ exam_id: { $in: [examA?._id, examB?._id].filter(Boolean) } });
        await Attendance.deleteMany({ student_id: { $in: [stuA?._id, stuB?._id].filter(Boolean) } });
        await TimetableSlot.deleteMany({ _id: slotA?._id });
        await Exam.deleteMany({ _id: { $in: [examA?._id, examB?._id].filter(Boolean) } });
        await ClassSubject.deleteMany({ _id: { $in: [csA?._id, csB?._id].filter(Boolean) } });
        await Student.deleteMany({ _id: { $in: [stuA?._id, stuB?._id].filter(Boolean) } });
        await Class.deleteMany({ _id: { $in: [clsA?._id, clsB?._id].filter(Boolean) } });
        await Subject.deleteMany({ _id: { $in: [subA?._id, subB?._id].filter(Boolean) } });
        await Term.deleteMany({ _id: term?._id });
        await AcademicYear.deleteMany({ _id: ay?._id });
        await Teacher.deleteMany({ _id: { $in: [t1?._id, t2?._id].filter(Boolean) } });
        await User.deleteMany({ username: /^test_p43_/ });
        await mongoose.disconnect();
        console.log('[CLEANUP] Done.');
    }

    console.log('\n====================================================');
    console.log(`P4.3 RESULTS: ${passed} passed, ${failed} failed`);
    console.log('====================================================');

    process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
});
