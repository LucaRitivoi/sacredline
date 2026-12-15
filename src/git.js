'use strict';

const { execFileSync } = require('child_process');
const path = require('path');

const FIELD = '\x1f';
const RECORD = '\x1e';

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function tryGit(args, cwd) {
  try {
    return git(args, cwd).trim();
  } catch {
    return null;
  }
}

/** Find the repo root, or throw a friendly error. */
function repoRoot(cwd) {
  const root = tryGit(['rev-parse', '--show-toplevel'], cwd);
  if (!root) {
    const err = new Error('Not inside a git repository. Run sacredline from a repo folder (or pass a path).');
    err.friendly = true;
    throw err;
  }
  return root;
}

/** Pick the branch that plays the role of the Sacred Timeline. */
function detectMain(cwd, preferred) {
  const candidates = preferred ? [preferred] : ['main', 'master', 'trunk', 'develop'];
  for (const name of candidates) {
    for (const ref of [`refs/heads/${name}`, `refs/remotes/origin/${name}`, name]) {
      const hash = tryGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);
      if (hash) return { name, hash };
    }
  }
  if (preferred) {
    const err = new Error(`Couldn't find a branch called "${preferred}".`);
    err.friendly = true;
    throw err;
  }
  const hash = tryGit(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], cwd);
  if (!hash) {
    const err = new Error('This repository has no commits yet.');
    err.friendly = true;
    throw err;
  }
  const name = tryGit(['rev-parse', '--abbrev-ref', 'HEAD'], cwd) || 'HEAD';
  return { name, hash };
}

/** Turn git's %D decoration string into labelled refs. */
function parseRefs(decoration) {
  if (!decoration) return [];
  const refs = [];
  for (let part of decoration.split(', ')) {
    part = part.trim();
    if (!part) continue;
    if (part.startsWith('HEAD -> ')) {
      refs.push({ name: 'HEAD', type: 'head' });
      part = part.slice('HEAD -> '.length);
    }
    if (part === 'HEAD') {
      refs.push({ name: 'HEAD', type: 'head' });
    } else if (part.startsWith('tag: ')) {
      refs.push({ name: part.slice(5), type: 'tag' });
    } else if (part.endsWith('/HEAD')) {
      continue; // origin/HEAD is just a pointer, skip the noise
    } else if (part.includes('/') && part.split('/')[0] !== part) {
      // Could be a remote branch (origin/x) or a local branch with a slash (feature/x).
      refs.push({ name: part, type: 'maybe-remote' });
    } else {
      refs.push({ name: part, type: 'branch' });
    }
  }
  return refs;
}

function readCommits(cwd, { max = 1500 } = {}) {
  const remotes = new Set((tryGit(['remote'], cwd) || '').split('\n').filter(Boolean));
  const format = ['%H', '%P', '%an', '%at', '%s', '%D'].join('%x1f') + '%x1e';
  const out = git(
    ['log', '--branches', '--remotes', '--tags', 'HEAD', '--date-order', `--max-count=${max}`, `--format=${format}`],
    cwd,
  );

  const commits = [];
  for (const rec of out.split(RECORD)) {
    const line = rec.replace(/^\n+/, '');
    if (!line) continue;
    const [hash, parents, author, time, subject, deco] = line.split(FIELD);
    const refs = parseRefs(deco).map((r) => {
      if (r.type !== 'maybe-remote') return r;
      return remotes.has(r.name.split('/')[0]) ? { name: r.name, type: 'remote' } : { name: r.name, type: 'branch' };
    });
    commits.push({
      hash,
      parents: parents ? parents.split(' ').filter(Boolean) : [],
      author,
      time: Number(time) * 1000,
      subject,
      refs,
    });
  }

  const total = Number(tryGit(['rev-list', '--count', '--branches', '--remotes', '--tags', 'HEAD'], cwd)) || commits.length;
  return { commits, total, truncated: total > commits.length };
}

function repoName(root) {
  const url = tryGit(['config', '--get', 'remote.origin.url'], root);
  if (url) {
    const m = url.match(/([^/:]+\/[^/]+?)(?:\.git)?\/?$/);
    if (m) return m[1];
  }
  return path.basename(root);
}

module.exports = { repoRoot, detectMain, readCommits, repoName };
