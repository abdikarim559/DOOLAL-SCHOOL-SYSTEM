const fs = require('fs');

const appJs = fs.readFileSync('./frontend/js/app.js', 'utf8');
const lines = appJs.split('\n');

const functions = [];
lines.forEach((line, index) => {
    const m = line.match(/^(\s*)(async\s+)?([a-zA-Z0-9_]+)\s*\([^)]*\)\s*\{/);
    if (m && (m[3].includes('Report') || m[3].includes('Search') || m[3].includes('Export') || m[3].includes('Analytics') || m[3].includes('Setting') || m[3].includes('Dashboard') || m[3].includes('Filter'))) {
        functions.push(`Line ${index + 1}: ${m[3]}`);
    }
});

console.log('App.js matching functions:');
console.log(functions.slice(0, 50).join('\n'));
