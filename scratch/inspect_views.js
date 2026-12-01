const fs = require('fs');

const html = fs.readFileSync('./frontend/index.html', 'utf8');

// Find sections or view ids
const views = [];
const viewMatches = html.matchAll(/id="([^"]+)"/g);
for (const m of viewMatches) {
    if (m[1].includes('view') || m[1].includes('View') || m[1].includes('modal') || m[1].includes('tab') || m[1].includes('section') || m[1].includes('portal') || m[1].includes('dashboard')) {
        views.push(m[1]);
    }
}
console.log('Key HTML IDs:');
console.log(views.join(', '));
