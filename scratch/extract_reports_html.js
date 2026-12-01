const fs = require('fs');
const html = fs.readFileSync('./frontend/index.html', 'utf8');
const lines = html.split('\n');

let start = -1;
let end = -1;
for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('id="reports-view"')) {
        start = i;
    }
    if (start !== -1 && i > start && lines[i].includes('id="settings-view"')) {
        end = i;
        break;
    }
}

console.log(`reports-view is lines ${start + 1} to ${end + 1}`);
if (start !== -1 && end !== -1) {
    console.log(lines.slice(start, end).join('\n'));
}
