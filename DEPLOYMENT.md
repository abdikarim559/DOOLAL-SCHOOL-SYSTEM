# DOOLAAL SCHOOL MANAGEMENT SYSTEM
## Production Deployment & Operations Guide (Phase P6)

---

### Table of Contents
1. [Prerequisites](#1-prerequisites)
2. [Environment Variable Configuration](#2-environment-variable-configuration)
3. [Production MongoDB Setup](#3-production-mongodb-setup)
4. [Backend Deployment](#4-backend-deployment)
5. [Frontend Deployment & Architecture](#5-frontend-deployment--architecture)
6. [API URL Configuration](#6-api-url-configuration)
7. [HTTPS, Reverse Proxy & Domain Configuration](#7-https-reverse-proxy--domain-configuration)
8. [Health Checks & System Monitoring](#8-health-checks--system-monitoring)
9. [Backup & Disaster Recovery Procedures](#9-backup--disaster-recovery-procedures)
10. [Troubleshooting & Common Deployment Errors](#10-troubleshooting--common-deployment-errors)

---

### 1. Prerequisites

Before deploying DOOLAAL School Management System to production, ensure you have:

* **Node.js**: Version `>= 18.0.0` (LTS 18.x or 20.x recommended).
* **Package Manager**: `npm` version `>= 9.0.0`.
* **Database**: MongoDB cluster (MongoDB Atlas M0/M10+ or managed self-hosted MongoDB `>= 6.0` with TLS enabled).
* **SMTP Service**: Transactional email provider (SendGrid, Amazon SES, Mailgun, Postmark, or dedicated institutional SMTP).
* **Domain Name & TLS**: Registered domain or subdomain with TLS/SSL certificate (e.g., Let's Encrypt, Cloudflare).
* **Compute Host**: Container PaaS (Render, Railway, Fly.io, AWS App Runner/ECS) OR Linux VPS (Ubuntu 22.04 LTS with PM2 and Nginx).

---

### 2. Environment Variable Configuration

The system enforces centralized configuration validation (`backend/config.js`) on startup.
In `NODE_ENV=production`, the application refuses to boot if any mandatory security parameter is missing or weak.

#### Complete Environment Variable Reference

| Variable Name | Required in Prod? | Type | Default | Description |
|---|---|---|---|---|
| `NODE_ENV` | **Yes** | String | `development` | Set to `production` for production deployments. Activates strict security validations. |
| `PORT` | Optional | Number | `5000` | Port on which the HTTP server listens (automatically supplied by PaaS hosts like Render/Railway/Heroku). |
| `HOST` | Optional | String | `0.0.0.0` | IP interface to bind to (`0.0.0.0` binds to all network interfaces). |
| `MONGO_URI` | **Yes** | String | — | Secure MongoDB connection string (`mongodb+srv://...` or `mongodb://...`). |
| `JWT_SECRET` | **Yes** | String | — | Cryptographically random secret key (minimum 32 characters required in production). Rejects known weak strings. |
| `FRONTEND_ORIGIN` | **Yes** | String | — | Comma-separated list of approved frontend origins (e.g. `https://school.example.com`). Rejects wildcard `*`. |
| `SMTP_HOST` | **Yes** | String | — | Outgoing SMTP mail server hostname (e.g., `smtp.sendgrid.net`). |
| `SMTP_PORT` | Optional | Number | `587` | SMTP port (`587` for STARTTLS, `465` for SSL/TLS). |
| `SMTP_SECURE` | Optional | Boolean | `false` | Set `true` if connecting to port `465`; `false` for port `587`. |
| `SMTP_USER` | **Yes** | String | — | SMTP authentication username / API key identifier. |
| `SMTP_PASS` | **Yes** | String | — | SMTP authentication password / API key secret. |
| `SMTP_FROM` | **Yes** | String | — | Sender display header with valid email (e.g., `"DOOLAAL SCHOOL" <noreply@school.com>`). |
| `ADMIN_INIT_PASSWORD` | Recommended | String | — | Initial password for the default `admin` account on first database bootstrap. |
| `LOG_LEVEL` | Optional | String | `info` | Logging verbosity level (`error`, `warn`, `info`, `debug`). |

> **SECURITY NOTE**: Never commit `.env` to version control. The repository includes `.gitignore` that prevents `.env` files from ever being tracked. Generate strong JWT secrets using:
> ```bash
> node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
> ```

---

### 3. Production MongoDB Setup

DOOLAAL School Management System requires MongoDB. For production environments, **MongoDB Atlas** is the recommended cloud-hosted managed provider.

#### Step 3.1: Create MongoDB Atlas Cluster
1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Create a new cluster (Shared M0 for small instances or Dedicated M10+ for standard production).
3. Select a cloud region closest to your server deployment.

#### Step 3.2: Configure Database User Access
1. Under **Database Access**, create a dedicated database user (e.g. `doolaal_app`).
2. Generate a secure, high-entropy password (avoid special characters that require URL-encoding, or encode them properly).
3. Assign the user built-in role: `readWrite` on database `school_management`.

#### Step 3.3: Network Access & IP Whitelisting
1. Under **Network Access**, add an IP Access List entry.
2. For PaaS hosts with dynamic IPs (Render, Railway), allow access from anywhere (`0.0.0.0/0`) and rely on strong TLS credentials, OR configure static egress IPs / VPC peering if available on your plan.
3. For dedicated VPS deployments, whitelist the static public IP of your VPS.

#### Step 3.4: Connection String URI
Obtain the driver connection string:
```
mongodb+srv://<db_user>:<db_pass>@cluster0.example.mongodb.net/school_management?retryWrites=true&w=majority
```
Place this value in your production host environment variables as `MONGO_URI`.

---

### 4. Backend Deployment

The application entry point is `backend/server.js`, and the start script in `package.json` is `npm start`.

#### Option A: Docker Deployment (Recommended for Containers / PaaS)
A production-ready [Dockerfile](file:///c:/Users/Abdikhaliq/OneDrive/Desktop/Abdikarim/SCHOOL%20SYSTEM/Dockerfile) and [.dockerignore](file:///c:/Users/Abdikhaliq/OneDrive/Desktop/Abdikarim/SCHOOL%20SYSTEM/.dockerignore) are provided.

1. Build container image:
   ```bash
   docker build -t doolaal-school:latest .
   ```
2. Run container with environment configuration:
   ```bash
   docker run -d \
     --name doolaal-app \
     -p 5000:5000 \
     --env-file .env \
     --restart unless-stopped \
     doolaal-school:latest
   ```

#### Option B: Linux VPS Deployment (Ubuntu 22.04 LTS + PM2)
1. **System packages**:
   ```bash
   sudo apt update && sudo apt install -y nodejs npm git
   sudo npm install -g pm2
   ```
2. **Clone codebase & install production dependencies**:
   ```bash
   git clone <repo_url> /var/www/doolaal-school
   cd /var/www/doolaal-school
   npm ci --omit=dev
   ```
3. **Configure production environment**:
   ```bash
   cp .env.example .env
   nano .env # Populate genuine production values
   chmod 600 .env
   ```
4. **Launch with PM2**:
   ```bash
   pm2 start backend/server.js --name "doolaal-school" -i max
   pm2 save
   pm2 startup
   ```

---

### 5. Frontend Deployment & Architecture

The DOOLAAL frontend is built with vanilla HTML5, CSS3, and modern ES6 JavaScript.

#### Architecture Model: Unified Monolith (Default & Recommended)
Express directly serves the static frontend assets from `../frontend` via:
```javascript
app.use(express.static(path.join(__dirname, '../frontend')));
```
And includes an SPA fallback:
```javascript
app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || (req.accepts('json') && !req.accepts('html'))) {
        return next();
    }
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});
```

* **Advantage**: Zero CORS friction, single container/process, unified TLS termination, and instantaneous deployment.
* **Navigation**: Single Page Application with dynamic role-scoped tab routing (`data-target`) and modal views.

#### Decoupled Model (Optional Static Host)
If the frontend is hosted on Cloudflare Pages, Netlify, or Vercel:
1. Update `frontend/js/app.js`: Set `const API_URL = 'https://api.school.example.com/api';`.
2. Configure `FRONTEND_ORIGIN=https://school.example.com` on the backend server.
3. Ensure all CORS preflight requests (`OPTIONS`) pass through to the backend.

---

### 6. API URL Configuration

* **Unified Deployment (Same Origin)**:
  `const API_URL = '/api';` (default in `frontend/js/app.js`). All requests automatically target the origin domain.
* **Decoupled Deployment (Cross Origin)**:
  Specify the full HTTPS protocol and domain name of the backend API without trailing slash.

---

### 7. HTTPS, Reverse Proxy & Domain Configuration

Production web applications must enforce HTTPS for all data in transit to protect JWT tokens, user passwords, and student/parent records.

#### Nginx Reverse Proxy Configuration Example (`/etc/nginx/sites-available/doolaal.conf`)
```nginx
server {
    listen 80;
    server_name school.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name school.example.com;

    ssl_certificate /etc/letsencrypt/live/school.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/school.example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 10M;
    }
}
```

---

### 8. Health Checks & System Monitoring

#### Health Endpoint: `GET /api/health`
The system provides a production-safe liveness and connectivity endpoint:
* **Healthy (HTTP 200)**:
  ```json
  { "status": "ok", "database": "connected" }
  ```
* **Unhealthy (HTTP 503)**:
  ```json
  { "status": "error", "database": "disconnected" }
  ```
* **Security**: Never leaks database URIs, passwords, server paths, or stack traces.

#### Monitoring Setup
* Configure uptime monitoring (e.g., UptimeRobot, Pingdom, or BetterUptime) to poll `https://school.example.com/api/health` every 60 seconds.
* Monitor standard container logs (JSON formatted):
  ```bash
  pm2 logs doolaal-school
  # OR with docker:
  docker logs -f doolaal-app
  ```

---

### 9. Backup & Disaster Recovery Procedures

To preserve school academic and operational data:

#### Automated Daily MongoDB Atlas Backups
1. Enable **Cloud Backups** in MongoDB Atlas cluster settings.
2. Configure retention policy (e.g., 7 days of daily snapshots, 4 weeks of weekly snapshots).
3. Test point-in-time restore in a sandbox cluster quarterly.

#### Manual Database Backup via `mongodump`
Execute from a secure administrative machine with database network access:
```bash
mongodump --uri="mongodb+srv://<backup_user>:<pass>@cluster0.example.mongodb.net/school_management" \
  --out="/secure/backups/doolaal_backup_$(date +%Y%m%d_%H%M%S)" \
  --gzip
```

#### Restoration via `mongorestore`
```bash
mongorestore --uri="mongodb+srv://<restore_user>:<pass>@cluster0.example.mongodb.net/school_management" \
  --drop \
  --gzip \
  /secure/backups/doolaal_backup_<timestamp>/school_management
```
> **CAUTION**: `--drop` overwrites existing collections in the target database. Never run restore against production without taking a fresh pre-restore backup first.

---

### 10. Troubleshooting & Common Deployment Errors

| Issue / Error | Likely Cause | Solution |
|---|---|---|
| `[CONFIG ERROR] Configuration validation failed` | Missing or invalid required environment variables in `.env`. | Verify all required variables in table 2 are present. Check `JWT_SECRET` length (>= 32 chars) and `FRONTEND_ORIGIN` format. |
| `CORS request blocked by security policy` | `FRONTEND_ORIGIN` does not match the browser URL origin. | Update `FRONTEND_ORIGIN` in `.env` to match the exact protocol and domain (e.g. `https://school.example.com`). |
| `MongooseServerSelectionError: connect ECONNREFUSED` | MongoDB is unreachable or IP is not whitelisted. | Verify MongoDB service is running. In Atlas, verify Network Access IP Access List includes the deployment host IP. |
| `JWT signature verification failed / invalid algorithm` | Token algorithm mismatch or corrupt key. | Server enforces `HS256`. Ensure all tokens are signed with the configured `JWT_SECRET`. |
| `Rate limit exceeded (HTTP 429)` | OTP or API rate limits reached for IP/account. | Standard API rate limit is 1000 req/15min; OTP endpoints permit 5 sends / 10 verifications per 15 minutes. Wait 15 minutes or adjust thresholds in `server.js` if necessary. |
| `Nodemailer / SMTP authentication error` | Incorrect SMTP credentials or port mismatch. | Verify `SMTP_USER`, `SMTP_PASS`, and set `SMTP_PORT=587` with `SMTP_SECURE=false`, or `SMTP_PORT=465` with `SMTP_SECURE=true`. |
