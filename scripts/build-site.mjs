// Copies the files the public site needs into _site/, and fails if a page or service worker
// refers to a local file that was left out. Usage: node scripts/build-site.mjs [output folder]
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const OUT = process.argv[2] || '_site';

// Everything else in the repo (old copies, notes, tests, tooling) stays off the site.
const PUBLIC = [':(glob)*.html', 'favicon.svg', 'manifest.webmanifest', 'sw.js',
    'css', 'icons', 'js', 'models', 'examples', ':(exclude,glob)**/*.test.js', ':(exclude,glob)**/*.md'];

if (existsSync(OUT)) throw new Error(`${OUT} already exists; remove it first`);

const files = execFileSync('git', ['ls-files', '-z', '--', ...PUBLIC], { encoding: 'utf8' }).split('\0').filter(Boolean);
for (const file of files) {
    mkdirSync(dirname(join(OUT, file)), { recursive: true });
    cpSync(file, join(OUT, file));
}

const REFERENCE = {
    html: /(?:src|href)="([^"]+)"/g,
    webmanifest: /"(?:src|start_url|url)":\s*"([^"]+)"/g,
    sw: /'(\.\.?\/[^'$]*)'/g          // the precache lists
};
const missing = [];
for (const file of files) {
    const pattern = file.endsWith('sw.js') ? REFERENCE.sw : REFERENCE[file.split('.').pop()];
    if (!pattern) continue;
    for (const [, reference] of readFileSync(file, 'utf8').matchAll(pattern)) {
        const path = reference.split(/[?#]/)[0];
        if (!path || /^([a-z]+:|\/\/)/i.test(path) || path.includes('${')) continue;
        let target = join(OUT, normalize(join(dirname(file), path)));
        if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
        if (!existsSync(target)) missing.push(`${file} -> ${reference}`);
    }
}
if (missing.length) {
    console.error(`Missing from the site:\n${missing.join('\n')}`);
    process.exit(1);
}
console.log(`${files.length} files copied to ${OUT}`);
