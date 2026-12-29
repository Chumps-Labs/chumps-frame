// Starts what Chumps Frame needs on this computer: the Chumps Motion engine and the app.
// The Qwen model server is started only on request (--qwen), with its own start and stop scripts.
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync } from 'node:fs';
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

function start(name, args, env, cwd) {
  const log = createWriteStream(join(local, `${name}.log`), { flags: 'a' });
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  child.on('exit', (code) => console.log(`${name} stopped (${code})`));
  return child;
}

const script = (file) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(qwenScripts, file)], { stdio: 'inherit' });

let stopping = false;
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
    engine = start('motion', ['apps/cli/src/main.ts', 'serve', '--port', String(enginePort)], {
      MGS_HOME: process.env.MGS_HOME || join(local, 'motion'),
      ...(existsSync(chrome) && { MGS_CHROME: chrome }),
    }, engineRepo);
  }
  let frame;
  if (!(await up(`${frameURL}/api/health`))) {
    frame = start('frame', [join(root, 'node_modules/next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', String(framePort)], {}, root);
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
