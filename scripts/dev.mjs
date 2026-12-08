// Runs the API server and the Vite dev server together.
import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const procs = [
  spawn(process.execPath, ['--watch', 'server/index.js'], { stdio: 'inherit' }),
  spawn(isWin ? 'npm.cmd' : 'npm', ['--prefix', 'client', 'run', 'dev'], { stdio: 'inherit', shell: isWin }),
];

const stop = () => { for (const p of procs) p.kill(); process.exit(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const p of procs) p.on('exit', (code) => { if (code) stop(); });
