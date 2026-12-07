import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const release = path.join(root, ".local/releases/life-management");
const runtime = path.join(root, ".local/presentation-20261124");
const standalone = path.join(release, ".next/standalone");
const environment = path.join(root, ".env.local");
const url = "http://localhost:3100";
fs.mkdirSync(runtime, { recursive: true });
process.loadEnvFile(environment);
const database = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(database.hostname) || database.pathname !== '/ruleloop_dev') {
  throw new Error('Presentation startup is restricted to the existing local ruleloop_dev database.');
}
if (process.env.BETTER_AUTH_URL !== url) throw new Error('Local auth URL must be http://localhost:3100');
if (!fs.existsSync(path.join(standalone, 'server.js'))) throw new Error('Prepared release build is missing; do not rebuild during the presentation.');

const pgDirectory = path.join(root, '.local/postgres');
if (spawnSync('pg_ctl', ['-D', pgDirectory, 'status'], { stdio: 'ignore' }).status !== 0) {
  const started = spawnSync('pg_ctl', ['-D', pgDirectory, '-l', path.join(root, '.local/postgres.log'), '-o', '-h 127.0.0.1 -p 55432 -k /private/tmp', 'start'], { stdio: 'inherit' });
  if (started.status !== 0) throw new Error('Local PostgreSQL could not start.');
}
async function ready() {
  try {
    const response = await fetch(`${url}/sign-in`, { signal: AbortSignal.timeout(2000) });
    return response.ok && (await response.text()).includes('RuleLoop');
  } catch { return false; }
}
if (!(await ready())) {
  // Standalone bundles intentionally omit these two directories.
  fs.cpSync(path.join(release, '.next/static'), path.join(standalone, '.next/static'), { recursive: true });
  fs.cpSync(path.join(release, 'public'), path.join(standalone, 'public'), { recursive: true });
  const log = fs.openSync(path.join(runtime, 'server.log'), 'a');
  const server = spawn(process.execPath, [`--env-file=${environment}`, path.join(standalone, 'server.js')], {
    cwd: standalone, detached: true, stdio: ['ignore', log, log],
    env: { ...process.env, HOSTNAME: '127.0.0.1', PORT: '3100', NODE_ENV: 'production' },
  });
  fs.writeFileSync(path.join(runtime, 'server.pid'), String(server.pid));
  server.unref();
  fs.closeSync(log);
  let healthy = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await ready()) { healthy = true; break; }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!healthy) throw new Error(`Startup failed. Inspect ${path.join(runtime, 'server.log')}`);
}

// Keep the Mac awake through the requested 16:00 presentation; no permanent setting change.
const until = new Date('2026-11-24T17:00:00+07:00').getTime();
const remainingSeconds = Math.ceil((until - Date.now()) / 1000);
const awakePidPath = path.join(runtime, 'awake.pid');
let awakeRunning = false;
try { process.kill(Number(fs.readFileSync(awakePidPath, 'utf8')), 0); awakeRunning = true; } catch {}
if (remainingSeconds > 0 && !awakeRunning && process.platform === 'darwin') {
  const awake = spawn('/usr/bin/caffeinate', ['-i', '-t', String(remainingSeconds)], { detached: true, stdio: 'ignore' });
  fs.writeFileSync(awakePidPath, String(awake.pid));
  awake.unref();
}
console.log(`RuleLoop 演示已就绪：${url}/`);
console.log('账户 demo@ruleloop.test；密码见 README 与演示说明。');
console.log('服务独立于此终端持续运行。请保持 Mac 开机、不要合盖。');
