#!/usr/bin/env node
// Wraps `next dev`, translating `--host`/`--host=<value>` into the
// `-H/--hostname` flag Next's CLI actually accepts (it has no `--host` option).
import { spawn } from 'node:child_process';

const input = process.argv.slice(2);
const args = [];
let hasPort = false;

for (let i = 0; i < input.length; i++) {
  const arg = input[i];

  if (arg === '--host') {
    args.push('-H', input[++i]);
  } else if (arg.startsWith('--host=')) {
    args.push('-H', arg.slice('--host='.length));
  } else {
    if (arg === '-p' || arg === '--port' || arg.startsWith('--port=')) {
      hasPort = true;
    }
    args.push(arg);
  }
}

if (!hasPort) {
  args.push('-p', '3002');
}

const child = spawn('npx', ['next', 'dev', ...args], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
