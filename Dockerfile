# ==============================================================================
# DOOLAAL SCHOOL MANAGEMENT SYSTEM — Production Dockerfile
# ==============================================================================
FROM node:18-alpine

WORKDIR /usr/src/app

# Set default production environment
ENV NODE_ENV=production
ENV PORT=5000
ENV HOST=0.0.0.0

# Copy package manifests first for efficient layer caching
COPY package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev

# Copy application source code
COPY backend/ ./backend/
COPY frontend/ ./frontend/

# Expose application port
EXPOSE 5000

# Built-in container health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:5000/api/health || exit 1

# Start application server
CMD ["node", "backend/server.js"]
