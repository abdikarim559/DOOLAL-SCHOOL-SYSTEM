const fs = require('fs');

const content = fs.readFileSync('./backend/server.js', 'utf8');
const lines = content.split('\n');

const routes = [];
const routeRegex = /app\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g;
let match;
while ((match = routeRegex.exec(content)) !== null) {
    routes.push({ method: match[1].toUpperCase(), path: match[2] });
}

console.log(`Found ${routes.length} routes:`);
routes.forEach(r => console.log(`${r.method.padEnd(7)} ${r.path}`));
