# cs-bibtex-venue-check

[![License: MIT](https://img.shields.io/badge/License-MIT-0e2833.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-3c873a.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#)

A zero-dependency **BibTeX syntax fixer** and **62-venue Computer Science & AI top-venue checker** (CLI, ESM library, GitHub Actions linter, and offline browser UI).

Built to catch messy `.bib` files before NeurIPS, ICML, ICLR, ACL, CVPR, CoRL, OSDI, or camera-ready deadlines—without uploading your manuscript bibliography to any external server.

## What It Checks & Fixes

### 1. Automatic BibTeX Syntax Repair
- Inserts missing commas after citation keys or fields
- Repairs unmatched braces (`{` / `}`) and missing entry closing braces
- Deduplicates colliding citation keys (`key` → `keya`, `keyb`, …) and synthesizes missing keys
- Escapes bare `&` and `%` inside text fields while keeping `url`, `doi`, and `eprint` untouched
- Extracts missing `eprint` and `archivePrefix = {arXiv}` fields from raw `arxiv.org` URLs or `10.48550/arXiv.*` DOIs
- Canonicalizes field order and sorts entries cleanly by year descending

### 2. Canonical CS & AI Top-Venue Verification (62 Venues)
- Recognizes **62 peer-reviewed conferences and journals** across AI/ML, CV, NLP, Robotics, Graphics, Systems, Security, PL, SE, Databases, HCI, Web/DM, and general Science—matching both `booktitle`/`journal` strings and DBLP keys (`DBLP:conf/iclr/...`)
- Flags **arXiv / CoRR preprints** that still lack peer-reviewed venue metadata
- Explicitly distinguishes **non-archival tracks** (Workshops, Findings, Demos, Tutorials, Under Review, Rejected, Withdrawn, Doctoral Consortium) from main conference proceedings

## Quick Start

### CLI (Node.js 18+, zero dependencies)

```bash
# Run directly from GitHub via npx (no local install needed)
npx github:Simon-byte-png/cs-bibtex-venue-check references.bib

# Or clone locally
git clone https://github.com/Simon-byte-png/cs-bibtex-venue-check.git
cd cs-bibtex-venue-check
node bin/cli.js references.bib
```

Common flags:

```bash
# Inspect and write cleaned BibTeX to a new file
node bin/cli.js references.bib --fix --out references.clean.bib

# Rewrite in place
node bin/cli.js references.bib --in-place

# Pipe via stdin & get machine-readable JSON
cat references.bib | node bin/cli.js - --json

# Fail CI if syntax issues or arXiv preprints remain
node bin/cli.js references.bib --strict-syntax --strict-preprints

# Emit GitHub Actions annotations on pull requests
node bin/cli.js references.bib --github-annotations

# List all 62 supported venues by domain
node bin/cli.js --list-venues
```

### Example Output

```text
File: sample.bib
Summary: 4 entries | 2 verified top CS | 1 arXiv preprints | 1 unverified | 6 syntax auto-fixes

  [UNVERIFIED] smith2025workshop 2025 | NeurIPS Workshop on Synthetic Agents — Workshop or non-archival track
  [VERIFIED] asai2024selfrag 2024 | ICLR (AI / ML)
  [PREPRINT] leviathan2023fasta 2024 | arXiv (Preprint) — Preprint without verified top-venue proceedings
  [VERIFIED] leviathan2023fast 2023 | ICML (AI / ML)

Auto-fixes:
  - [missing_comma] Inserted missing comma after "title" in leviathan2023fast.
  - [unmatched_brace] Added missing closing "}" on entry asai2024selfrag.
  - [unescaped_char] Escaped bare "&" or "%" inside "title" of leviathan2023fast.
  - [missing_eprint] Extracted arXiv eprint "2211.17192" and archivePrefix for leviathan2023fast.
  - [duplicate_key] Renamed duplicate citation key "leviathan2023fast" to "leviathan2023fasta".
  - [missing_eprint] Extracted arXiv eprint "2406.16858" and archivePrefix for leviathan2023fasta.
```

### GitHub Actions (Paper Repository Linting)

Add a lightweight workflow to your LaTeX paper repository to catch broken BibTeX and unverified preprints automatically on every push:

```yaml
name: BibTeX Venue Check
on: [push, pull_request]
jobs:
  bibtex:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx --yes github:Simon-byte-png/cs-bibtex-venue-check references.bib --github-annotations --strict-syntax
```

### Programmatic ESM API

```js
import { fixAndFormatBibtex, verifyVenue } from 'cs-bibtex-venue-check';

const result = fixAndFormatBibtex(rawBibtexString);
console.log(result.stats);     // { total, verified, preprint, unverified, fixes }
console.log(result.formatted); // Cleaned .bib text
```

### Offline Browser UI

Open `docs/index.html` over any local static server (e.g. `python3 -m http.server 8000` from the repo root and visit `http://localhost:8000/docs/`) to run the exact same checker locally in your browser with zero build step.

## Covered Top Venues (62+)

| Area | Canonical Venues |
|---|---|
| **AI / ML** | NeurIPS, ICML, ICLR, COLM, AAAI, IJCAI, AISTATS, UAI, JMLR, TMLR, Nature Machine Intelligence |
| **Computer Vision** | CVPR, ICCV, ECCV, TPAMI, IJCV |
| **NLP** | ACL, EMNLP, NAACL, TACL |
| **Robotics** | CoRL, RSS, ICRA, IROS, IJRR, T-RO, RA-L, Science Robotics |
| **Systems & Arch** | OSDI, SOSP, NSDI, MLSys, EuroSys, ASPLOS, ISCA, MICRO, HPCA, SIGCOMM |
| **Security** | USENIX Security, CCS, IEEE S&P, NDSS |
| **Graphics** | SIGGRAPH, SIGGRAPH Asia, TOG |
| **PL / SE / DB** | PLDI, POPL, PACMPL, ICSE, FSE, ASE, VLDB, SIGMOD |
| **HCI & Web / DM** | CHI, UIST, KDD, WWW, WSDM |
| **CS & Science** | ACM Computing Surveys (CSUR), Nature, Science, Nature Communications, PNAS |

## Origin & Hosted Web Version

This tool was extracted and open-sourced under the MIT license from **[Vellum](https://vellum.samuelzhu.xyz/?utm_source=github_bibtex&utm_medium=readme&utm_campaign=cs_bibtex_venue_check)**.

- **Hosted zero-login web checker**: [vellum.samuelzhu.xyz/tools/bibtex-venue-check](https://vellum.samuelzhu.xyz/tools/bibtex-venue-check?utm_source=github_bibtex&utm_medium=readme&utm_campaign=cs_bibtex_venue_check)
- **60 free scientometric CS & AI Field Guides** (with ordered syllabi and BibTeX exports): [vellum.samuelzhu.xyz/guides](https://vellum.samuelzhu.xyz/guides?utm_source=github_bibtex&utm_medium=readme&utm_campaign=cs_bibtex_venue_check)

## License

[MIT](./LICENSE) © 2026 Xingyu Zhu
