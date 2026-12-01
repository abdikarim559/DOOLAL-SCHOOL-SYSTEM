const fs = require('fs');

const content = fs.readFileSync('./backend/server.js', 'utf8');
const lines = content.split('\n');

lines.forEach((line, index) => {
    if (line.match(/^app\.(get|post|put|patch|delete)\s*\(\s*['"`]\/api\/(reports|dashboard|search|settings|academic-years|terms|marks|results|attendance)/)) {
        console.log(`Line ${index + 1}: ${line.trim()}`);
    }
});
