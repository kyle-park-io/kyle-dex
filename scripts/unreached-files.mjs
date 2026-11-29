// Lists every file under packages/{frontend,backend}/src that no import
// reaches from the entry points, one per line with the reason, and exits 1
// if there is one. --verbose also prints the roots and the globs on stderr.
//   node scripts/unreached-files.mjs [--verbose]
//
// Roots per package:
//   frontend  src/index.tsx (index.html's <script src="/src/index.tsx">)
//   backend   src/main.ts (nest build, dist/main.js in script/server)
//   both      every .d.ts that tsconfig "include": ["src"] brings in,
//             every test file the runners pick up (frontend
//             __tests__/*.test.*, backend src/**/*.spec.ts and
//             test/*.e2e-spec.ts) and every file that a build config,
//             test or script names by path (src/x, dist/x.js, ../src/x)
// Edges: static import/export from, side-effect import, dynamic import(),
// require(), new URL('...', import.meta.url), CSS @import and url().
// Specifiers resolve relative to the file, then against the package root
// (backend tsconfig baseUrl "./"). Globs (tailwind content) are printed
// but do not count, because they scan for class names, not imports.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('--verbose');
const log = (line) => {
  if (verbose) console.error(line);
};
const exts = [
  '',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.css',
  '.json',
];
const files = (dir) =>
  !fs.existsSync(dir)
    ? []
    : fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        if (e.name === 'node_modules' || e.name === 'dist') return [];
        return e.isDirectory() ? files(p) : [p];
      });
const isFile = (p) => fs.existsSync(p) && fs.statSync(p).isFile();
function resolveSpec(from, spec, pkgRoot) {
  const bases = spec.startsWith('.')
    ? [path.resolve(path.dirname(from), spec)]
    : spec.startsWith('/')
      ? [path.join(pkgRoot, spec)]
      : [path.join(pkgRoot, spec)];
  for (const base of bases) {
    for (const c of [
      ...exts.map((e) => base + e),
      ...['index.ts', 'index.tsx', 'index.js'].map((i) => path.join(base, i)),
    ]) {
      if (isFile(c)) return c;
    }
  }
  return null;
}
const EDGE = [
  /(?:import|export)\s[^'"`;]*?\sfrom\s*['"]([^'"]+)['"]/g,
  /import\s*['"]([^'"]+)['"]/g,
  /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g,
  /@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g,
  /url\(\s*['"]?([^'")]+)['"]?\s*\)/g,
];

const report = { unreached: [], unresolvedTemplates: [], globs: [] };
for (const pkg of ['frontend', 'backend']) {
  const root = path.join(repo, 'packages', pkg);
  const src = path.join(root, 'src');
  const all = files(src);
  const roots = new Map(); // file -> why it is a root
  const add = (f, why) => {
    if (!roots.has(f)) roots.set(f, why);
  };
  add(path.join(src, pkg === 'frontend' ? 'index.tsx' : 'main.ts'), 'entry');
  const tests =
    pkg === 'frontend'
      ? files(path.join(root, '__tests__')).filter((f) => /\.test\./.test(f))
      : [
          ...all.filter((f) => f.endsWith('.spec.ts')),
          ...files(path.join(root, 'test')).filter((f) =>
            f.endsWith('.e2e-spec.ts'),
          ),
        ];
  for (const t of tests) add(t, 'test runner picks it up');
  // tsconfig "include": ["src"] brings in every .d.ts there (ambient types
  // such as vite/client's import.meta.env), without an import.
  for (const f of all.filter((f) => f.endsWith('.d.ts')))
    add(f, 'tsconfig include (ambient types)');

  // Build configs, scripts and tests that may name a src file by path.
  const namers = [
    ...tests,
    ...files(path.join(repo, 'script')),
    ...files(path.join(repo, 'scripts')),
    ...files(path.join(repo, '.husky')),
    ...['dev.sh', 'init.sh', 'git.sh', 'package.json', 'lerna.json'].map((f) =>
      path.join(repo, f),
    ),
    ...fs
      .readdirSync(root)
      .map((f) => path.join(root, f))
      .filter((f) => isFile(f)),
    ...files(path.join(root, 'scripts')),
    ...files(path.join(root, 'production')),
    ...files(path.join(root, 'test')).filter((f) => f.endsWith('.json')),
  ].filter(isFile);
  for (const n of namers) {
    const text = fs.readFileSync(n, 'utf8');
    for (const f of all) {
      const rel = path.relative(src, f).replace(/\.(tsx?|jsx?)$/, '');
      const needles = [
        `src/${path.relative(src, f)}`,
        `src/${rel}'`,
        `src/${rel}"`,
        `dist/${rel}.js`,
        `dist/${rel}'`,
        `dist/${rel}"`,
        `dist/${rel})`,
      ];
      if (needles.some((s) => text.includes(s)))
        add(f, `named in ${path.relative(repo, n)}`);
    }
    for (const m of text.matchAll(/['"`]([^'"`\n]*\*[^'"`\n]*)['"`]/g)) {
      if (/src\//.test(m[1]))
        report.globs.push(`${path.relative(repo, n)}: ${m[1]}`);
    }
    for (const m of text.matchAll(/`([^`]*src\/[^`]*\$\{[^`]*)`/g))
      report.unresolvedTemplates.push(`${path.relative(repo, n)}: ${m[1]}`);
  }

  // Walk the imports.
  const seen = new Map(); // file -> the file that first reached it
  const stack = [...roots.keys()].map((f) => [f, null]);
  while (stack.length) {
    const [f, by] = stack.pop();
    if (seen.has(f)) continue;
    seen.set(f, by);
    if (!/\.(tsx?|jsx?|mjs|cjs|css)$/.test(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const re of EDGE) {
      for (const m of text.matchAll(re)) {
        const spec = m[1];
        if (/^(https?:|data:|#)/.test(spec)) continue;
        const r = resolveSpec(f, spec, root);
        if (r !== null) stack.push([r, f]);
      }
    }
  }
  for (const f of all.sort()) {
    if (seen.has(f)) continue;
    // Who imports it, if anyone: an unreached file imported only by other
    // unreached files.
    const importers = all.filter((g) => {
      if (g === f || !/\.(tsx?|jsx?|css)$/.test(g)) return false;
      const text = fs.readFileSync(g, 'utf8');
      return EDGE.some((re) =>
        [...text.matchAll(re)].some((m) => resolveSpec(g, m[1], root) === f),
      );
    });
    report.unreached.push({
      file: path.relative(repo, f),
      reason:
        importers.length === 0
          ? 'no file imports it'
          : `imported only by unreached ${importers
              .map((g) => path.relative(src, g))
              .join(', ')}`,
    });
  }
  log(
    `${pkg}: ${all.length} files under src, ${[...seen.keys()].filter((f) => f.startsWith(src)).length} reached, roots ${roots.size}`,
  );
  for (const [f, why] of roots)
    if (why !== 'entry') log(`  root ${path.relative(repo, f)}: ${why}`);
}
for (const u of report.unreached) console.log(`${u.file}\t${u.reason}`);
for (const g of [...new Set(report.globs)]) log(`glob (not counted) ${g}`);
for (const t of [...new Set(report.unresolvedTemplates)])
  log(`template path (check by hand) ${t}`);
process.exitCode = report.unreached.length === 0 ? 0 : 1;
