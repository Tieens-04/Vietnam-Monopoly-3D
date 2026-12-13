'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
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
} = require('./verify.cjs');

async function makeTempDir(prefix) {
  return fsp.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeFixtureFile(root, relPath, content) {
  const full = path.join(root, relPath);
  await fsp.mkdir(path.dirname(full), { recursive: true });
  await fsp.writeFile(full, content, 'utf8');
}

async function createValidSecurityFixture(root) {
  await writeFixtureFile(
    root,
    '.gitignore',
    ['node_modules/', '.ai-workflow/audit/runs/*', '!.ai-workflow/audit/runs/.gitkeep', '.ai-workflow/AUDIT_BOARD.md'].join('\n')
  );
  await writeFixtureFile(
    root,
    'tsconfig.json',
    JSON.stringify({ compilerOptions: { strict: true } })
  );
  await writeFixtureFile(
    root,
    'package.json',
    JSON.stringify({
      engines: { node: '22.x' },
      scripts: { 'build:client': 'vite build', 'build:server': 'esbuild server' },
    })
  );
  await writeFixtureFile(
    root,
    'src/server/appServer.ts',
    [
      "app.disable('x-powered-by');",
      "res.setHeader('X-Content-Type-Options', 'nosniff');",
      "res.setHeader('X-Frame-Options', 'DENY');",
      "res.setHeader('Referrer-Policy', 'no-referrer');",
      "res.setHeader('Permissions-Policy', 'microphone=(self)');",
      "app.use(express.json({ limit: '32kb' }));",
      "parts.push('HttpOnly', 'SameSite=Lax');",
      'accountStore.getTokenVersion(id);',
      "app.get('/api/rtc-config', () => { res.setHeader('Cache-Control', 'no-store'); hasValidParticipantSession(); checkRtcConfigLimit(); });",
      "if (env.REQUIRE_MONGODB === 'true' || env.ALLOW_MONGO_LOCAL_FALLBACK === 'false') {}",
    ].join('\n')
  );
  await writeFixtureFile(
    root,
    'src/server/authService.ts',
    [
      "if (process.env.NODE_ENV === 'production') { if (process.env.ALLOW_EPHEMERAL_AUTH_SECRET === 'true') {} }",
      'crypto.scrypt(pw, salt, 64, cb);',
      'crypto.timingSafeEqual(a, b);',
    ].join('\n')
  );
  await writeFixtureFile(
    root,
    'src/server/wsServer.ts',
    [
      'isAllowedWebSocketOrigin(req);',
      'new WebSocketServer({ maxPayload: 32768 });',
      'connectionsByIp.get(ip);',
      'createFixedWindowIpLimiter(6, 60000);',
    ].join('\n')
  );
  await writeFixtureFile(
    root,
    'public/sw.js',
    [
      "const CACHE_VERSION = 'bt-vn-3d-v1';",
      "if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/sw.js') return;",
      "function isValidStaticAssetResponse(url, res) { return !contentType.includes('text/html'); }",
    ].join('\n')
  );
  await writeFixtureFile(
    root,
    'vite.config.ts',
    "const stamped = swSource.replace(\"const CACHE_VERSION = 'bt-vn-3d-v1';\", 'x');"
  );
  await writeFixtureFile(
    root,
    'Dockerfile',
    ['FROM node:22-alpine AS runtime', 'RUN npm ci --omit=dev', 'USER node'].join('\n')
  );
  await writeFixtureFile(
    root,
    'render.yaml',
    ['healthCheckPath: /api/health', '- key: AUTH_TOKEN_SECRET'].join('\n')
  );
}

test('validateBranchName accepts Business Tour audit branches and rejects forbidden ones', () => {
  for (const valid of [
    'fix/audit-01-w1-strict-bankruptcy',
    'bugfix/audit-02-w1-ws-glare',
    'perf/audit-01-w2-3d-vram',
    'refactor/audit-03-w1-match-engine',
    'chore/audit-01-w3-dead-code',
    'docs/audit-01-w3-readme',
    'feat/audit-04-bundle-split',
  ]) {
    assert.deepEqual(validateBranchName(valid), { ok: true, reason: null });
  }

  for (const invalid of [
    '',
    'HEAD',
    'main',
    'master',
    'codex/audit-01-x',
    'feature/audit-01-x',
    'fix/AUDIT-01-upper',
    'audit-01-missing-prefix',
  ]) {
    const res = validateBranchName(invalid);
    assert.equal(res.ok, false, `expected "${invalid}" to be rejected`);
  }
});

test('parseGitStatusPorcelain and classifyScopes detect all Business Tour scopes and exclude audit runtime artifacts', () => {
  const parsed = parseGitStatusPorcelain(
    [
      ' M src/game/rules.ts',
      ' M src/three/treasurySystem.ts',
      ' M src/server/roomManager.ts',
      ' M src/components/VoiceControlBar.tsx',
      ' M e2e/online-voice-webrtc.spec.ts',
      ' M scripts/gameplay-audit/probes.ts',
      ' M vite.config.ts',
      ' M docs/animation-overhaul/PERFORMANCE-BUDGET.md',
      '?? .ai-workflow/AUDIT_BOARD.md',
      '?? .ai-workflow/audit/runs/AUDIT-01/state.md',
      '?? .ai-workflow/MEMORY.md',
    ].join('\n')
  );

  assert.equal(parsed.liveFiles.includes('.ai-workflow/AUDIT_BOARD.md'), false);
  assert.equal(parsed.liveFiles.includes('.ai-workflow/audit/runs/AUDIT-01/state.md'), false);
  assert.equal(parsed.liveFiles.includes('.ai-workflow/MEMORY.md'), true);

  const scopes = classifyScopes(parsed.liveFiles, parsed.deleted);
  assert.equal(scopes.touchesGame, true);
  assert.equal(scopes.touchesThree, true);
  assert.equal(scopes.touchesServer, true);
  assert.equal(scopes.touchesUI, true);
  assert.equal(scopes.touchesVoice, true);
  assert.equal(scopes.touchesE2E, true);
  assert.equal(scopes.touchesScripts, true);
  assert.equal(scopes.touchesInfra, true);
  assert.equal(scopes.touchesDocs, true);
});

test('scanCleanliness flags real secrets, client console.log, .only, and skips test/example placeholders', () => {
  const addedLinesByFile = new Map([
    [
      'src/components/Board.tsx',
      [
        { line: 10, text: 'console.log("debug");' },
        { line: 11, text: 'debugger;' },
      ],
    ],
    [
      'src/server/appServer.ts',
      [{ line: 50, text: 'console.log("Server running on port 3000");' }],
    ],
    [
      'src/game/rules.test.ts',
      [{ line: 22, text: 'it.only("should pass", () => {});' }],
    ],
    [
      'src/server/mongoAccountStore.test.ts',
      [{ line: 270, text: 'normalizeMongoUri("mongodb+srv://user:pass@cluster.mongodb.net/db");' }],
    ],
    [
      '.env.example',
      [{ line: 5, text: 'GEMINI_API_KEY="AIzaSyDummyPlaceholderValue1234567890123"' }],
    ],
    [
      'src/server/leak.ts',
      [{ line: 3, text: 'const uri = "mongodb+srv://prodadmin:s3cr3tP4ss@cluster0.mongodb.net/prod";' }],
    ],
  ]);

  const issues = scanCleanliness({
    liveFiles: ['debug.log', '.env.production', '.env.example', ...addedLinesByFile.keys()],
    addedLinesByFile,
  });

  assert.ok(issues.some((i) => i.includes('debug.log')));
  assert.ok(issues.some((i) => i.includes('.env.production')));
  assert.ok(issues.some((i) => i.includes('src/components/Board.tsx:10: added console.log')));
  assert.ok(issues.some((i) => i.includes('src/components/Board.tsx:11: leftover debugger')));
  assert.ok(issues.some((i) => i.includes('src/game/rules.test.ts:22: accidental it.only')));
  assert.ok(issues.some((i) => i.includes('src/server/leak.ts:3: potential secret')));
  assert.equal(issues.some((i) => i.includes('src/server/appServer.ts')), false);
  assert.equal(issues.some((i) => i.includes('mongoAccountStore.test.ts')), false);
  assert.equal(issues.some((i) => i.includes('.env.example:')), false);
});

test('checkSecurityBaselines passes valid fixture and catches regressions', async (t) => {
  const tmp = await makeTempDir('bt-sec-');
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  await createValidSecurityFixture(tmp);
  const passRes = checkSecurityBaselines(tmp);
  assert.equal(passRes.ok, true);
  assert.equal(passRes.checks.length, 10);
  assert.ok(passRes.checks.every((c) => c.status === 'PASS'));

  await writeFixtureFile(tmp, 'tsconfig.json', JSON.stringify({ compilerOptions: { strict: false } }));
  await writeFixtureFile(tmp, 'Dockerfile', 'FROM node:22-alpine\nCMD ["node", "server.js"]\n');

  const failRes = checkSecurityBaselines(tmp);
  assert.equal(failRes.ok, false);
  const failedNames = failRes.checks.filter((c) => c.status === 'FAIL').map((c) => c.name);
  assert.ok(failedNames.includes('TS strict mode & dual build scripts'));
  assert.ok(failedNames.includes('Container & Render production hardening'));
});

test('scanRepositoryAudit counts inventory, finds runtime advisories & oversized files, and ignores test smells', async (t) => {
  const tmp = await makeTempDir('bt-scan-');
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  await createValidSecurityFixture(tmp);
  await writeFixtureFile(tmp, 'src/game/rules.ts', 'export const TOTAL_TILES = 32;\n');
  await writeFixtureFile(
    tmp,
    'src/three/hugeScene.ts',
    Array.from({ length: 820 }, (_, i) => `export const x${i} = ${i};`).join('\n')
  );
  await writeFixtureFile(
    tmp,
    'src/components/Hud.tsx',
    [
      '// TODO: optimize memo',
      'try { run(); } catch {}',
      'const y = val as any;',
      'console.log("noisy");',
    ].join('\n')
  );
  await writeFixtureFile(
    tmp,
    'src/components/Hud.test.tsx',
    ['// TODO: test more', 'try {} catch {}', 'const z = {} as any;'].join('\n')
  );

  const res = scanRepositoryAudit(tmp, { scope: 'all' });
  assert.equal(res.inventory.gameRuntime, 1);
  assert.equal(res.inventory.threeAudioRuntime, 1);
  assert.equal(res.advisories.todo.length, 1);
  assert.equal(res.advisories.emptyCatch.length, 1);
  assert.equal(res.advisories.unsafeCast.length, 1);
  assert.equal(res.advisories.clientConsoleLog.length, 1);
  assert.equal(res.advisories.oversizedFiles.length, 1);
  assert.equal(res.advisories.oversizedFiles[0].file, 'src/three/hugeScene.ts');
});

test('buildAuditBoardFromDisk sorts Blocked -> Ready for Review -> Working -> Todo -> Done deterministically', async (t) => {
  const tmp = await makeTempDir('bt-board-');
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  await writeFixtureFile(
    tmp,
    '.ai-workflow/audit/runs/AUDIT-01/state.md',
    [
      '# Audit State: AUDIT-01',
      '- **Status**: Done',
      '- **Step**: 06-deliver',
      '- **Mode**: all',
      '- **Scope**: all',
      '- **Wave**: Wave 2/2',
      '- **Branch**: `perf/audit-01-w2-vram`',
      '- **Objective**: Closed full audit',
      '- **Strikes**: 0',
      '- **Next Gate**: None',
    ].join('\n')
  );
  await writeFixtureFile(
    tmp,
    '.ai-workflow/audit/runs/AUDIT-02/state.md',
    [
      '# Audit State: AUDIT-02',
      '- **Status**: Working',
      '- **Step**: 04-fix',
      '- **Mode**: optimize',
      '- **Scope**: three',
      '- **Wave**: Wave 1/1',
      '- **Branch**: `perf/audit-02-w1-pool`',
      '- **Objective**: Optimize 3D pools',
      '- **Strikes**: 0',
      '- **Next Gate**: Step 5 verify',
    ].join('\n')
  );
  await writeFixtureFile(
    tmp,
    '.ai-workflow/audit/runs/AUDIT-03/state.md',
    [
      '# Audit State: AUDIT-03',
      '- **Status**: Blocked',
      '- **Step**: 05-verify',
      '- **Mode**: bugs',
      '- **Scope**: server',
      '- **Wave**: Wave 1/1',
      '- **Branch**: `fix/audit-03-w1-ws`',
      '- **Objective**: Fix WS reconnect',
      '- **Strikes**: 2',
      '- **Next Gate**: Human decision',
    ].join('\n')
  );

  const board = await buildAuditBoardFromDisk({
    repoRoot: tmp,
    currentBranch: 'main',
    writeToDisk: true,
  });

  assert.equal(board.active.length, 2);
  assert.equal(board.done.length, 1);
  assert.equal(board.active[0].auditId, 'AUDIT-03');
  assert.equal(board.active[1].auditId, 'AUDIT-02');
  assert.equal(board.done[0].auditId, 'AUDIT-01');

  const written = await fsp.readFile(path.join(tmp, '.ai-workflow/AUDIT_BOARD.md'), 'utf8');
  assert.equal(written, renderAuditBoardMarkdown(board));
  assert.ok(AUDIT_SCOPES.has('three'));
  assert.ok(AUDIT_MODES.has('optimize'));
  assert.equal(CANONICAL_STATUSES.length, 5);
  assert.deepEqual(measureBuildArtifacts(tmp), []);
  assert.ok(parseAuditStateMarkdown('invalid') === null);
  assert.equal(inferAuditState({ auditId: 'AUDIT-99', files: [] }).status, 'Todo');
});
