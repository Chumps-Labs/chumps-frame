// Starts what Chumps Frame needs on this computer: the Chumps Motion engine and the app.
// The app runs as it is built, not in Next's developer mode: that watches the whole folder, where the app also keeps its films and
// logs, so every line it wrote reloaded the page. Developers who want it: npm run local -- --dev
// The Qwen model server is started only on request (--qwen), with its own start and stop scripts.
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const local = join(root, '.local');
mkdirSync(local, { recursive: true });

const motion = process.env.CHUMPS_MOTION_REPO || resolve(root, '..', 'motion_saas');
const fallback = join(homedir(), 'Desktop', 'motion_saas');
const engineRepo = [motion, fallback].find((dir) => existsSync(join(dir, 'apps/cli/src/main.ts')));
const chrome = process.env.MGS_CHROME || 'D:/MotionSaaS/cache/chrome/chrome-headless-shell/win64-158.0.8127.107/chrome-headless-shell-win64/chrome-headless-shell.exe';
const qwenScripts = process.env.CHUMPS_QWEN_SCRIPTS || 'D:/llama/qwen4/scripts';

const enginePort = 5110;
const framePort = Number(process.env.FRAME_PORT || 5173);
const engineURL = `http://127.0.0.1:${enginePort}`;
const frameURL = `http://127.0.0.1:${framePort}`;
const qwenURL = 'http://127.0.0.1:8081';

const children = [];
let startedQwen = false;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const up = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2500) })).ok;
  } catch {
    return false;
  }
};

async function wait(url, child, limit = 180_000) {
  const start = Date.now();
  while (Date.now() - start < limit) {
    if (await up(url)) return;
    if (child && child.exitCode !== null) throw new Error(`A service stopped while starting; see the logs in ${local}`);
    await sleep(1000);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

let stopping = false;
/** Runs a service, and runs it again if it ends by itself: a film that was being made goes on from what is already done. */
function start(name, args, env, cwd, ended = []) {
  const log = createWriteStream(join(local, `${name}.log`), { flags: 'a' });
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const began = Date.now();
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  child.on('exit', (code) => {
    if (stopping) return;
    log.write(`\n${new Date().toISOString()} ${name} ended by itself with ${code} (0x${(code ?? 0).toString(16)}) after ${Math.round((Date.now() - began) / 1000)} s\n`);
    children.splice(children.indexOf(child), 1);
    // One that ends at once, or again and again, has a fault that starting it does not cure.
    const lately = [...ended, Date.now()].filter((at) => Date.now() - at < 10 * 60_000);
    if (Date.now() - began < 5000 || lately.length > 5) return console.log(`${name} stopped (${code}); the reason is in ${join(local, `${name}.log`)}`);
    console.log(`${name} stopped (${code}); starting it again`);
    setTimeout(() => !stopping && start(name, args, env, cwd, lately), 1000);
  });
  return child;
}

/** The latest change to anything the app is built from. */
function newest(path) {
  const about = statSync(path, { throwIfNoEntry: false });
  if (!about) return 0;
  if (!about.isDirectory()) return about.mtimeMs;
  return readdirSync(path).reduce((latest, name) => Math.max(latest, newest(join(path, name))), 0);
}
const SOURCES = ['src', 'public', 'package.json', 'package-lock.json', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json'];
const next = join(root, 'node_modules/next/dist/bin/next');

/** Builds the app when it was never built or its code has changed since. */
function build() {
  const built = newest(join(root, '.next/BUILD_ID'));
  if (built && built > Math.max(...SOURCES.map((name) => newest(join(root, name))))) return;
  console.log('Preparing the app after a change (about half a minute)…');
  if (spawnSync(process.execPath, [next, 'build'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true }).status !== 0) throw new Error('The app could not be built; the reason is above.');
}

const script = (file) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(qwenScripts, file)], { stdio: 'inherit' });

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // Next starts helpers of its own, so the whole tree goes.
    if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
    else child.kill();
  }
  if (startedQwen) script('stop.ps1');
}
process.on('SIGINT', () => { stop(); process.exit(0); });
process.on('SIGTERM', () => { stop(); process.exit(0); });

async function main() {
  if (!engineRepo) throw new Error('Set CHUMPS_MOTION_REPO to the folder of the Motion_Graphics repository.');
  if (process.argv.includes('--qwen') && !(await up(`${qwenURL}/health`))) {
    console.log('Starting local Qwen (this takes a minute or two)…');
    startedQwen = script('start.ps1').status === 0;
  }
  let engine;
  if (!(await up(`${engineURL}/v1`))) {
    // What ended it, if it ends by a fault of its own, is written beside the logs.
    engine = start('motion', ['--report-on-fatalerror', '--report-uncaught-exception', `--report-directory=${local}`, 'apps/cli/src/main.ts', 'serve', '--port', String(enginePort)], {
      MGS_HOME: process.env.MGS_HOME || join(local, 'motion'),
      ...(existsSync(chrome) && { MGS_CHROME: chrome }),
    }, engineRepo);
  }
  let frame;
  if (!(await up(`${frameURL}/api/health`))) {
    const dev = process.argv.includes('--dev');
    if (!dev) build();
    frame = start('frame', [next, dev ? 'dev' : 'start', '--hostname', '127.0.0.1', '--port', String(framePort)], {}, root);
  }
  await Promise.all([wait(`${engineURL}/v1`, engine), wait(`${frameURL}/api/health`, frame)]);
  console.log(`\nChumps Frame is ready: ${frameURL}/films`);
  console.log(`Engine: ${engineURL}/v1 from ${engineRepo}`);
  console.log(`Local Qwen: ${(await up(`${qwenURL}/health`)) ? 'running' : 'off (start it with: npm run local -- --qwen)'}`);
  console.log('Keep this window open. Ctrl+C stops what was started here.');
}

main().catch((error) => {
  console.error(error.message);
  stop();
  process.exitCode = 1;
});
