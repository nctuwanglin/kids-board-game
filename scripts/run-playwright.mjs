import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const playwrightCli = resolve(dirname(require.resolve('playwright/package.json')), 'cli.js');
const environment = { ...process.env };
delete environment.NO_COLOR;

const child = spawn(
  process.execPath,
  [playwrightCli, ...process.argv.slice(2)],
  { env: environment, stdio: 'inherit' },
);
const forwardedSignals = process.platform === 'win32'
  ? ['SIGINT', 'SIGTERM']
  : ['SIGHUP', 'SIGINT', 'SIGTERM'];
let receivedSignal;

function forwardSignal(signal) {
  receivedSignal = signal;
  if (!child.killed) child.kill(signal);
}

for (const signal of forwardedSignals) {
  process.once(signal, forwardSignal);
}

function removeSignalHandlers() {
  for (const signal of forwardedSignals) {
    process.removeListener(signal, forwardSignal);
  }
}

child.once('error', (error) => {
  removeSignalHandlers();
  console.error(error);
  process.exitCode = 1;
});

child.once('exit', (code, signal) => {
  removeSignalHandlers();
  const finalSignal = receivedSignal ?? signal;
  if (finalSignal) {
    process.kill(process.pid, finalSignal);
    return;
  }
  process.exitCode = code ?? 1;
});
