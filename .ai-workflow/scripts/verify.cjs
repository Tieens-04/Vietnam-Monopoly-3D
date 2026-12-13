#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const CANONICAL_STATUSES = ['Todo', 'Working', 'Blocked', 'Ready for Review', 'Done'];
const STATUS_PRIORITY = new Map([
  ['Blocked', 0],
  ['Ready for Review', 1],
  ['Working', 2],
  ['Todo', 3],
  ['Done', 4],
]);

const AUDIT_SCOPES = new Set([
  'all',
  'full',
  'game',
  'three',
  'server',
  'ui',
  'voice',
  'e2e',
  'infra',
  'scripts',
  'docs',
]);
const AUDIT_MODES = new Set(['all', 'bugs', 'optimize']);

const ADVISORY_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.cjs',
  '.mjs',
  '.yml',
  '.yaml',
  '.json',
]);

const RUNTIME_AUDIT_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

function normalizeSlashes(filePath) {
  return String(filePath || '').replace(/\\/g, '/');
}

function unquoteGitPath(raw) {
  const trimmed = String(raw || '').trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return trimmed;
}

function isAuditRuntimeArtifact(file) {
  const norm = normalizeSlashes(file);
  if (norm === '.ai-workflow/AUDIT_BOARD.md') return true;
  if (norm.startsWith('.ai-workflow/audit/runs/') && norm !== '.ai-workflow/audit/runs/.gitkeep') {
    return true;
  }
  return false;
}

function validateBranchName(branch) {
  const name = (branch || '').trim();
  if (!name || name === 'HEAD') {
    return {
      ok: false,
      reason: 'Detached or empty HEAD; expected <type>/audit-<id>-<slug>',
    };
  }
  if (name === 'main' || name === 'master') {
    return {
      ok: false,
      reason: `On default branch "${name}"; create an audit branch from main first`,
    };
  }
  if (name.startsWith('codex/') || name.startsWith('feature/')) {
    return {
      ok: false,
      reason: `Forbidden prefix on "${name}"; workflow allows fix/, bugfix/, feat/, perf/, refactor/, chore/, docs/`,
    };
  }
  if (!/^(fix|bugfix|feat|perf|refactor|chore|docs)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    return {
      ok: false,
      reason: `Branch "${name}" must match ^(fix|bugfix|feat|perf|refactor|chore|docs)/<lowercase-slug>$`,
    };
  }
  return { ok: true, reason: null };
}

function parseGitStatusPorcelain(porcelainOutput) {
  const modified = [];
  const deleted = [];
  const untracked = [];

  for (const rawLine of (porcelainOutput || '').split(/\r?\n/)) {
    if (!rawLine || rawLine.length < 4) continue;
    const status = rawLine.slice(0, 2);
    let target = rawLine.slice(3);

    if (status === '??') {
      const file = normalizeSlashes(unquoteGitPath(target));
      if (!isAuditRuntimeArtifact(file)) {
        untracked.push(file);
      }
      continue;
    }

    if (target.includes(' -> ')) {
      target = target.split(' -> ').pop();
    }
    const file = normalizeSlashes(unquoteGitPath(target));
    if (isAuditRuntimeArtifact(file)) continue;

    if (status.includes('D')) {
      deleted.push(file);
    } else {
      modified.push(file);
    }
  }

  return {
    modified,
    deleted,
    untracked,
    liveFiles: [...modified, ...untracked],
  };
}

function isInfraFile(file) {
  return (
    file === 'Dockerfile' ||
    file === '.dockerignore' ||
    file === 'render.yaml' ||
    file === 'vite.config.ts' ||
    file === 'tsconfig.json' ||
    file === 'package.json' ||
    file === 'package-lock.json' ||
    file === '.env.example' ||
    file === 'public/sw.js' ||
    file === 'public/manifest.webmanifest'
  );
}

function isVoiceFile(file) {
  return /(?:voiceMeshClient|VoiceControlBar|online-voice-webrtc|online-chat-voice)/i.test(file);
}

function isThreeAudioFile(file) {
  return (
    file.startsWith('src/three/') ||
    file.startsWith('src/audio/') ||
    file === 'src/game/graphicsQuality.ts' ||
    file === 'src/game/graphicsQuality.test.ts' ||
    file === 'src/components/MonopolyCanvas.tsx' ||
    file === 'src/components/PlayerAvatar3D.tsx' ||
    file === 'src/components/ShopCosmeticPreview3D.tsx' ||
    file === 'src/components/GraphicsQualityPicker.tsx' ||
    file === 'src/components/EmoteAndTaunt3D.tsx' ||
    file.startsWith('public/assets/models/') ||
    file.startsWith('scripts/blender/')
  );
}

function isUiHooksUtilsFile(file) {
  return (
    file.startsWith('src/components/') ||
    file.startsWith('src/hooks/') ||
    file.startsWith('src/utils/') ||
    file === 'src/App.tsx' ||
    file === 'src/main.tsx' ||
    file === 'src/index.css' ||
    file === 'index.html'
  );
}

function classifyScopes(liveFiles, deletedFiles = []) {
  const all = [...liveFiles, ...deletedFiles].map(normalizeSlashes);
  return {
    touchesGame: all.some((f) => f.startsWith('src/game/')),
    touchesThree: all.some(isThreeAudioFile),
    touchesServer: all.some((f) => f.startsWith('src/server/') || f === 'server.ts'),
    touchesUI: all.some(isUiHooksUtilsFile),
    touchesVoice: all.some(isVoiceFile),
    touchesE2E: all.some((f) => f.startsWith('e2e/') || f === 'playwright.config.ts'),
    touchesScripts: all.some((f) => f.startsWith('scripts/')),
    touchesInfra: all.some(isInfraFile),
    touchesDocs: all.some((f) => f.startsWith('docs/') || f === 'README.md'),
  };
}

function isTestFile(file) {
  return (
    file.includes('/__tests__/') ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file) ||
    file.startsWith('e2e/')
  );
}

function isClientRuntimeSource(file) {
  if (isTestFile(file)) return false;
  if (file.startsWith('src/server/') || file === 'server.ts') return false;
  return file.startsWith('src/') && RUNTIME_AUDIT_EXT.has(path.posix.extname(file).toLowerCase());
}

function isAnyRuntimeSource(file) {
  if (isTestFile(file)) return false;
  return file.startsWith('src/') && RUNTIME_AUDIT_EXT.has(path.posix.extname(file).toLowerCase());
}

const SECRET_PATTERNS = [
  { name: 'Private key header', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'GitHub token', regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: 'Google/Gemini API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'OpenAI/API sk- token', regex: /\bsk-(?:proj-)?[A-Za-z0-9]{32,}\b/ },
];

const MONGO_CRED_REGEX = /\bmongodb(?:\+srv)?:\/\/[^/\s'":]+:[^@\s'"]+@/;

function isPlaceholderMongoLine(text) {
  return /user:pass@|<user>|<password>|example|placeholder|dummy|localhost/i.test(text);
}

function scanCleanliness({ liveFiles, addedLinesByFile }) {
  const issues = [];

  for (const rawFile of liveFiles) {
    const file = normalizeSlashes(rawFile);
    const base = path.posix.basename(file);
    if ((base === '.env' || base.startsWith('.env.')) && !base.endsWith('.example')) {
      issues.push(`${file}: real .env* file must never be tracked or left unignored`);
    }
    if (base.endsWith('.log')) {
      issues.push(`${file}: unexpected *.log artifact in working tree`);
    }
  }

  for (const [rawFile, lines] of addedLinesByFile.entries()) {
    const file = normalizeSlashes(rawFile);
    const base = path.posix.basename(file);
    const isExample = base.endsWith('.example');
    const testFile = isTestFile(file);

    for (const { line, text } of lines) {
      if (/\bdebugger\s*;?/.test(text) && !testFile) {
        issues.push(`${file}:${line}: leftover debugger statement`);
      }

      if (isClientRuntimeSource(file) && /\bconsole\.log\s*\(/.test(text)) {
        issues.push(`${file}:${line}: added console.log in client/game/3D runtime source`);
      }

      if (testFile) {
        const focusMatch = /\b((?:describe|it|test)\.(?:only|skip))\b/.exec(text);
        if (focusMatch) {
          issues.push(`${file}:${line}: accidental ${focusMatch[1]} in test file`);
        }
      }

      if (!isExample) {
        for (const pattern of SECRET_PATTERNS) {
          if (pattern.regex.test(text)) {
            issues.push(`${file}:${line}: potential secret detected (${pattern.name})`);
          }
        }
        if (!testFile && MONGO_CRED_REGEX.test(text) && !isPlaceholderMongoLine(text)) {
          issues.push(`${file}:${line}: potential secret detected (MongoDB credential URI)`);
        }
      }
    }
  }

  return issues;
}

function readSyncOptional(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function runGit(repoRoot, args) {
  return spawnSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

function walkRepoFiles(repoRoot, dir = repoRoot, acc = []) {
  const skip = new Set([
    'node_modules',
    '.git',
    'dist',
    'build',
    'coverage',
    'test-results',
    'playwright-report',
    '.data',
    'graphify-out',
  ]);
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkRepoFiles(repoRoot, full, acc);
    } else if (entry.isFile()) {
      acc.push(normalizeSlashes(path.relative(repoRoot, full)));
    }
  }
  return acc;
}

function listTrackedFiles(repoRoot) {
  const hasGitDir = fs.existsSync(path.join(repoRoot, '.git'));
  if (hasGitDir) {
    const res = runGit(repoRoot, ['ls-files']);
    if (res.status === 0) {
      return (res.stdout || '')
        .split(/\r?\n/)
        .map((line) => normalizeSlashes(unquoteGitPath(line)))
        .filter(Boolean);
    }
  }
  return walkRepoFiles(repoRoot);
}

function checkSecurityBaselines(repoRoot) {
  const tracked = listTrackedFiles(repoRoot);
  const checks = [];

  // 1. No tracked .env* secrets
  const badEnv = tracked.filter((f) => {
    const base = path.posix.basename(f);
    return (base === '.env' || base.startsWith('.env.')) && !base.endsWith('.example');
  });
  checks.push({
    name: 'No tracked .env* secrets',
    status: badEnv.length === 0 ? 'PASS' : 'FAIL',
    detail: badEnv.length === 0 ? '0 tracked .env* files' : `Tracked secrets: ${badEnv.join(', ')}`,
  });

  // 2. Audit run artifacts gitignored
  const gitignoreText = readSyncOptional(path.join(repoRoot, '.gitignore'));
  const hasRunsIgnore = gitignoreText.includes('.ai-workflow/audit/runs/*');
  const hasBoardIgnore = gitignoreText.includes('.ai-workflow/AUDIT_BOARD.md');
  checks.push({
    name: 'Audit run artifacts gitignored',
    status: hasRunsIgnore && hasBoardIgnore ? 'PASS' : 'FAIL',
    detail:
      hasRunsIgnore && hasBoardIgnore
        ? '.ai-workflow/audit/runs/* & AUDIT_BOARD.md matched .gitignore'
        : '.gitignore missing .ai-workflow/audit/runs/* or .ai-workflow/AUDIT_BOARD.md',
  });

  // 3. TS strict mode & dual build scripts
  const tsconfigText = readSyncOptional(path.join(repoRoot, 'tsconfig.json'));
  const pkgText = readSyncOptional(path.join(repoRoot, 'package.json'));
  let strictOk = false;
  let buildScriptsOk = false;
  try {
    const tsJson = JSON.parse(tsconfigText || '{}');
    strictOk = tsJson.compilerOptions && tsJson.compilerOptions.strict === true;
  } catch {
    strictOk = /"strict"\s*:\s*true/.test(tsconfigText);
  }
  try {
    const pkgJson = JSON.parse(pkgText || '{}');
    buildScriptsOk = Boolean(
      pkgJson.scripts?.['build:client'] &&
        pkgJson.scripts?.['build:server'] &&
        pkgJson.engines?.node
    );
  } catch {
    buildScriptsOk = false;
  }
  checks.push({
    name: 'TS strict mode & dual build scripts',
    status: strictOk && buildScriptsOk ? 'PASS' : 'FAIL',
    detail:
      strictOk && buildScriptsOk
        ? 'tsconfig strict=true; build:client, build:server & engines.node configured'
        : `strictOk=${strictOk}, buildScriptsOk=${buildScriptsOk}`,
  });

  // 4. Express security headers & JSON limit
  const appServerText = readSyncOptional(path.join(repoRoot, 'src/server/appServer.ts'));
  const headersOk =
    appServerText.includes("app.disable('x-powered-by')") &&
    appServerText.includes('X-Content-Type-Options') &&
    appServerText.includes('nosniff') &&
    appServerText.includes('X-Frame-Options') &&
    appServerText.includes('DENY') &&
    appServerText.includes('Referrer-Policy') &&
    appServerText.includes('Permissions-Policy') &&
    /express\.json\(\{\s*limit:/.test(appServerText);
  checks.push({
    name: 'Express security headers & JSON limit',
    status: headersOk ? 'PASS' : 'FAIL',
    detail: headersOk
      ? 'x-powered-by disabled, nosniff/DENY/Referrer/Permissions headers & 32kb limit active'
      : 'src/server/appServer.ts missing Express security headers or express.json limit',
  });

  // 5. Auth secret fail-closed & HttpOnly cookie
  const authText = readSyncOptional(path.join(repoRoot, 'src/server/authService.ts'));
  const authOk =
    authText.includes("process.env.NODE_ENV === 'production'") &&
    authText.includes('ALLOW_EPHEMERAL_AUTH_SECRET') &&
    authText.includes('crypto.scrypt') &&
    authText.includes('crypto.timingSafeEqual') &&
    appServerText.includes('HttpOnly') &&
    appServerText.includes('SameSite=Lax') &&
    appServerText.includes('getTokenVersion');
  checks.push({
    name: 'Auth secret fail-closed & HttpOnly cookie',
    status: authOk ? 'PASS' : 'FAIL',
    detail: authOk
      ? 'Prod secret fail-closed, scrypt+timingSafeEqual, HttpOnly/SameSite=Lax & tokenVersion active'
      : 'authService.ts or appServer.ts missing fail-closed secret, scrypt, or cookie/tokenVersion check',
  });

  // 6. WebSocket origin, payload & IP rate limits
  const wsText = readSyncOptional(path.join(repoRoot, 'src/server/wsServer.ts'));
  const wsOk =
    wsText.includes('isAllowedWebSocketOrigin') &&
    wsText.includes('maxPayload') &&
    wsText.includes('connectionsByIp') &&
    wsText.includes('createFixedWindowIpLimiter');
  checks.push({
    name: 'WebSocket origin, payload & IP rate limits',
    status: wsOk ? 'PASS' : 'FAIL',
    detail: wsOk
      ? 'Origin check, maxPayload, connectionsByIp & fixed-window rate limits active'
      : 'src/server/wsServer.ts missing origin check, maxPayload, or IP/rate limits',
  });

  // 7. TURN credential gating & no-store
  const rtcOk =
    appServerText.includes("'/api/rtc-config'") &&
    appServerText.includes('Cache-Control') &&
    appServerText.includes('no-store') &&
    appServerText.includes('hasValidParticipantSession') &&
    appServerText.includes('checkRtcConfigLimit');
  checks.push({
    name: 'TURN credential gating & no-store',
    status: rtcOk ? 'PASS' : 'FAIL',
    detail: rtcOk
      ? '/api/rtc-config gated by room/account auth, IP limited & Cache-Control: no-store'
      : 'appServer.ts missing TURN auth gating, IP rate limit, or no-store header',
  });

  // 8. MongoDB fail-fast toggle
  const mongoOk =
    appServerText.includes('REQUIRE_MONGODB') &&
    appServerText.includes('ALLOW_MONGO_LOCAL_FALLBACK');
  checks.push({
    name: 'MongoDB fail-fast toggle',
    status: mongoOk ? 'PASS' : 'FAIL',
    detail: mongoOk
      ? 'REQUIRE_MONGODB & ALLOW_MONGO_LOCAL_FALLBACK fail-fast guards present'
      : 'appServer.ts missing REQUIRE_MONGODB / ALLOW_MONGO_LOCAL_FALLBACK guards',
  });

  // 9. PWA Service Worker anti-poisoning
  const swText = readSyncOptional(path.join(repoRoot, 'public/sw.js'));
  const viteText = readSyncOptional(path.join(repoRoot, 'vite.config.ts'));
  const swOk =
    swText.includes('/api/') &&
    swText.includes('/ws') &&
    swText.includes('/sw.js') &&
    swText.includes('text/html') &&
    swText.includes('isValidStaticAssetResponse') &&
    viteText.includes('CACHE_VERSION');
  checks.push({
    name: 'PWA Service Worker anti-poisoning',
    status: swOk ? 'PASS' : 'FAIL',
    detail: swOk
      ? 'sw.js skips /api/, /ws, /sw.js, validates MIME & vite.config.ts stamps CACHE_VERSION'
      : 'public/sw.js or vite.config.ts missing anti-poisoning or cache stamping guards',
  });

  // 10. Container & Render production hardening
  const dockerfileText = readSyncOptional(path.join(repoRoot, 'Dockerfile'));
  const renderText = readSyncOptional(path.join(repoRoot, 'render.yaml'));
  const infraOk =
    dockerfileText.includes('node:22-alpine') &&
    dockerfileText.includes('--omit=dev') &&
    dockerfileText.includes('USER node') &&
    renderText.includes('/api/health') &&
    renderText.includes('AUTH_TOKEN_SECRET');
  checks.push({
    name: 'Container & Render production hardening',
    status: infraOk ? 'PASS' : 'FAIL',
    detail: infraOk
      ? 'Dockerfile node:22-alpine + --omit=dev + USER node; render.yaml healthcheck & secret'
      : 'Dockerfile or render.yaml missing production hardening markers',
  });

  return {
    ok: checks.every((c) => c.status === 'PASS'),
    checks,
  };
}

function matchesScope(file, scope) {
  if (!scope || scope === 'all' || scope === 'full') return true;
  if (scope === 'game') return file.startsWith('src/game/');
  if (scope === 'three') return isThreeAudioFile(file);
  if (scope === 'server') return file.startsWith('src/server/') || file === 'server.ts';
  if (scope === 'ui') return isUiHooksUtilsFile(file);
  if (scope === 'voice') return isVoiceFile(file);
  if (scope === 'e2e') return file.startsWith('e2e/') || file === 'playwright.config.ts';
  if (scope === 'scripts') return file.startsWith('scripts/');
  if (scope === 'infra') return isInfraFile(file);
  if (scope === 'docs') return file.startsWith('docs/') || file === 'README.md';
  return true;
}

function scanRepositoryAudit(repoRoot, options = {}) {
  const scope = (options.scope || 'all').toLowerCase();
  const allFiles = listTrackedFiles(repoRoot);
  const scopedFiles = allFiles.filter((f) => matchesScope(f, scope));

  const inventory = {
    total: scopedFiles.length,
    gameRuntime: scopedFiles.filter((f) => f.startsWith('src/game/') && !isTestFile(f)).length,
    gameTests: scopedFiles.filter((f) => f.startsWith('src/game/') && isTestFile(f)).length,
    threeAudioRuntime: scopedFiles.filter(
      (f) => (f.startsWith('src/three/') || f.startsWith('src/audio/')) && !isTestFile(f)
    ).length,
    threeTests: scopedFiles.filter((f) => f.startsWith('src/three/') && isTestFile(f)).length,
    serverRuntime: scopedFiles.filter(
      (f) => (f.startsWith('src/server/') || f === 'server.ts') && !isTestFile(f)
    ).length,
    serverTests: scopedFiles.filter((f) => f.startsWith('src/server/') && isTestFile(f)).length,
    uiHooksUtilsRuntime: scopedFiles.filter(
      (f) => isUiHooksUtilsFile(f) && !isTestFile(f)
    ).length,
    uiUtilsTests: scopedFiles.filter((f) => isUiHooksUtilsFile(f) && isTestFile(f)).length,
    e2e: scopedFiles.filter((f) => f.startsWith('e2e/') || f === 'playwright.config.ts').length,
    scripts: scopedFiles.filter((f) => f.startsWith('scripts/')).length,
    infra: scopedFiles.filter(isInfraFile).length,
    docs: scopedFiles.filter((f) => f.startsWith('docs/') || f === 'README.md').length,
    assets: scopedFiles.filter((f) => f.startsWith('public/')).length,
    hasGraphReport: fs.existsSync(path.join(repoRoot, 'graphify-out', 'GRAPH_REPORT.md')),
  };

  const security = checkSecurityBaselines(repoRoot);
  const hygieneIssues = [];
  const advisories = {
    todo: [],
    emptyCatch: [],
    unsafeCast: [],
    clientConsoleLog: [],
    oversizedFiles: [],
  };

  for (const file of scopedFiles) {
    const ext = path.posix.extname(file).toLowerCase();
    const base = path.posix.basename(file);
    if ((base === '.env' || base.startsWith('.env.')) && !base.endsWith('.example')) {
      hygieneIssues.push(`${file}: tracked .env* file`);
    }
    if (base.endsWith('.log')) {
      hygieneIssues.push(`${file}: tracked *.log artifact`);
    }
    if (!ADVISORY_EXT.has(ext) && !isTestFile(file)) continue;

    const fullPath = path.join(repoRoot, file);
    const content = readSyncOptional(fullPath);
    if (!content) continue;
    const lines = content.split(/\r?\n/);

    const testFile = isTestFile(file);
    const anyRuntime = isAnyRuntimeSource(file);
    const clientRuntime = isClientRuntimeSource(file);

    if (anyRuntime && lines.length > 800) {
      advisories.oversizedFiles.push({ file, lines: lines.length });
    }

    for (let idx = 0; idx < lines.length; idx++) {
      const lineNo = idx + 1;
      const text = lines[idx];

      if (!testFile && /\bdebugger\s*;?/.test(text)) {
        hygieneIssues.push(`${file}:${lineNo}: debugger statement`);
      }
      if (testFile) {
        const focusMatch = /\b((?:describe|it|test)\.(?:only|skip))\b/.exec(text);
        if (focusMatch) {
          hygieneIssues.push(`${file}:${lineNo}: ${focusMatch[1]}`);
        }
      }
      if (!base.endsWith('.example')) {
        for (const p of SECRET_PATTERNS) {
          if (p.regex.test(text)) {
            hygieneIssues.push(`${file}:${lineNo}: potential secret (${p.name})`);
          }
        }
        if (!testFile && MONGO_CRED_REGEX.test(text) && !isPlaceholderMongoLine(text)) {
          hygieneIssues.push(`${file}:${lineNo}: potential secret (MongoDB credential URI)`);
        }
      }

      if (!anyRuntime) continue;

      if (/\b(?:TODO|FIXME|HACK|XXX)\b/.test(text)) {
        advisories.todo.push(`${file}:${lineNo}`);
      }
      if (
        /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(text) ||
        /\.catch\s*\(\s*\(\s*\)\s*=>\s*(?:\{\s*\}|undefined)\s*\)/.test(text)
      ) {
        advisories.emptyCatch.push(`${file}:${lineNo}`);
      }
      if (/\bas\s+any\b|@ts-ignore\b|@ts-expect-error\b/.test(text)) {
        advisories.unsafeCast.push(`${file}:${lineNo}`);
      }
      if (clientRuntime && /\bconsole\.log\s*\(/.test(text)) {
        advisories.clientConsoleLog.push(`${file}:${lineNo}`);
      }
    }
  }

  advisories.oversizedFiles.sort((a, b) => b.lines - a.lines);

  return {
    scope,
    inventory,
    security,
    hygieneIssues,
    advisories,
  };
}

function measureBuildArtifacts(repoRoot) {
  const artifacts = [];
  const assetsDir = path.join(repoRoot, 'dist', 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const entry of fs.readdirSync(assetsDir)) {
      if (!/\.(?:js|css)$/.test(entry)) continue;
      const stat = fs.statSync(path.join(assetsDir, entry));
      artifacts.push({
        name: `dist/assets/${entry}`,
        bytes: stat.size,
        kib: Number((stat.size / 1024).toFixed(2)),
      });
    }
  }
  const serverBundle = path.join(repoRoot, 'server.js');
  if (fs.existsSync(serverBundle)) {
    const stat = fs.statSync(serverBundle);
    artifacts.push({
      name: 'server.js',
      bytes: stat.size,
      kib: Number((stat.size / 1024).toFixed(2)),
    });
  }
  artifacts.sort((a, b) => b.bytes - a.bytes);
  return artifacts;
}

function parseField(content, label) {
  const re = new RegExp(`^\\s*-\\s*\\*\\*${label}\\*\\*:\\s*(.+)$`, 'im');
  const m = re.exec(content || '');
  return m ? m[1].trim().replace(/^`(.*)`$/, '$1') : null;
}

function normalizeStatus(raw) {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  for (const canonical of CANONICAL_STATUSES) {
    if (canonical.toLowerCase() === cleaned) return canonical;
  }
  return null;
}

function parseAuditStateMarkdown(content) {
  if (!content) return null;
  const status = normalizeStatus(parseField(content, 'Status'));
  const step = parseField(content, 'Step');
  const mode = parseField(content, 'Mode');
  const scope = parseField(content, 'Scope');
  const wave = parseField(content, 'Wave');
  const branch = parseField(content, 'Branch');
  const objective = parseField(content, 'Objective');
  const openFindings = parseField(content, 'Open Findings');
  const nextGate = parseField(content, 'Next Gate');
  const strikesRaw = parseField(content, 'Strikes');
  const strikes = strikesRaw !== null && /^\d+$/.test(strikesRaw) ? Number(strikesRaw) : 0;

  if (!status && !step && !objective) return null;

  return {
    status: status || 'Working',
    step: step || '-',
    mode: mode || 'all',
    scope: scope || 'all',
    wave: wave || '-',
    branch: branch || '-',
    objective: objective || '-',
    strikes,
    openFindings: openFindings || '-',
    nextGate: nextGate || '-',
  };
}

function inferAuditState({
  auditId,
  files = [],
  stateContent = null,
  deliverContent = '',
  finalAuditContent = '',
  fixReportContent = '',
  fixPlanContent = '',
  auditReportContent = '',
  scopeContent = '',
}) {
  const parsed = parseAuditStateMarkdown(stateContent);
  if (parsed) {
    return { auditId, ...parsed };
  }

  const fileSet = new Set(files);
  if (fileSet.has('deliver.md') && /\bDELIVERED\b/i.test(deliverContent)) {
    return {
      auditId,
      status: 'Done',
      step: '06-deliver',
      mode: 'all',
      scope: 'all',
      wave: 'Done',
      branch: '-',
      objective: 'Audit wave delivered',
      strikes: 0,
      openFindings: 'none',
      nextGate: 'None',
    };
  }
  if (fileSet.has('final-audit.md')) {
    const ready = /\bREADY FOR DELIVER\b/i.test(finalAuditContent);
    const blocked = /\bBLOCKED\b/i.test(finalAuditContent);
    return {
      auditId,
      status: blocked ? 'Blocked' : ready ? 'Ready for Review' : 'Working',
      step: '05-verify',
      mode: 'all',
      scope: 'all',
      wave: '-',
      branch: '-',
      objective: 'Verification completed',
      strikes: 0,
      openFindings: ready ? 'none' : 'See final-audit.md',
      nextGate: ready ? 'Run Step 6 (06-deliver.md)' : 'Return to Step 4 (04-fix.md)',
    };
  }
  if (fileSet.has('fix-report.md')) {
    return {
      auditId,
      status: 'Ready for Review',
      step: '04-fix',
      mode: 'all',
      scope: 'all',
      wave: '-',
      branch: '-',
      objective: 'Active Wave fixes & optimizations implemented',
      strikes: 0,
      openFindings: 'Pending Step 5 verification',
      nextGate: 'Run Step 5 (05-verify.md)',
    };
  }
  if (fileSet.has('fix-plan.md')) {
    return {
      auditId,
      status: 'Working',
      step: '03-triage-plan',
      mode: 'all',
      scope: 'all',
      wave: 'Wave 1',
      branch: '-',
      objective: parseField(fixPlanContent, 'Active Wave') || 'Wave plan approved',
      strikes: 0,
      openFindings: 'See fix-plan.md',
      nextGate: 'Run Step 4 (04-fix.md)',
    };
  }
  if (fileSet.has('audit-report.md')) {
    return {
      auditId,
      status: 'Ready for Review',
      step: '02-audit',
      mode: parseField(auditReportContent, 'Mode') || 'all',
      scope: parseField(auditReportContent, 'Scope') || 'all',
      wave: 'Wave 0 (Triage pending)',
      branch: '-',
      objective: '7-dimension audit report ready for triage',
      strikes: 0,
      openFindings: 'See audit-report.md',
      nextGate: 'Human triage & run Step 3 (03-triage-plan.md)',
    };
  }
  if (fileSet.has('scope.md')) {
    return {
      auditId,
      status: 'Working',
      step: '01-baseline',
      mode: parseField(scopeContent, 'Mode') || 'all',
      scope: parseField(scopeContent, 'Scope') || 'all',
      wave: 'Wave 0 (Triage pending)',
      branch: '-',
      objective: 'Baseline & scope mapped',
      strikes: 0,
      openFindings: '-',
      nextGate: 'Run Step 2 (02-audit.md)',
    };
  }

  return {
    auditId,
    status: 'Todo',
    step: '01-baseline',
    mode: 'all',
    scope: 'all',
    wave: 'Wave 0',
    branch: '-',
    objective: 'Initialized',
    strikes: 0,
    openFindings: '-',
    nextGate: 'Run Step 1 (01-baseline.md)',
  };
}

function auditNumber(auditId) {
  const m = /(\d+)$/.exec(auditId);
  return m ? Number(m[1]) : 0;
}

function compareAuditRows(a, b) {
  const pa = STATUS_PRIORITY.get(a.status) ?? 99;
  const pb = STATUS_PRIORITY.get(b.status) ?? 99;
  if (pa !== pb) return pa - pb;
  return auditNumber(b.auditId) - auditNumber(a.auditId);
}

function escapeCell(text) {
  return String(text || '-')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function renderAuditBoardMarkdown({ active, done, currentBranch }) {
  const lines = [
    '# Cờ Tỷ Phú 3D Việt Nam — AI Audit & Optimization Board',
    '',
    `> Auto-synced by \`node .ai-workflow/scripts/verify.cjs audit-board\`. Statuses: \`Todo\` | \`Working\` | \`Blocked\` | \`Ready for Review\` | \`Done\`.`,
    `> Current Git branch: \`${currentBranch || 'unknown'}\` · Active runs: **${active.length}** · Completed runs: **${done.length}**`,
    '',
    '## 1. Active Audit Runs (`Blocked` / `Ready for Review` / `Working` / `Todo`)',
    '',
  ];

  if (active.length === 0) {
    lines.push('_No active audit runs. Start one with `/ai-audit`._', '');
  } else {
    lines.push(
      '| Audit ID | Status | Step | Mode | Scope | Wave | Branch | Strikes | Objective | Next Gate |',
      '|---|---|---|---|---|---|---|---:|---|---|'
    );
    for (const row of active) {
      lines.push(
        `| **${escapeCell(row.auditId)}** | \`${escapeCell(row.status)}\` | ${escapeCell(row.step)} | ${escapeCell(row.mode)} | ${escapeCell(row.scope)} | ${escapeCell(row.wave)} | \`${escapeCell(row.branch)}\` | ${row.strikes} | ${escapeCell(row.objective)} | ${escapeCell(row.nextGate)} |`
      );
    }
    lines.push('');
  }

  lines.push(`## 2. Completed Audit Runs (\`Done\` — ${done.length} total)`, '');
  if (done.length === 0) {
    lines.push('_None yet._', '');
  } else {
    lines.push('| Audit ID | Mode | Scope | Step | Objective |', '|---|---|---|---|---|');
    for (const row of done) {
      lines.push(
        `| ${escapeCell(row.auditId)} | ${escapeCell(row.mode)} | ${escapeCell(row.scope)} | ${escapeCell(row.step)} | ${escapeCell(row.objective)} |`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

async function readOptionalUtf8(filePath) {
  try {
    return await fsp.readFile(filePath, 'utf8');
  } catch {
    return '';
  }
}

async function buildAuditBoardFromDisk({ repoRoot, currentBranch, writeToDisk = true }) {
  const runsRoot = path.join(repoRoot, '.ai-workflow', 'audit', 'runs');
  let entries = [];
  try {
    entries = await fsp.readdir(runsRoot, { withFileTypes: true });
  } catch {
    entries = [];
  }

  const rows = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^AUDIT-\d+$/i.test(entry.name)) continue;
    const auditId = entry.name.toUpperCase();
    const dir = path.join(runsRoot, entry.name);
    const files = await fsp.readdir(dir);

    const [
      stateContent,
      deliverContent,
      finalAuditContent,
      fixReportContent,
      fixPlanContent,
      auditReportContent,
      scopeContent,
    ] = await Promise.all([
      readOptionalUtf8(path.join(dir, 'state.md')),
      readOptionalUtf8(path.join(dir, 'deliver.md')),
      readOptionalUtf8(path.join(dir, 'final-audit.md')),
      readOptionalUtf8(path.join(dir, 'fix-report.md')),
      readOptionalUtf8(path.join(dir, 'fix-plan.md')),
      readOptionalUtf8(path.join(dir, 'audit-report.md')),
      readOptionalUtf8(path.join(dir, 'scope.md')),
    ]);

    rows.push(
      inferAuditState({
        auditId,
        files,
        stateContent: stateContent || null,
        deliverContent,
        finalAuditContent,
        fixReportContent,
        fixPlanContent,
        auditReportContent,
        scopeContent,
      })
    );
  }

  rows.sort(compareAuditRows);
  const active = rows.filter((r) => r.status !== 'Done');
  const done = rows.filter((r) => r.status === 'Done');
  const result = { active, done, currentBranch };

  if (writeToDisk) {
    const boardPath = path.join(repoRoot, '.ai-workflow', 'AUDIT_BOARD.md');
    await fsp.mkdir(path.dirname(boardPath), { recursive: true });
    await fsp.writeFile(boardPath, renderAuditBoardMarkdown(result), 'utf8');
  }

  return result;
}

function getMergeBaseSha(repoRoot) {
  for (const base of ['main', 'master', 'origin/main']) {
    const res = runGit(repoRoot, ['merge-base', base, 'HEAD']);
    if (res.status === 0 && (res.stdout || '').trim()) {
      return (res.stdout || '').trim();
    }
  }
  return 'HEAD';
}

function collectAddedLinesByFile(repoRoot, liveFiles, baseSha) {
  const addedLinesByFile = new Map();

  const diffRes = runGit(repoRoot, ['diff', '--unified=0', '--no-color', baseSha]);
  if (diffRes.status === 0 && diffRes.stdout) {
    let currentFile = null;
    let currentLine = 0;
    for (const line of diffRes.stdout.split(/\r?\n/)) {
      if (line.startsWith('+++ b/')) {
        currentFile = normalizeSlashes(unquoteGitPath(line.slice(6)));
        continue;
      }
      if (line.startsWith('+++ /dev/null')) {
        currentFile = null;
        continue;
      }
      if (line.startsWith('@@ ')) {
        const m = /\+(\d+)/.exec(line);
        currentLine = m ? Number(m[1]) : 1;
        continue;
      }
      if (currentFile && line.startsWith('+') && !line.startsWith('+++')) {
        if (isAuditRuntimeArtifact(currentFile)) continue;
        if (!addedLinesByFile.has(currentFile)) {
          addedLinesByFile.set(currentFile, []);
        }
        addedLinesByFile.get(currentFile).push({ line: currentLine, text: line.slice(1) });
        currentLine += 1;
      }
    }
  }

  for (const file of liveFiles) {
    if (addedLinesByFile.has(file)) continue;
    const ext = path.posix.extname(file).toLowerCase();
    if (!ADVISORY_EXT.has(ext) && !isTestFile(file)) continue;
    const content = readSyncOptional(path.join(repoRoot, file));
    if (!content) continue;
    const entries = content.split(/\r?\n/).map((text, idx) => ({ line: idx + 1, text }));
    addedLinesByFile.set(file, entries);
  }

  return addedLinesByFile;
}

function runDiffInspection(repoRoot, { allowMain = false } = {}) {
  const branchRes = runGit(repoRoot, ['branch', '--show-current']);
  const currentBranch = (branchRes.stdout || '').trim() || 'HEAD';
  const branchCheck = validateBranchName(currentBranch);
  const baseSha = getMergeBaseSha(repoRoot);

  const statusRes = runGit(repoRoot, ['status', '--porcelain']);
  const parsedStatus = parseGitStatusPorcelain(statusRes.stdout || '');

  const diffNamesRes = runGit(repoRoot, ['diff', '--name-status', baseSha]);
  const branchModified = new Set(parsedStatus.modified);
  const branchDeleted = new Set(parsedStatus.deleted);
  if (diffNamesRes.status === 0) {
    for (const raw of (diffNamesRes.stdout || '').split(/\r?\n/)) {
      if (!raw.trim()) continue;
      const parts = raw.split('\t');
      const code = parts[0];
      const file = normalizeSlashes(unquoteGitPath(parts[parts.length - 1]));
      if (isAuditRuntimeArtifact(file)) continue;
      if (code.startsWith('D')) {
        branchDeleted.add(file);
      } else {
        branchModified.add(file);
      }
    }
  }

  const liveFiles = Array.from(new Set([...branchModified, ...parsedStatus.untracked]));
  const deletedFiles = Array.from(branchDeleted);
  const scopes = classifyScopes(liveFiles, deletedFiles);
  const addedLinesByFile = collectAddedLinesByFile(repoRoot, parsedStatus.untracked, baseSha);
  const issues = scanCleanliness({ liveFiles, addedLinesByFile });

  const branchOk = allowMain || branchCheck.ok;
  const ok = branchOk && issues.length === 0;

  return {
    ok,
    currentBranch,
    branchCheck,
    allowMain,
    baseSha,
    liveFiles,
    deletedFiles,
    untracked: parsedStatus.untracked,
    scopes,
    issues,
  };
}

function printDiffReport(report) {
  const activeScopes = Object.entries(report.scopes)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k.replace(/^touches/, '').toLowerCase());
  console.log('## AI-Audit Working-Tree Scope & Hygiene');
  console.log(
    `- **Branch**: \`${report.currentBranch}\` — ${
      report.branchCheck.ok
        ? 'VALID'
        : report.allowMain
          ? `ALLOWED (--allow-main: ${report.branchCheck.reason})`
          : `INVALID (${report.branchCheck.reason})`
    }`
  );
  console.log(`- **Merge Base**: \`${report.baseSha.slice(0, 8)}\``);
  console.log(
    `- **Touched Scopes**: \`${activeScopes.length > 0 ? activeScopes.join(', ') : 'none'}\``
  );
  console.log(
    `- **Files**: ${report.liveFiles.length} live · ${report.deletedFiles.length} deleted · ${report.untracked.length} untracked (??)`
  );
  if (report.issues.length === 0) {
    console.log('- **Static Hygiene & Secret Scan**: `PASS` (0 issues)');
  } else {
    console.log(`- **Static Hygiene & Secret Scan**: \`FAIL\` (${report.issues.length} issue(s))`);
    for (const issue of report.issues) {
      console.log(`  - ${issue}`);
    }
  }
}

function quoteWinArg(arg) {
  if (!/[\s"&|<>^()]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

function runShellTool(repoRoot, bin, args) {
  const started = Date.now();
  const res =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', `${bin} ${args.map(quoteWinArg).join(' ')}`], {
          cwd: repoRoot,
          encoding: 'utf8',
          maxBuffer: 30 * 1024 * 1024,
        })
      : spawnSync(bin, args, {
          cwd: repoRoot,
          encoding: 'utf8',
          maxBuffer: 30 * 1024 * 1024,
        });
  return {
    ok: res.status === 0 && !res.error,
    status: res.status,
    durationSec: ((Date.now() - started) / 1000).toFixed(1),
    output: `${res.stdout || ''}\n${res.stderr || ''}`.trim(),
  };
}

function printAuditScanReport(res) {
  console.log(`## AI-Audit Repository Scan (Scope: \`${res.scope}\`)`);
  console.log('');
  console.log('### 1. Codebase Inventory');
  console.log('| Area | Count | Area | Count |');
  console.log('|---|---:|---|---:|');
  console.log(
    `| Tracked files (in scope) | ${res.inventory.total} | UI / Hooks / Utils (\`src/components\|hooks\|utils\`) | ${res.inventory.uiHooksUtilsRuntime} (${res.inventory.uiUtilsTests} tests) |`
  );
  console.log(
    `| Game Rules & Engine (\`src/game/\`) | ${res.inventory.gameRuntime} (${res.inventory.gameTests} tests) | E2E & Config (\`e2e/\`) | ${res.inventory.e2e} |`
  );
  console.log(
    `| 3D / WebGL / Audio (\`src/three\|audio/\`) | ${res.inventory.threeAudioRuntime} (${res.inventory.threeTests} tests) | Scripts (\`scripts/\`) & Infra | ${res.inventory.scripts} scripts / ${res.inventory.infra} infra |`
  );
  console.log(
    `| Server & WS (\`src/server/\`) | ${res.inventory.serverRuntime} (${res.inventory.serverTests} tests) | Docs / Public Assets / Graph | ${res.inventory.docs} docs / ${res.inventory.assets} public / ${res.inventory.hasGraphReport ? 'Graph YES' : 'Graph NO'} |`
  );
  console.log('');
  const passedCount = res.security.checks.filter((c) => c.status === 'PASS').length;
  console.log(
    `### 2. Security & Architecture Baselines: \`${res.security.ok ? 'PASS' : 'FAIL'}\` (${passedCount}/${res.security.checks.length})`
  );
  console.log('| Baseline Check | Status | Detail |');
  console.log('|---|---|---|');
  for (const c of res.security.checks) {
    console.log(`| ${c.name} | **${c.status}** | ${escapeCell(c.detail)} |`);
  }
  console.log('');
  console.log(
    `### 3. Static Hygiene Scan: \`${res.hygieneIssues.length === 0 ? 'PASS' : 'FAIL'}\` (${res.hygieneIssues.length} issue(s))`
  );
  for (const issue of res.hygieneIssues.slice(0, 20)) {
    console.log(`- ${issue}`);
  }
  console.log('');
  console.log('### 4. Advisory & Optimization Signals (Non-blocking — triage in Step 2)');
  console.log('| Signal | Count | Sample Locations (<= 5) |');
  console.log('|---|---:|---|');
  const formatSample = (list) =>
    list.length === 0
      ? '-'
      : `${list.slice(0, 5).map((s) => `\`${s}\``).join(', ')}${list.length > 5 ? ` (+${list.length - 5} more)` : ''}`;
  console.log(`| \`TODO\`/\`FIXME\`/\`HACK\`/\`XXX\` | ${res.advisories.todo.length} | ${formatSample(res.advisories.todo)} |`);
  console.log(`| Empty \`catch\` / \`.catch(() => {})\` | ${res.advisories.emptyCatch.length} | ${formatSample(res.advisories.emptyCatch)} |`);
  console.log(`| TS \`as any\` / \`@ts-ignore\` (runtime) | ${res.advisories.unsafeCast.length} | ${formatSample(res.advisories.unsafeCast)} |`);
  console.log(`| Client/3D runtime \`console.log\` | ${res.advisories.clientConsoleLog.length} | ${formatSample(res.advisories.clientConsoleLog)} |`);
  const oversizedSample =
    res.advisories.oversizedFiles.length === 0
      ? '-'
      : res.advisories.oversizedFiles
          .slice(0, 5)
          .map((f) => `\`${f.file}\` (${f.lines}L)`)
          .join(', ');
  console.log(`| Oversized runtime files (>800 LOC) | ${res.advisories.oversizedFiles.length} | ${oversizedSample} |`);
}

function parseCliArgs(argv) {
  const cmd = argv[0] || 'help';
  const flags = {
    allowMain: false,
    build: false,
    sim: false,
    auditDeps: false,
    e2e: null,
    scope: 'all',
  };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--allow-main' || a === '--allow-master') flags.allowMain = true;
    else if (a === '--build') flags.build = true;
    else if (a === '--sim') flags.sim = true;
    else if (a === '--audit-deps') flags.auditDeps = true;
    else if (a === '--e2e') {
      flags.e2e = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'all';
    } else if (a.startsWith('--e2e=')) {
      flags.e2e = a.slice('--e2e='.length) || 'all';
    } else if (a === '--scope' && argv[i + 1]) {
      flags.scope = argv[++i];
    } else if (a.startsWith('--scope=')) {
      flags.scope = a.slice('--scope='.length);
    }
  }
  return { cmd, flags };
}

async function runCli(argv) {
  const repoRoot = path.resolve(__dirname, '..', '..');
  const { cmd, flags } = parseCliArgs(argv);

  if (cmd === 'audit-board') {
    const branchRes = runGit(repoRoot, ['branch', '--show-current']);
    const currentBranch = (branchRes.stdout || '').trim() || 'HEAD';
    const res = await buildAuditBoardFromDisk({ repoRoot, currentBranch, writeToDisk: true });
    console.log(
      `[ai-audit board] Synced .ai-workflow/AUDIT_BOARD.md — Active: ${res.active.length}, Done: ${res.done.length}.`
    );
    return 0;
  }

  if (cmd === 'audit-scan') {
    const scope = flags.scope.toLowerCase();
    if (!AUDIT_SCOPES.has(scope)) {
      console.error(`Invalid --scope "${flags.scope}". Allowed: ${Array.from(AUDIT_SCOPES).join(', ')}`);
      return 2;
    }
    const scanRes = scanRepositoryAudit(repoRoot, { scope });
    printAuditScanReport(scanRes);
    return scanRes.security.ok && scanRes.hygieneIssues.length === 0 ? 0 : 1;
  }

  if (cmd === 'diff') {
    const report = runDiffInspection(repoRoot, { allowMain: flags.allowMain });
    printDiffReport(report);
    return report.ok ? 0 : 1;
  }

  if (cmd === 'check') {
    const diffReport = runDiffInspection(repoRoot, { allowMain: flags.allowMain });
    printDiffReport(diffReport);
    if (!diffReport.ok) {
      return 1;
    }

    const steps = [
      { label: 'TypeScript Lint (`npm run lint`)', bin: 'npm', args: ['run', 'lint'] },
      { label: 'Unit & Server Tests (`npm test`)', bin: 'npm', args: ['test'] },
    ];
    if (flags.build) {
      steps.push({ label: 'Production Build (`npm run build`)', bin: 'npm', args: ['run', 'build'] });
    }
    if (flags.sim) {
      steps.push({
        label: 'Deterministic Gameplay Probes (`npx tsx scripts/gameplay-audit/probes.ts`)',
        bin: 'npx',
        args: ['tsx', 'scripts/gameplay-audit/probes.ts'],
      });
    }
    if (flags.e2e) {
      const e2eArgs = ['playwright', 'test', '--headed'];
      if (flags.e2e !== 'all') e2eArgs.push(flags.e2e);
      steps.push({
        label: `Playwright Headed E2E (${flags.e2e})`,
        bin: 'npx',
        args: e2eArgs,
      });
    }
    if (flags.auditDeps) {
      steps.push({
        label: 'Dependency Audit (`npm audit --omit=dev --audit-level=high`)',
        bin: 'npm',
        args: ['audit', '--omit=dev', '--audit-level=high'],
      });
    }

    console.log('');
    console.log('## Quality Gate Results');
    for (const step of steps) {
      const res = runShellTool(repoRoot, step.bin, step.args);
      console.log(`- ${step.label}: **${res.ok ? 'PASS' : 'FAIL'}** (${res.durationSec}s)`);
      if (!res.ok) {
        console.log('');
        console.log(`### Failure Output: ${step.label}`);
        console.log(res.output.slice(-6000));
        return 1;
      }
      if (step.args.includes('build')) {
        const artifacts = measureBuildArtifacts(repoRoot);
        if (artifacts.length > 0) {
          console.log('  - Build artifacts (top sizes):');
          for (const a of artifacts.slice(0, 6)) {
            console.log(`    - \`${a.name}\`: ${a.kib} KiB`);
          }
        }
      }
    }
    return 0;
  }

  console.log('Usage: node .ai-workflow/scripts/verify.cjs <audit-scan|diff|check|audit-board> [flags]');
  return 0;
}

if (require.main === module) {
  runCli(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = {
  CANONICAL_STATUSES,
  AUDIT_SCOPES,
  AUDIT_MODES,
  validateBranchName,
  parseGitStatusPorcelain,
  classifyScopes,
  scanCleanliness,
  checkSecurityBaselines,
  scanRepositoryAudit,
  parseAuditStateMarkdown,
  inferAuditState,
  renderAuditBoardMarkdown,
  buildAuditBoardFromDisk,
  measureBuildArtifacts,
};
