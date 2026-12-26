#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DOMAIN_LABELS,
  VENUE_MATCHERS,
  fixAndFormatBibtex,
  formatGithubAnnotations,
  formatReportText as formatBaseReportText,
} from '../src/index.js';

const VERSION = '1.0.0';
const PREPRINT_TIP = 'Tip: Screen peer-reviewed replacements for preprints at https://vellum-app.samuelzhu.xyz/?utm_source=github_bibtex&utm_medium=cli&utm_campaign=preprint_replace#workspace';

function formatReportText(result, filename = '') {
  const base = formatBaseReportText(result, filename);
  if (result?.stats && (result.stats.preprint > 0 || result.stats.unverified > 0)) {
    return `${base}\n\n${PREPRINT_TIP}`;
  }
  return base;
}

function printHelp() {
  console.log(`cs-bibtex-venue-check v${VERSION}
Zero-dependency BibTeX syntax fixer & 62-venue CS/AI top-venue checker.

Usage:
  cs-bibtex-venue-check <file.bib> [options]
  cat refs.bib | cs-bibtex-venue-check - [options]

Options:
  --fix                  Output cleaned & formatted BibTeX (to stdout unless --out or --in-place is set)
  --out <file>           Write cleaned BibTeX to <file> (implies --fix)
  --in-place, -i         Overwrite the input file with cleaned BibTeX (implies --fix)
  --json                 Emit machine-readable JSON report
  --github-annotations   Emit GitHub Actions ::warning / ::notice annotations
  --strict               Exit with status 1 if any syntax issues, preprints, or unverified venues remain
  --strict-syntax        Exit with status 1 if any syntax issues were found
  --strict-preprints     Exit with status 1 if any arXiv preprints remain
  --no-header            Omit the top comment line from cleaned BibTeX output
  --list-venues          Print all supported canonical CS & AI top venues
  --version, -v          Show version
  --help, -h             Show this help message
`);
}

function printVenues() {
  const byDomain = new Map();
  for (const v of VENUE_MATCHERS) {
    const label = DOMAIN_LABELS[v.domain] || v.domain;
    if (!byDomain.has(label)) byDomain.set(label, []);
    byDomain.get(label).push(v.short);
  }
  console.log(`Supported canonical CS & AI venues (${VENUE_MATCHERS.length} total):`);
  for (const [domain, list] of byDomain.entries()) {
    console.log(`  ${domain.padEnd(12)} ${list.join(', ')}`);
  }
}

function parseArgs(argv) {
  const opts = {
    files: [],
    fix: false,
    inPlace: false,
    out: '',
    json: false,
    githubAnnotations: false,
    strict: false,
    strictSyntax: false,
    strictPreprints: false,
    noHeader: false,
    listVenues: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '-v' || arg === '--version') opts.version = true;
    else if (arg === '--list-venues') opts.listVenues = true;
    else if (arg === '--fix') opts.fix = true;
    else if (arg === '-i' || arg === '--in-place') { opts.inPlace = true; opts.fix = true; }
    else if (arg === '--out') {
      const next = argv[++i];
      if (!next) throw new Error('--out requires a file path.');
      opts.out = next;
      opts.fix = true;
    } else if (arg === '--json') opts.json = true;
    else if (arg === '--github-annotations') opts.githubAnnotations = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--strict-syntax') opts.strictSyntax = true;
    else if (arg === '--strict-preprints') opts.strictPreprints = true;
    else if (arg === '--no-header') opts.noHeader = true;
    else if (arg.startsWith('-') && arg !== '-') throw new Error(`Unknown option: ${arg}`);
    else opts.files.push(arg);
  }
  return opts;
}

function readInput(target) {
  if (target === '-') {
    return { name: 'stdin', content: readFileSync(0, 'utf8') };
  }
  const abs = resolve(target);
  return { name: target, abs, content: readFileSync(abs, 'utf8') };
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }

  if (opts.version) {
    console.log(VERSION);
    return;
  }
  if (opts.help) {
    printHelp();
    return;
  }
  if (opts.listVenues) {
    printVenues();
    return;
  }

  const targets = opts.files.length ? opts.files : (!process.stdin.isTTY ? ['-'] : []);
  if (!targets.length) {
    printHelp();
    process.exit(2);
  }
  if (opts.out && targets.length > 1) {
    console.error('Error: --out can only be used with a single input file.');
    process.exit(2);
  }

  let shouldFail = false;
  const jsonReports = [];

  for (const target of targets) {
    let input;
    try {
      input = readInput(target);
    } catch (err) {
      console.error(`Error reading "${target}": ${err.message}`);
      process.exit(2);
    }

    const result = fixAndFormatBibtex(input.content, {
      ...(opts.noHeader ? { headerComment: '' } : {}),
    });

    if (opts.inPlace) {
      if (target === '-') {
        console.error('Error: --in-place cannot be used with stdin.');
        process.exit(2);
      }
      writeFileSync(input.abs, result.formatted, 'utf8');
    } else if (opts.out) {
      writeFileSync(resolve(opts.out), result.formatted, 'utf8');
    }

    if (opts.json) {
      jsonReports.push({ file: input.name, ...result });
    } else if (opts.githubAnnotations) {
      const ann = formatGithubAnnotations(result, input.name);
      if (ann) console.log(ann);
    } else if (opts.fix && !opts.out && !opts.inPlace) {
      process.stdout.write(result.formatted);
    } else {
      console.log(formatReportText(result, input.name));
      if (opts.inPlace) console.log(`\nWrote cleaned BibTeX to ${input.name}`);
      else if (opts.out) console.log(`\nWrote cleaned BibTeX to ${opts.out}`);
      if (targets.length > 1) console.log('');
    }

    if (opts.strict && (result.stats.fixes > 0 || result.stats.preprint > 0 || result.stats.unverified > 0)) {
      shouldFail = true;
    }
    if (opts.strictSyntax && result.stats.fixes > 0) {
      shouldFail = true;
    }
    if (opts.strictPreprints && result.stats.preprint > 0) {
      shouldFail = true;
    }
  }

  if (opts.json) {
    console.log(JSON.stringify(jsonReports.length === 1 ? jsonReports[0] : jsonReports, null, 2));
  }

  if (shouldFail) process.exit(1);
}

main();
