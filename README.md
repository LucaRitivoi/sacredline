<div align="center">

# sacredline

**See your git history as a glowing, branching sci‑fi timeline.**

One command. Zero dependencies. Works on any repo.

![sacredline running on the Express repo](docs/demo.gif)
https://lucaritivoi.github.io/sacredline/
</div>

```bash
npx sacredline
```

Run it inside any git repository and your browser opens on an animated map of its history:

- 🟠 **The Sacred Timeline:** your main branch, glowing down the middle
- 🌈 **Variants:** every branch that split off, drawn as strands that fork away and merge back in
- 🔴 **Active variants:** branches that haven't been merged yet, pulsing red
- ◆ **Nexus events:** merges, where variants rejoin the timeline
- 📋 **Variance report:** commits, variants, merges, contributors, at a glance

It even finds branches that were **merged and deleted** years ago and labels them by name, using their merge commits.

## Install

No install needed:

```bash
npx sacredline
```

Or install it globally:

```bash
npm install -g sacredline
sacredline
```

Requires Node 16+ and git.

## Usage

```bash
sacredline [path] [options]
```

| Option | What it does |
| --- | --- |
| `-o, --out <file>` | Where to write the HTML (default: a temp file) |
| `-m, --main <name>` | Branch to treat as the Sacred Timeline (default: `main`, then `master`, `trunk`, `develop`) |
| `-n, --max <count>` | How many recent commits to load (default: 1500) |
| `--no-open` | Write the file without opening the browser |
| `-h, --help` | Show help |

Examples:

```bash
sacredline                         # the repo you're in
sacredline ../some-other-repo      # another repo
sacredline --main develop          # use develop as the main timeline
sacredline -o timeline.html        # save a shareable file
```

The output is a **single self‑contained HTML file**: no server and no network requests. Send it to a teammate or drop it on GitHub Pages.

## Controls

| | |
| --- | --- |
| Drag | Pan |
| Scroll | Zoom (Shift + scroll pans sideways) |
| Hover a commit | See the message, author, date, and refs |
| Click a commit | Copy its hash |
| `F` | Fit the whole history |
| `L` | Jump to the latest commits |
| `R` | Replay the timeline animation |

## How it works

1. Reads your history with `git log` (local branches, remote branches, and tags).
2. Follows the first parents of your main branch to build the Sacred Timeline.
3. Rebuilds every other branch as a strand: it walks back from each merge's second parent (which recovers deleted branches), then from each open branch tip.
4. Packs the strands into lanes above and below the main timeline, so branches that don't overlap in time can share a lane.
5. Renders everything as a glowing SVG in a single HTML file.

All of it runs locally. Your code never leaves your machine.

## Try it without a repo

```bash
git clone https://github.com/LucaRitivoi/sacredline
cd sacredline
npm run demo     # builds a small branchy demo repo and opens it
```

## Contributing

Ideas and PRs are welcome. Some things on the list:

- [ ] Light "TV static" theme and other color themes
- [ ] Filter by author or date range
- [ ] Export to PNG / animated GIF
- [ ] Live mode that updates as you commit
- [ ] Highlight the path of a single commit back to the root

## License

MIT
