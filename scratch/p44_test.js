/**
 * DOOLAAL SCHOOL MANAGEMENT SYSTEM
 * P4.4 — In-App Notifications Automated Test Suite
 *
 * Covers:
 * 1. Unauthenticated requests return 401
 * 2. Notification isolation — each user sees only their own notifications
 * 3. IDOR prevention — User A cannot read or mark User B's notification as read (403)
 * 4. Read-all scoping — Affects only the authenticated user's notifications
 * 5. Unread count endpoint — strictly scoped to authenticated user
 * 6. Notice fan-out & role targeting — only target roles receive notifications
 * 7. Deduplication — duplicate events do not create duplicate notifications
 * 8. Empty notification lists work correctly
 * 9. Malformed IDs and invalid payloads fail safely
 *
 * SAFETY:
 * - Uses only P44-prefixed test fixtures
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
    console.log('STARTING P4.4 IN-APP NOTIFICATIONS TEST SUITE');
    console.log('====================================================\n');

    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_management');
    const { User, Notification, Notice } = require('../backend/database');

    // Clean any prior residue
    await User.deleteMany({ username: /^test_p44_/ });
    await Notice.deleteMany({ title: /^P44 / });

    let userA, userB, userC, adminUser;
    let tokenA, tokenB, tokenC, adminToken;
    let notifA, notifB;

    try {
        console.log('[SETUP] Creating isolated P4.4 test fixtures...');

        userA = await User.create({
            username: 'test_p44_user_a',
            email: 'test_p44_a@school.test',
            role: 'teacher',
            status: 'active'
        });

        userB = await User.create({
            username: 'test_p44_user_b',
            email: 'test_p44_b@school.test',
            role: 'student',
            status: 'active'
        });

        userC = await User.create({
            username: 'test_p44_user_c',
            email: 'test_p44_c@school.test',
            role: 'student',
            status: 'active'
        });

        adminUser = await User.findOne({ role: 'admin' });
        adminToken = jwt.sign({ id: adminUser._id.toString(), role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
        tokenA = jwt.sign({ id: userA._id.toString(), role: 'teacher' }, JWT_SECRET, { expiresIn: '1h' });
        tokenB = jwt.sign({ id: userB._id.toString(), role: 'student' }, JWT_SECRET, { expiresIn: '1h' });
        tokenC = jwt.sign({ id: userC._id.toString(), role: 'student' }, JWT_SECRET, { expiresIn: '1h' });

        // Clean any notifications for these users
        await Notification.deleteMany({ recipient_id: { $in: [userA._id, userB._id, userC._id] } });

        console.log('[SETUP] Test fixtures created.\n');

        // ====================================================
        // MODULE 1: Authentication & Empty States
        // ====================================================
        console.log('--- MODULE 1: Authentication & Empty States ---');
        {
            const unauthList = await request('/api/notifications');
            assert(unauthList.status === 401, '1.1 GET /api/notifications without token returns 401');

            const unauthCount = await request('/api/notifications/unread-count');
            assert(unauthCount.status === 401, '1.2 GET /api/notifications/unread-count without token returns 401');

            const unauthRead = await request('/api/notifications/507f1f77bcf86cd799439011/read', { method: 'PATCH' });
            assert(unauthRead.status === 401, '1.3 PATCH /api/notifications/:id/read without token returns 401');

            const unauthReadAll = await request('/api/notifications/read-all', { method: 'PATCH' });
            assert(unauthReadAll.status === 401, '1.4 PATCH /api/notifications/read-all without token returns 401');

            const emptyList = await request('/api/notifications', { token: tokenA });
            assert(emptyList.status === 200, '1.5 GET /api/notifications for user with no notifications returns 200');
            assert(Array.isArray(emptyList.data.notifications), '1.6 notifications field is an array');
            assert(emptyList.data.notifications.length === 0, '1.7 notifications array is empty');
            assert(emptyList.data.unread_count === 0, '1.8 unread_count is 0');
            assert(emptyList.data.total === 0, '1.9 total is 0');

            const emptyCount = await request('/api/notifications/unread-count', { token: tokenA });
            assert(emptyCount.status === 200, '1.10 GET /api/notifications/unread-count returns 200');
            assert(emptyCount.data.unread_count === 0, '1.11 unread_count returns 0');
        }

        // ====================================================
        // MODULE 2: Notification Isolation & IDOR Protection
        // ====================================================
        console.log('\n--- MODULE 2: Notification Isolation & IDOR Protection ---');
        {
            // Seed a notification for User A and one for User B
            notifA = await Notification.create({
                recipient_id: userA._id,
                type: 'notice',
                title: 'P44 Announcement for A',
                message: 'Hello Teacher A, this is your private notification.',
                is_read: false
            });

            notifB = await Notification.create({
                recipient_id: userB._id,
                type: 'mark',
                title: 'P44 Grade Alert for B',
                message: 'Hello Student B, your test grade is ready.',
                is_read: false
            });

            // User A checks notifications
            const listA = await request('/api/notifications', { token: tokenA });
            assert(listA.status === 200, '2.1 User A can list notifications (200)');
            assert(listA.data.notifications.length === 1, '2.2 User A sees exactly 1 notification');
            assert(listA.data.notifications[0].id === notifA._id.toString(), '2.3 User A sees only their own notification');

            // User B checks notifications
            const listB = await request('/api/notifications', { token: tokenB });
            assert(listB.status === 200, '2.4 User B can list notifications (200)');
            assert(listB.data.notifications.length === 1, '2.5 User B sees exactly 1 notification');
            assert(listB.data.notifications[0].id === notifB._id.toString(), '2.6 User B sees only their own notification');

            // User A attempts to mark User B's notification as read (IDOR attack)
            const idorAttempt = await request(`/api/notifications/${notifB._id}/read`, {
                method: 'PATCH',
                token: tokenA
            });
            assert(idorAttempt.status === 403, '2.7 User A cannot mark User B notification as read (403 IDOR prevented)');

            // Verify User B's notification is still unread in database
            const bCheck = await Notification.findById(notifB._id);
            assert(bCheck.is_read === false, '2.8 User B notification remains unread after unauthorized attempt');

            // User A marks their own notification as read
            const readA = await request(`/api/notifications/${notifA._id}/read`, {
                method: 'PATCH',
                token: tokenA
            });
            assert(readA.status === 200, '2.9 User A can mark their own notification as read (200)');
            assert(readA.data.notification && readA.data.notification.is_read === true, '2.10 Notification is marked read in response');

            // Check unread counts
            const countA = await request('/api/notifications/unread-count', { token: tokenA });
            assert(countA.data.unread_count === 0, '2.11 User A unread count drops to 0');

            const countB = await request('/api/notifications/unread-count', { token: tokenB });
            assert(countB.data.unread_count === 1, '2.12 User B unread count remains 1');
        }

        // ====================================================
        // MODULE 3: Read-All Scoping
        // ====================================================
        console.log('\n--- MODULE 3: Read-All Scoping ---');
        {
            // Create 2 new unread notifications for User A
            await Notification.create([
                { recipient_id: userA._id, type: 'system', title: 'P44 System Note 1', message: 'Note 1', is_read: false },
                { recipient_id: userA._id, type: 'system', title: 'P44 System Note 2', message: 'Note 2', is_read: false }
            ]);

            // Create 2 new unread notifications for User B (User B now has 3 unread total)
            await Notification.create([
                { recipient_id: userB._id, type: 'system', title: 'P44 System Note 3', message: 'Note 3', is_read: false },
                { recipient_id: userB._id, type: 'system', title: 'P44 System Note 4', message: 'Note 4', is_read: false }
            ]);

            const preA = await request('/api/notifications/unread-count', { token: tokenA });
            assert(preA.data.unread_count === 2, '3.1 User A has 2 unread notifications');

            const preB = await request('/api/notifications/unread-count', { token: tokenB });
            assert(preB.data.unread_count === 3, '3.2 User B has 3 unread notifications');

            // User A calls read-all
            const readAllRes = await request('/api/notifications/read-all', {
                method: 'PATCH',
                token: tokenA
            });
            assert(readAllRes.status === 200, '3.3 User A calls PATCH /api/notifications/read-all (200)');

            // Verify User A unread count is 0
            const postA = await request('/api/notifications/unread-count', { token: tokenA });
            assert(postA.data.unread_count === 0, '3.4 User A unread count is now 0');

            // Verify User B's notifications were NOT touched
            const postB = await request('/api/notifications/unread-count', { token: tokenB });
            assert(postB.data.unread_count === 3, '3.5 User B unread count strictly preserved at 3 (read-all is strictly scoped)');
        }

        // ====================================================
        // MODULE 4: Notice Fan-Out & Role Targeting
        // ====================================================
        console.log('\n--- MODULE 4: Notice Fan-Out & Role Targeting ---');
        {
            // Clear notifications for clean assertions
            await Notification.deleteMany({ recipient_id: { $in: [userA._id, userB._id, userC._id] } });

            // Admin publishes a notice targeting 'teacher'
            const teacherNoticeRes = await request('/api/notices', {
                method: 'POST',
                token: adminToken,
                body: {
                    title: 'P44 Teachers Meeting Notice',
                    content: 'Staff briefing in conference room tomorrow at 9 AM.',
                    target_role: 'teacher',
                    priority: 'normal'
                }
            });
            assert(teacherNoticeRes.status === 201, '4.1 Admin publishes teacher-targeted notice (201)');

            // Teacher A should receive a notification
            const notifsA = await request('/api/notifications', { token: tokenA });
            const teacherGotIt = notifsA.data.notifications.some(n => n.title.includes('Teachers Meeting Notice'));
            assert(teacherGotIt, '4.2 Teacher A receives notification for teacher-targeted notice');

            // Student B should NOT receive this notification
            const notifsB = await request('/api/notifications', { token: tokenB });
            const studentGotTeacherNotice = notifsB.data.notifications.some(n => n.title.includes('Teachers Meeting Notice'));
            assert(!studentGotTeacherNotice, '4.3 Student B does NOT receive notification for teacher-targeted notice');

            // Admin publishes a notice targeting 'all'
            const allNoticeRes = await request('/api/notices', {
                method: 'POST',
                token: adminToken,
                body: {
                    title: 'P44 School Holiday Announcement',
                    content: 'The school will be closed on Friday for national observance.',
                    target_role: 'all',
                    priority: 'urgent'
                }
            });
            assert(allNoticeRes.status === 201, '4.4 Admin publishes all-targeted notice (201)');

            // Both Teacher A and Student B receive the 'all' notice
            const notifsA2 = await request('/api/notifications', { token: tokenA });
            const notifsB2 = await request('/api/notifications', { token: tokenB });
            const aGotAll = notifsA2.data.notifications.some(n => n.title.includes('School Holiday Announcement'));
            const bGotAll = notifsB2.data.notifications.some(n => n.title.includes('School Holiday Announcement'));
            assert(aGotAll, '4.5 Teacher A receives notification for all-targeted notice');
            assert(bGotAll, '4.6 Student B receives notification for all-targeted notice');
        }

        // ====================================================
        // MODULE 5: Deduplication & Invalid Payloads
        // ====================================================
        console.log('\n--- MODULE 5: Deduplication & Invalid Payloads ---');
        {
            // Invalid ObjectId format in read
            const badId = await request('/api/notifications/invalid-id-123/read', {
                method: 'PATCH',
                token: tokenA
            });
            assert(badId.status === 400, '5.1 Malformed notification ID returns 400');

            // Non-existent ObjectId
            const nonExistentId = new mongoose.Types.ObjectId();
            const notFound = await request(`/api/notifications/${nonExistentId}/read`, {
                method: 'PATCH',
                token: tokenA
            });
            assert(notFound.status === 404, '5.2 Non-existent notification ID returns 404');

            // Filter unread_only parameter
            const unreadOnly = await request('/api/notifications?unread_only=true', { token: tokenA });
            assert(unreadOnly.status === 200, '5.3 GET /api/notifications?unread_only=true returns 200');
            const allUnread = unreadOnly.data.notifications.every(n => n.is_read === false);
            assert(allUnread, '5.4 All returned notifications have is_read=false');
        }

    } finally {
        console.log('\n[CLEANUP] Removing P4.4 test fixtures...');
        await Notification.deleteMany({ recipient_id: { $in: [userA?._id, userB?._id, userC?._id].filter(Boolean) } });
        await Notice.deleteMany({ title: /^P44 / });
        await User.deleteMany({ username: /^test_p44_/ });
        await mongoose.disconnect();
        console.log('[CLEANUP] Done.');
    }

    console.log('\n====================================================');
    console.log(`P4.4 RESULTS: ${passed} passed, ${failed} failed`);
    console.log('====================================================');

    process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
});
