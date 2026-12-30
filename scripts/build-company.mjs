import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const VITE_BIN = path.resolve(ROOT_DIR, 'node_modules/vite/bin/vite.js');
const OUT_DIR = path.resolve(ROOT_DIR, 'dist-company');
const COMPANY_UI_CSS = path.resolve(ROOT_DIR, 'src/styles/theme.company.local.css');
const COMPANY_SCORM_CSS = path.resolve(ROOT_DIR, 'src/styles/scorm.company.local.css');

const PORTFOLIO_HEX_PATTERNS = [/#43307a\b/i, /#6d4cc2\b/i, /#fde68a\b/i];
const EXTERNAL_CDN_PATTERN =
  /(?:fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)/i;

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

function validateLocalCssFile(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required local brand stylesheet (${label}): ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (raw.length === 0) {
    throw new Error(`Local brand stylesheet (${label}) is empty: ${filePath}`);
  }
  if (/^(?:---|##\s|```)/m.test(raw)) {
    throw new Error(`Local brand stylesheet (${label}) contains stray markdown lines: ${filePath}`);
  }
  for (const pattern of PORTFOLIO_HEX_PATTERNS) {
    if (pattern.test(raw)) {
      throw new Error(`Local brand stylesheet (${label}) contains portfolio hex ${pattern}.`);
    }
  }
}

function main() {
  if (!fs.existsSync(VITE_BIN)) {
    throw new Error(`Vite CLI not found at ${VITE_BIN}. Run npm install first.`);
  }

  validateLocalCssFile(COMPANY_UI_CSS, 'UI Theme');
  validateLocalCssFile(COMPANY_SCORM_CSS, 'SCORM Override');

  execFileSync(
    process.execPath,
    [VITE_BIN, 'build', '--outDir', OUT_DIR, '--emptyOutDir'],
    {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_EDITION: 'company',
      },
    },
  );

  const builtFiles = collectFiles(OUT_DIR);
  const violations = [];

  // Assert Vite define injected company SCORM CSS custom property tokens into built JS (without logging hexes)
  const scormCssContent = fs.readFileSync(COMPANY_SCORM_CSS, 'utf8');
  const scormCustomProps = [...new Set(scormCssContent.match(/--[a-z0-9-]+/gi) ?? [])];
  if (scormCustomProps.length === 0) {
    violations.push(
      'src/styles/scorm.company.local.css: expected at least one CSS custom property (--token-name)',
    );
  }
  let combinedJs = '';

  for (const rel of builtFiles) {
    const ext = path.extname(rel).toLowerCase();
    if (!['.css', '.html', '.js'].includes(ext)) continue;
    const content = fs.readFileSync(path.join(OUT_DIR, rel), 'utf8');

    if (EXTERNAL_CDN_PATTERN.test(content)) {
      violations.push(`${rel}: detected external CDN reference`);
    }

    if (ext === '.js') {
      combinedJs += `${content}\n`;
    }

    // Reject any https?:// or protocol-relative // inside src= or href= of index.html
    if (rel === 'index.html') {
      const externalAttrMatches =
        content.match(/\b(?:src|href)\s*=\s*["'](?:https?:\/\/|\/\/)[^"']*["']/gi) ?? [];
      for (const attr of externalAttrMatches) {
        violations.push(`${rel}: external src/href attribute forbidden (${attr})`);
      }
    }

    // Check CSS & HTML strictly for zero portfolio hex leaks
    if (ext === '.css' || ext === '.html') {
      for (const pattern of PORTFOLIO_HEX_PATTERNS) {
        if (pattern.test(content)) {
          violations.push(`${rel}: leaked portfolio brand hex ${pattern}`);
        }
      }
    }
  }

  if (scormCustomProps.length > 0 && !scormCustomProps.some((tok) => combinedJs.includes(tok))) {
    violations.push(
      'dist-company JS bundle: missing expected SCORM CSS custom property tokens from src/styles/scorm.company.local.css (check Vite define injection)',
    );
  }

  if (violations.length > 0) {
    throw new Error(`Company build isolation audit failed:\n${violations.join('\n')}`);
  }

  console.log(
    `\n[PASS] Company edition built cleanly to dist-company/ (${builtFiles.length} files, SCORM token injection verified, zero portfolio CSS leaks, zero CDNs).`,
  );
}

main();
