const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const windows = process.platform === 'win32';
const names = ['yt-dlp', 'ffmpeg', 'ffprobe', 'deno'];
const toolsDir = path.join(__dirname, '.tools');

// Existing Windows installs may still have all four verified tools beside server.js.
function localDirectory() {
  if (fs.existsSync(toolsDir)) return toolsDir;
  const legacy = names.every(name => fs.existsSync(path.join(__dirname, name + '.exe')));
  return legacy ? __dirname : toolsDir;
}

function executable(name) {
  return windows ? path.join(localDirectory(), name + '.exe') : name;
}

function install() {
  if (windows) {
    if (process.arch !== 'x64') throw new Error('Automatic setup requires Windows x64.');
    execFileSync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', path.join(__dirname, 'setup.ps1'), '-Destination', localDirectory()
    ], { stdio: 'inherit' });
  }
  for (const name of names) {
    const flag = name.startsWith('ff') ? '-version' : '--version';
    try {
      execFileSync(executable(name), [flag], {stdio: 'ignore', timeout: 30000});
    } catch {
      throw new Error('Cannot run ' + name + '. See README.md for installation instructions.');
    }
  }
}

if (require.main === module) install();
module.exports = { executable, localDirectory, windows };
