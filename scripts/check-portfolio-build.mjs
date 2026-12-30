import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const COMPANY_UI_CSS = path.resolve(ROOT_DIR, 'src/styles/theme.company.local.css');
const PORTFOLIO_CSS = path.resolve(ROOT_DIR, 'src/styles/theme.portfolio.css');

function extractHexSet(filePath) {
  if (!fs.existsSync(filePath)) return new Set();
  const raw = fs.readFileSync(filePath, 'utf8');
  const matches = raw.match(/#[0-9a-f]{6}\b/gi) ?? [];
  return new Set(matches.map((h) => h.toLowerCase()));
}

function collectFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full).split(path.sep).join('/'));
    }
  }
  return results.sort();
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`Expected dist/ at ${DIST_DIR}. Run vite build first.`);
  }

  const portfolioHexes = extractHexSet(PORTFOLIO_CSS);
  const companyHexes = extractHexSet(COMPANY_UI_CSS);
  const companyOnlyHexes = [...companyHexes].filter(
    (h) => !portfolioHexes.has(h) && h !== '#ffffff',
  );

  if (companyOnlyHexes.length === 0) {
    console.log('[PASS] Portfolio build check skipped local company hex scan (no local theme present).');
    return;
  }

  const builtFiles = collectFiles(DIST_DIR);
  const violations = [];
  for (const rel of builtFiles) {
    const ext = path.extname(rel).toLowerCase();
    if (ext !== '.css' && ext !== '.html' && ext !== '.js') continue;
    const content = fs.readFileSync(path.join(DIST_DIR, rel), 'utf8').toLowerCase();
    for (const hex of companyOnlyHexes) {
      if (content.includes(hex)) {
        violations.push(`${rel}: leaked local company hex ${hex}`);
      }
    }
  }

  if (violations.length > 0) {
    throw new Error(`Portfolio build dual-brand isolation check failed:\n${violations.join('\n')}`);
  }

  console.log(
    `[PASS] Portfolio build verified clean (${builtFiles.length} files, zero local company colour leaks).`,
  );
}

main();
