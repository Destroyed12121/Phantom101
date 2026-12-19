const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = __dirname;
const sourceRoots = ['components', 'discover', 'pages', 'scripts'];
const ignoredDirectories = new Set(['.git', '.kilo', '.kilocode', 'dist', 'node_modules', 'testin']);

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) return [];
    const absolutePath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolutePath) : [absolutePath];
  });
}

const files = [
  ...walk(root).filter((file) => sourceRoots.some((directory) => file.startsWith(path.join(root, directory)))),
  ...['config.js', 'sw.js', 'index.html', 'index2.html', '404.html'].map((file) => path.join(root, file))
];

const failures = [];

for (const file of files.filter((candidate) => path.extname(candidate) === '.js')) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) failures.push(`${path.relative(root, file)}: ${result.stderr.trim()}`);
}

const referencePattern = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
for (const file of files.filter((candidate) => path.extname(candidate) === '.html')) {
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(referencePattern)) {
    const reference = match[1].trim();
    if (!reference || /^(?:#|data:|https?:|mailto:|javascript:|\/\/)/i.test(reference)) continue;

    const cleanReference = reference.split(/[?#]/, 1)[0];
    if (!cleanReference || cleanReference.includes('${')) continue;

    const target = cleanReference.startsWith('/')
      ? path.join(root, cleanReference.slice(1))
      : path.resolve(path.dirname(file), cleanReference);

    if (!fs.existsSync(target)) {
      failures.push(`${path.relative(root, file)}: missing local reference ${reference}`);
    }
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Validation passed: JavaScript parses and local HTML references resolve.');
}
