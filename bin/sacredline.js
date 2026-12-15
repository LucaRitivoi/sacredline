#!/usr/bin/env node
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { repoRoot, detectMain, readCommits, repoName } = require('../src/git');
const { layout } = require('../src/layout');
const { render } = require('../src/render');
const pkg = require('../package.json');

const HELP = `
  sacredline — see your git history as a glowing branching timeline

  Usage
    $ sacredline [path] [options]

  Options
    -o, --out <file>    Where to write the HTML (default: a temp file)
    -m, --main <name>   Branch to treat as the Sacred Timeline (default: main/master)
    -n, --max <count>   Most recent commits to load (default: 1500)
        --no-open       Don't open the browser, just write the file
    -h, --help          Show this help
    -v, --version       Show the version

  Examples
    $ sacredline
    $ sacredline ../other-repo --main develop
    $ sacredline -o timeline.html --no-open
`;

function parseArgs(argv) {
  const opts = { path: process.cwd(), out: null, main: null, max: 1500, open: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) fail(`Missing value for ${a}`);
      return v;
    };
    if (a === '-h' || a === '--help') {
      process.stdout.write(HELP);
      process.exit(0);
    } else if (a === '-v' || a === '--version') {
      console.log(pkg.version);
      process.exit(0);
    } else if (a === '-o' || a === '--out') opts.out = next();
    else if (a === '-m' || a === '--main') opts.main = next();
    else if (a === '-n' || a === '--max') {
      opts.max = parseInt(next(), 10);
      if (!(opts.max > 0)) fail('--max must be a positive number');
    } else if (a === '--no-open') opts.open = false;
    else if (a.startsWith('-')) fail(`Unknown option ${a}. Try --help.`);
    else opts.path = path.resolve(a);
  }
  return opts;
}

function fail(msg) {
  console.error(`\n  ✖ ${msg}\n`);
  process.exit(1);
}

function openFile(file) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
const args = process.platform === 'win32' ? ['/c', 'start', '', file] : [file];
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const root = repoRoot(opts.path);
  const mainRef = detectMain(root, opts.main);
  const { commits, total, truncated } = readCommits(root, { max: opts.max });
  if (!commits.length) fail('No commits found.');

  const { commits: laid, chains, stats } = layout(commits, mainRef);
  const repo = repoName(root);
  const html = render({
    commits: laid,
    chains,
    stats,
    meta: { repo, main: mainRef.name, total, truncated, generatedAt: Date.now(), version: pkg.version },
  });

  const slug = repo.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'repo';
  const out = opts.out ? path.resolve(opts.out) : path.join(os.tmpdir(), `sacredline-${slug}.html`);
  fs.writeFileSync(out, html);

  const amber = (s) => (process.stdout.isTTY ? `\x1b[38;5;214m${s}\x1b[0m` : s);
  const red = (s) => (process.stdout.isTTY ? `\x1b[38;5;203m${s}\x1b[0m` : s);
  console.log('');
  console.log(amber('  ━━━━━━━━━━━  THE SACRED TIMELINE  ━━━━━━━━━━━'));
  console.log(`  ${repo}  ·  timeline: ${mainRef.name}`);
  console.log(`  ${stats.commits} commits${truncated ? ` (latest of ${total})` : ''} · ${stats.variants} variants · ${stats.merged} merged back · ${stats.nexus} nexus events`);
  if (stats.active) console.log(red(`  ⚠ ${stats.active} active variant${stats.active === 1 ? '' : 's'} detected`));
  console.log(`\n  → ${out}\n`);

  if (opts.open && !openFile(out)) console.log('  (Open that file in your browser.)\n');
}

try {
  main();
} catch (err) {
  if (err.friendly) fail(err.message);
  throw err;
}
