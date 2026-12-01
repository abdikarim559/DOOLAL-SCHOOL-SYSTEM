const fs = require('fs');
const content = fs.readFileSync('./backend/server.js', 'utf8');
const lines = content.split('\n');

lines.forEach((line, index) => {
    if (line.includes('calculateGrade') || line.includes('calculatePercentage')) {
        console.log(`Line ${index + 1}: ${line.trim()}`);
    }
});
