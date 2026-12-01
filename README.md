# DOOLAAL SCHOOL MANAGEMENT SYSTEM

A comprehensive, production-ready School Management System designed for institutional academic administration, attendance tracking, examination grading, teacher assignment scoping, and multi-portal engagement (Admin, Teachers, Students, and Parents).

---

## Architecture Overview

* **Backend**: Node.js, Express.js (REST API, Helmet security headers, rate limiting, centralized error handling, JSON structured logging).
* **Database**: MongoDB with Mongoose ODM (Relational schema integrity, indices, automated singleton settings, strict field sanitization).
* **Security & Auth**: Dual-factor OTP verification with Bcrypt password hashing, JWT authentication (HS256 algorithm enforcement, 1-day expiration), RBAC, IDOR protection, and CSV formula injection escaping.
* **Frontend**: Vanilla ES6 JavaScript, HTML5, and CSS3 Single Page Application (Responsive design, dark/light theme, role-based views, real-time analytics, notifications, and export tools).

---

## Core Portals & Capabilities

1. **Administrator Portal**:
   * Complete student, teacher, and class lifecycle management.
   * School operational settings and configurable grading thresholds (A+, A, B, C, D, Fail).
   * Academic year and term lifecycle activation and scheduling.
   * Institutional analytics dashboard with enrollment, attendance, and exam statistics.
   * CSV report exports (student cards, class performance, attendance, exams) with formula-injection defenses.
   * User account lifecycle, role management, deactivation protection, and parent-student linkage.

2. **Teacher Portal**:
   * Scoped access strictly restricted to assigned classes and subjects.
   * Daily and batch student attendance tracking with status options (Present, Absent, Late, Excused).
   * Exam mark entry and grade computation.
   * Personalized timetable view.

3. **Student Portal**:
   * Personal academic profile and real-time attendance rate tracking.
   * Examination performance, subject marks, and report cards.
   * Daily timetable schedules and institutional notices.

4. **Parent Portal**:
   * Multi-child switching and comprehensive child dashboard.
   * Real-time child attendance summaries, exam marks, and official school notices.
   * Scoped report card downloads.

---

## Quick Start (Development)

### Prerequisites
* Node.js `>= 18.0.0`
* MongoDB instance (local or remote MongoDB Atlas)

### Setup
1. Clone the repository and navigate to the project directory:
   ```bash
   git clone <repo-url>
   cd "SCHOOL SYSTEM"
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure your local `.env`:
   ```bash
   copy .env.example .env
   ```
   Edit `.env` and set `MONGO_URI` and `JWT_SECRET`.
4. Start the application:
   ```bash
   npm start
   ```
   Open `http://localhost:5000` in your web browser.

---

## Production Deployment

Refer to the complete [Production Deployment Guide (DEPLOYMENT.md)](./DEPLOYMENT.md) for step-by-step instructions covering:
* Production MongoDB Atlas configuration.
* Environment variable validation in `NODE_ENV=production`.
* Docker containerization and reverse proxy (Nginx + SSL) setup.
* Health monitoring (`/api/health`) and automated backups.

---

## Automated Test Suites

The project features a comprehensive end-to-end regression test suite covering all modules:

```bash
# Run specific module test suites:
node scratch/pre_p2_6_fixes_test.js   # Admin Auth & Core Security Fixes (38 tests)
node scratch/p2_06_test.js            # User Management & RBAC Suite (59 tests)
node scratch/p3_test.js               # Attendance, Settings & Timetable Suite (34 tests)
node scratch/p42_test.js              # Student Portal & IDOR Suite (65 tests)
node scratch/p43_test.js              # Teacher Portal & Scoping Suite (38 tests)
node scratch/p44_test.js              # In-App Notifications Suite (38 tests)
node scratch/p45_test.js              # Parent Portal Suite (37 tests)
node scratch/p5_test.js               # Advanced Features & Analytics Suite (58 tests)
```
**Total Passing Regression Tests**: 367 tests passed, 0 failures.

---

## License
Proprietary — DOOLAAL School System. All rights reserved.
