const fs = require('fs');
const path = require('path');
const { minify: minifyJS } = require('terser');
const CleanCSS = require('clean-css');
const { minify: minifyHTML } = require('html-minifier-terser');

const root = __dirname;
const dist = path.join(root, 'dist');
const sourceRoots = ['components', 'discover', 'pages', 'scripts', 'styles'];
const rootFiles = ['404.html', 'config.js', 'favicon.svg', 'index.html', 'index2.html', 'LICENSE', 'README.md', 'sw.js'];
// Forks edit config.js on the built branch, and the dashboard parses it, so it ships readable.
const copyAsIs = new Set(['config.js']);
const skipped = /(^|\/)(\.|README\.md$)/;

const terserOptions = { ecma: 2020, compress: { passes: 2 }, mangle: true, format: { comments: false } };
// Level 1 only: level 2 restructuring can reorder rules around @property and @container.
const css = new CleanCSS({ level: { 1: { specialComments: 0 } } });
const htmlOptions = {
  collapseWhitespace: true,
  conservativeCollapse: true,
  removeComments: true,
  removeAttributeQuotes: true,
  removeEmptyAttributes: true,
  removeRedundantAttributes: true,
  removeScriptTypeAttributes: true,
  removeStyleLinkTypeAttributes: true,
  collapseBooleanAttributes: true,
  minifyCSS: { level: 1 },
  minifyJS: terserOptions
};

function collectFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name);
    return entry.isDirectory() ? collectFiles(absolutePath) : [absolutePath];
  });
}

const toRelative = (absolutePath) => path.relative(root, absolutePath).replaceAll('\\', '/');

async function minify(relativePath, source) {
  const extension = path.extname(relativePath).toLowerCase();
  if (extension === '.js') {
    const result = await minifyJS(source, terserOptions);
    if (!result.code) throw new Error('terser returned no output');
    return result.code;
  }
  if (extension === '.css') {
    const result = css.minify(source);
    if (result.errors.length) throw new Error(result.errors.join('; '));
    return result.styles;
  }
  if (extension === '.html') return minifyHTML(source, htmlOptions);
  return null;
}

async function processFile(relativePath) {
  const sourcePath = path.join(root, relativePath);
  const destinationPath = path.join(dist, relativePath);
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });

  const before = fs.statSync(sourcePath).size;
  if (copyAsIs.has(relativePath)) {
    fs.copyFileSync(sourcePath, destinationPath);
    return { before, after: before };
  }
  let output;
  try {
    output = await minify(relativePath, fs.readFileSync(sourcePath, 'utf8'));
  } catch (error) {
    throw new Error(`${relativePath}: ${error.message}`);
  }
  if (output === null) {
    fs.copyFileSync(sourcePath, destinationPath);
    return { before, after: before };
  }
  fs.writeFileSync(destinationPath, output);
  return { before, after: Buffer.byteLength(output) };
}

async function build() {
  const missing = rootFiles.filter((file) => !fs.existsSync(path.join(root, file)));
  if (missing.length) console.warn(`Missing root files (skipped): ${missing.join(', ')}`);

  const files = [...new Set([
    ...rootFiles.filter((file) => !missing.includes(file)),
    ...sourceRoots.flatMap((directory) => collectFiles(path.join(root, directory))).map(toRelative)
  ])].filter((file) => rootFiles.includes(file) || !skipped.test(file)).sort();

  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });

  const results = await Promise.all(files.map(processFile));
  const before = results.reduce((sum, r) => sum + r.before, 0);
  const after = results.reduce((sum, r) => sum + r.after, 0);
  const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
  console.log(`Build complete: ${files.length} files, ${kb(before)} -> ${kb(after)} in dist/.`);
}

build().catch((error) => {
  console.error(`Build failed: ${error.message}`);
  process.exitCode = 1;
});
