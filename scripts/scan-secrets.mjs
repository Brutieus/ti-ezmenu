import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.wrangler', '.git', 'certs']);
const IGNORE_FILES = new Set(['.dev.vars', 'package-lock.json']);

const SECRET_PATTERNS = [
  { name: 'Resend API Key', regex: /\bre_[A-Za-z0-9_]{20,}\b/ },
  { name: 'Private Key Header', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Google OAuth Secret', regex: /\bGOCSPX-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Cloudflare Turnstile Live Secret', regex: /\b0x4AAAAAAA[A-Za-z0-9_-]{20,}\b/ },
];

let findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else {
      if (IGNORE_FILES.has(entry.name)) continue;
      if (/\.(png|jpg|jpeg|mp4|wgt|p12|ico|woff2?)$/i.test(entry.name)) continue;
      const content = fs.readFileSync(full, 'utf8');
      for (const pat of SECRET_PATTERNS) {
        if (pat.regex.test(content)) {
          findings.push(`${path.relative(ROOT, full)}: matched ${pat.name}`);
        }
      }
    }
  }
}

walk(ROOT);

const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
for (const req of ['.env', '.dev.vars', '.wrangler', '*.p12']) {
  if (!gitignore.includes(req)) {
    findings.push(`.gitignore missing required pattern: ${req}`);
  }
}

if (findings.length > 0) {
  console.error('Secret scan FAILED:\n' + findings.map((f) => '  - ' + f).join('\n'));
  process.exit(1);
}

console.log('Secret scan passed: 0 secrets found and .gitignore verified.');
