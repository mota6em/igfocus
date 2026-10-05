import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const CHROME =
  process.env.CHROME_PATH ?? '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe';
const SIZE = [1080, 1350];

const folder = process.argv[2];
if (!folder) {
  console.error('usage: node tools/gen-post.mjs posts/<folder> [slide-number ...]');
  process.exit(1);
}
const post = path.resolve(folder);
const src = path.join(post, 'src');
const out = path.join(post, 'slides');
fs.mkdirSync(out, { recursive: true });

const only = process.argv.slice(3);
const slides = fs
  .readdirSync(src)
  .filter((file) => /^\d{2}-.*\.html$/.test(file))
  .sort()
  .filter((file) => !only.length || only.includes(file.slice(0, 2)));

function windowsPath(unixPath) {
  return unixPath
    .replace(/^\/mnt\/([a-z])\//, (_, drive) => `${drive.toUpperCase()}:\\`)
    .split('/')
    .join('\\');
}

function check(file) {
  const head = Buffer.alloc(33);
  const fd = fs.openSync(file, 'r');
  fs.readSync(fd, head, 0, 33, 0);
  fs.closeSync(fd);
  const width = head.readUInt32BE(16);
  const height = head.readUInt32BE(20);
  if (width !== SIZE[0] || height !== SIZE[1]) {
    throw new Error(`${path.basename(file)} is ${width}×${height}, wanted ${SIZE.join('×')}`);
  }
}

for (const file of slides) {
  const png = path.join(out, `${file.slice(0, 2)}.png`);
  await run(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--virtual-time-budget=6000',
    `--screenshot=${windowsPath(png)}`,
    `--window-size=${SIZE.join(',')}`,
    `file:///${windowsPath(path.join(src, file)).replace(/\\/g, '/')}`,
  ]);
  check(png);
  const kb = (fs.statSync(png).size / 1024).toFixed(0);
  console.log(`wrote ${path.relative(process.cwd(), png)}  ${SIZE.join('×')}  ${kb} kB`);
}
