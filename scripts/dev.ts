import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

const procs = [
  spawn(npm, ['--prefix', 'apps/api', 'run', 'dev'], { stdio: 'inherit', shell: isWin }),
  spawn(npm, ['--prefix', 'apps/web', 'run', 'dev'], { stdio: 'inherit', shell: isWin }),
];

const stop = () => {
  for (const p of procs) p.kill();
  process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const p of procs) p.on('exit', (code) => { if (code) stop(); });
