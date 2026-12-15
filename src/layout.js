'use strict';

/**
 * Turns a list of commits into "strands" (branch chains) laid out on lanes.
 *
 * - The main branch's first-parent history is the Sacred Timeline (lane 0).
 * - Every other line of work is a variant: a chain of commits that forks off
 *   another strand and (maybe) merges back into it.
 * - Variants get lanes above and below the main timeline, packed so strands
 *   that don't overlap in time can share a lane.
 */

function mergedBranchName(subject) {
  if (!subject) return null;
  let m = subject.match(/^Merge (?:remote-tracking )?branch '([^']+)'/);
  if (m) return m[1];
  m = subject.match(/^Merge pull request #\d+ from [^/\s]+\/(\S+)/);
  if (m) return m[1];
  m = subject.match(/^Merge branch "([^"]+)"/);
  if (m) return m[1];
  return null;
}

function layout(commitsNewestFirst, main) {
  const commits = commitsNewestFirst.slice().reverse(); // oldest first: index = x
  const byHash = new Map();
  commits.forEach((c, i) => {
    c.x = i;
    byHash.set(c.hash, c);
  });

  const chainOf = new Map();
  const chains = [];

  function walk(tip, name, fromRef) {
    if (!byHash.has(tip) || chainOf.has(tip)) return null;
    const chain = { id: chains.length, name, fromRef, hashes: [] };
    let h = tip;
    while (h && byHash.has(h) && !chainOf.has(h)) {
      chainOf.set(h, chain.id);
      chain.hashes.push(h);
      h = byHash.get(h).parents[0];
    }
    chain.hashes.reverse();
    chain.forkFrom = h && byHash.has(h) ? h : null;
    chains.push(chain);
    return chain;
  }

  // 1. The Sacred Timeline.
  walk(main.hash, main.name, true);

  // 2. Branches that were merged back. Walking from each merge's second parent
  //    recovers the branch as it was when it landed, even if it was deleted.
  //    These go before live branch tips so a still-open branch that was cut
  //    from a merged one doesn't steal the merged branch's commits.
  let progress = true;
  while (progress) {
    progress = false;
    for (let i = commits.length - 1; i >= 0; i--) {
      const c = commits[i];
      if (c.parents.length < 2 || !chainOf.has(c.hash)) continue;
      for (let p = 1; p < c.parents.length; p++) {
        const tipCommit = byHash.get(c.parents[p]);
        if (!tipCommit || chainOf.has(tipCommit.hash)) continue;
        const ref = tipCommit.refs.find((r) => r.type === 'branch') || tipCommit.refs.find((r) => r.type === 'remote');
        if (walk(tipCommit.hash, ref ? ref.name : mergedBranchName(c.subject), Boolean(ref))) progress = true;
      }
    }
  }

  // 3. Every named branch tip still open (local first, then remote), newest first.
  const tips = [];
  for (const c of commits) {
    for (const r of c.refs) {
      if (r.type === 'branch' || r.type === 'remote') tips.push({ hash: c.hash, name: r.name, type: r.type, time: c.time });
    }
  }
  tips.sort((a, b) => (a.type === b.type ? b.time - a.time : a.type === 'branch' ? -1 : 1));
  for (const t of tips) walk(t.hash, t.name, true);

  // 4. Anything left (e.g. history reachable only through tags).
  for (let i = commits.length - 1; i >= 0; i--) walk(commits[i].hash, null, false);

  // Where does each chain merge back?
  const mergeInto = new Map();
  for (const c of commits) {
    for (let p = 1; p < c.parents.length; p++) {
      const id = chainOf.get(c.parents[p]);
      if (id === undefined) continue;
      const chain = chains[id];
      if (chain.hashes[chain.hashes.length - 1] === c.parents[p] && !mergeInto.has(id)) {
        mergeInto.set(id, c.hash);
        if (!chain.name) chain.name = mergedBranchName(c.subject);
      }
    }
  }

  // Spans in x.
  for (const chain of chains) {
    const first = byHash.get(chain.hashes[0]);
    const last = byHash.get(chain.hashes[chain.hashes.length - 1]);
    chain.start = chain.forkFrom ? byHash.get(chain.forkFrom).x : first.x;
    chain.mergeInto = mergeInto.get(chain.id) || null;
    chain.end = chain.mergeInto ? byHash.get(chain.mergeInto).x : last.x;
    chain.isMain = chain.id === 0;
    chain.merged = Boolean(chain.mergeInto);
    const tipRefs = last.refs.filter((r) => r.type === 'branch' || r.type === 'remote');
    chain.active = !chain.isMain && !chain.merged && tipRefs.length > 0;
    // Reserve room on the lane for the tip's label so neighbours don't collide with it.
    if (!chain.merged && tipRefs.length) {
      const text = tipRefs.slice(0, 2).map((r) => r.name).join(', ') + (chain.active ? '  ⚠ VARIANT · ' : '');
      chain.end += Math.ceil((text.length * 6.4 + 40) / 30);
    }
  }

  // Lane packing. Main is lane 0; variants alternate above / below.
  const occupied = new Map(); // lane -> [[start, end], ...]
  const fits = (lane, s, e) => (occupied.get(lane) || []).every(([a, b]) => e + 1 < a || s > b + 1);
  const claim = (lane, s, e) => {
    if (!occupied.has(lane)) occupied.set(lane, []);
    occupied.get(lane).push([s, e]);
  };
  chains[0].lane = 0;
  claim(0, -Infinity, Infinity);

  const order = chains.slice(1).sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  for (const chain of order) {
    // Prefer the side of the strand it forked from, so families stay together.
    const parentChain = chain.forkFrom ? chains[chainOf.get(chain.forkFrom)] : null;
    const parentLane = parentChain && parentChain.lane !== undefined ? parentChain.lane : 0;
    const side = parentLane < 0 ? -1 : parentLane > 0 ? 1 : null;
    let lane = null;
    for (let d = 1; lane === null; d++) {
      const tries = side === -1 ? [-d, d] : side === 1 ? [d, -d] : [d, -d];
      for (const l of tries) {
        if (fits(l, chain.start, chain.end)) {
          lane = l;
          break;
        }
      }
    }
    chain.lane = lane;
    claim(lane, chain.start, chain.end);
  }

  // Flatten for the renderer.
  const index = new Map(commits.map((c, i) => [c.hash, i]));
  const outCommits = commits.map((c) => ({
    h: c.hash,
    x: c.x,
    lane: chains[chainOf.get(c.hash)].lane,
    chain: chainOf.get(c.hash),
    a: c.author,
    t: c.time,
    s: c.subject,
    refs: c.refs,
    p: c.parents.map((p) => (index.has(p) ? index.get(p) : -1)),
  }));

  const outChains = chains.map((c) => ({
    id: c.id,
    name: c.name,
    lane: c.lane,
    start: c.start,
    end: c.end,
    isMain: c.isMain,
    merged: c.merged,
    active: c.active,
    count: c.hashes.length,
    tip: index.get(c.hashes[c.hashes.length - 1]),
  }));

  const merges = outCommits.filter((c) => c.p.length > 1).length;
  const stats = {
    commits: outCommits.length,
    variants: outChains.length - 1,
    merged: outChains.filter((c) => c.merged).length,
    active: outChains.filter((c) => c.active).length,
    nexus: merges + outChains.filter((c) => !c.isMain).length,
    merges,
    authors: new Set(outCommits.map((c) => c.a)).size,
  };

  return { commits: outCommits, chains: outChains, stats };
}

module.exports = { layout, mergedBranchName };
