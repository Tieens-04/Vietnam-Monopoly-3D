import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function getPackageNameFromSpecifier(specifier: string): string | null {
  if (!specifier || specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('node:')) {
    return null;
  }
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split('/')[0] ?? null;
}

function extractStaticImports(source: string): string[] {
  const packages: string[] = [];
  const lines = source.split(/\r?\n/);
  const staticImportRe =
    /^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/;
  let multiLineBuffer = '';
  let inMultiLineImport = false;

  for (const line of lines) {
    if (!inMultiLineImport && /^\s*(?:import|export)\s+(?!type\b)/.test(line)) {
      if (/from\s+['"][^'"]+['"]|^\s*import\s+['"][^'"]+['"]/.test(line)) {
        const m = staticImportRe.exec(line);
        if (m) {
          const pkg = getPackageNameFromSpecifier(m[1]);
          if (pkg) packages.push(pkg);
        }
        continue;
      }
      inMultiLineImport = true;
      multiLineBuffer = line;
      continue;
    }

    if (inMultiLineImport) {
      multiLineBuffer += ` ${line.trim()}`;
      if (/from\s+['"][^'"]+['"]/.test(line)) {
        inMultiLineImport = false;
        const m = staticImportRe.exec(multiLineBuffer);
        if (m) {
          const pkg = getPackageNameFromSpecifier(m[1]);
          if (pkg) packages.push(pkg);
        }
        multiLineBuffer = '';
      }
    }
  }

  return Array.from(new Set(packages));
}

test('package.json separates runtime dependencies from build-only devDependencies and drops dead deps', () => {
  const pkg = JSON.parse(readRepoFile('package.json')) as {
    engines?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const lock = JSON.parse(readRepoFile('package-lock.json')) as {
    packages?: Record<string, { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>;
  };

  assert.equal(pkg.engines?.node, '22.x');
  const deps = pkg.dependencies ?? {};
  const devDeps = pkg.devDependencies ?? {};

  const deadDeps = ['motion', 'autoprefixer'];
  for (const dead of deadDeps) {
    assert.equal(dead in deps, false, `Dead package "${dead}" must not exist in dependencies`);
    assert.equal(dead in devDeps, false, `Dead package "${dead}" must not exist in devDependencies`);
  }

  const buildOnlyPackages = [
    '@tailwindcss/vite',
    '@types/three',
    '@vitejs/plugin-react',
    'esbuild',
    'tailwindcss',
    'vite',
  ];
  for (const buildPkg of buildOnlyPackages) {
    assert.equal(buildPkg in deps, false, `Build-only tool "${buildPkg}" must not be in dependencies`);
    assert.equal(buildPkg in devDeps, true, `Build-only tool "${buildPkg}" must be in devDependencies`);
  }

  for (const depName of Object.keys(deps)) {
    assert.equal(depName.startsWith('@types/'), false, `Type package "${depName}" must not be in dependencies`);
  }

  const expectedRuntimeDeps = [
    '@fontsource/be-vietnam-pro',
    '@google/genai',
    'cannon-es',
    'dotenv',
    'express',
    'gsap',
    'lucide-react',
    'mongodb',
    'react',
    'react-dom',
    'three',
    'ws',
  ];
  assert.deepEqual(Object.keys(deps).sort(), [...expectedRuntimeDeps].sort());

  const rootLock = lock.packages?.[''];
  assert.ok(rootLock, 'package-lock.json must contain root package entry');
  assert.deepEqual(rootLock.dependencies, deps, 'package-lock.json dependencies must stay synced with package.json');
  assert.deepEqual(
    rootLock.devDependencies,
    devDeps,
    'package-lock.json devDependencies must stay synced with package.json'
  );
  assert.equal('node_modules/motion' in (lock.packages ?? {}), false);
  assert.equal('node_modules/autoprefixer' in (lock.packages ?? {}), false);
});

test('server runtime static imports only reference production dependencies (not devDependencies)', () => {
  const pkg = JSON.parse(readRepoFile('package.json')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const prodDeps = new Set(Object.keys(pkg.dependencies ?? {}));
  const devDeps = new Set(Object.keys(pkg.devDependencies ?? {}));

  const serverFiles = fs
    .readdirSync(path.join(REPO_ROOT, 'src', 'server'))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));

  for (const fileName of serverFiles) {
    const imports = extractStaticImports(readRepoFile(path.posix.join('src/server', fileName)));
    for (const pkgName of imports) {
      assert.equal(
        devDeps.has(pkgName),
        false,
        `src/server/${fileName} statically imports devDependency "${pkgName}"`
      );
      assert.equal(
        prodDeps.has(pkgName),
        true,
        `src/server/${fileName} static import "${pkgName}" must be declared in dependencies`
      );
    }
  }

  const bundledServerPath = path.join(REPO_ROOT, 'server.js');
  if (fs.existsSync(bundledServerPath)) {
    const serverImports = extractStaticImports(fs.readFileSync(bundledServerPath, 'utf8'));
    for (const pkgName of serverImports) {
      assert.equal(
        devDeps.has(pkgName),
        false,
        `server.js statically imports devDependency "${pkgName}"`
      );
      assert.equal(
        prodDeps.has(pkgName),
        true,
        `server.js static import "${pkgName}" must be declared in dependencies`
      );
    }
  }
});

test('vite.config.ts uses vendor-anim chunk without dead motion/framer-motion patterns and render.yaml installs devDeps for build', () => {
  const viteConfig = readRepoFile('vite.config.ts');
  assert.match(viteConfig, /name:\s*['"]vendor-anim['"]/);
  assert.doesNotMatch(viteConfig, /vendor-motion/);
  assert.doesNotMatch(viteConfig, /framer-motion|\bmotion\b/);

  const renderYaml = readRepoFile('render.yaml');
  assert.match(renderYaml, /buildCommand:\s*npm ci --include=dev && npm run build/);
  assert.match(renderYaml, /startCommand:\s*npm start/);
  assert.match(renderYaml, /healthCheckPath:\s*\/api\/health/);
});

test('README.md stays aligned with Node 22.x, build commands, HTTP/WS routes, and runtime env vars', () => {
  const readme = readRepoFile('README.md');
  const appServer = readRepoFile('src/server/appServer.ts');
  const pkg = JSON.parse(readRepoFile('package.json')) as { engines?: { node?: string } };

  assert.equal(pkg.engines?.node, '22.x');
  assert.match(readme, /Node\.js\s+22\.x/);
  assert.doesNotMatch(readme, /Node\.js\s*>=\s*20/);
  assert.doesNotMatch(readme, /--legacy-peer-deps/);
  assert.match(readme, /npm ci --include=dev && npm run build/);
  assert.match(readme, /npm run lint/);
  assert.match(readme, /npm test/);
  assert.match(readme, /npm run build/);
  assert.match(readme, /npm run test:e2e/);

  const routeRegex = /app\.(?:get|post|put|patch|delete)\(\s*['"](\/api\/[^'"]+)['"]/g;
  const serverRoutes = new Set<string>();
  for (const match of appServer.matchAll(routeRegex)) {
    const route = match[1];
    if (!route.includes('*')) {
      serverRoutes.add(route);
    }
  }
  assert.ok(serverRoutes.size >= 11, 'Expected at least 11 explicit /api/* routes in appServer.ts');
  for (const route of serverRoutes) {
    assert.equal(readme.includes(route), true, `README.md is missing endpoint documentation for ${route}`);
  }
  assert.equal(readme.includes('/ws'), true, 'README.md must document WebSocket endpoint /ws');

  const requiredEnvVars = [
    'PORT',
    'NODE_ENV',
    'AUTH_TOKEN_SECRET',
    'ALLOW_EPHEMERAL_AUTH_SECRET',
    'MONGODB_URI',
    'REQUIRE_MONGODB',
    'ALLOW_MONGO_LOCAL_FALLBACK',
    'TRUST_PROXY',
    'ALLOWED_ORIGINS',
    'GEMINI_API_KEY',
    'METERED_TURN_DOMAIN',
    'METERED_API_KEY',
    'CF_TURN_KEY_ID',
    'CF_TURN_API_TOKEN',
    'TURN_URLS',
    'TURN_USERNAME',
    'TURN_CREDENTIAL',
    'RTC_ICE_CONFIG_URL',
  ];
  for (const envVar of requiredEnvVars) {
    assert.equal(readme.includes(envVar), true, `README.md is missing env var documentation for ${envVar}`);
  }
});
