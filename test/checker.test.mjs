import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  SAMPLE_BIBTEX,
  VENUE_MATCHERS,
  fixAndFormatBibtex,
  formatGithubAnnotations,
  formatReportText,
  parseBibtex,
  verifyVenue,
} from '../src/index.js';

const CLI_PATH = resolve(import.meta.dirname, '../bin/cli.js');

test('has at least 62 canonical CS/AI/Science venue matchers', () => {
  assert.ok(VENUE_MATCHERS.length >= 62, `expected >=62 venues, got ${VENUE_MATCHERS.length}`);
});

test('fixes missing comma, unclosed entry brace, duplicate key, bare &/% and extracts arXiv eprint', () => {
  const res = fixAndFormatBibtex(SAMPLE_BIBTEX);
  assert.equal(res.stats.total, 4);
  assert.equal(res.stats.verified, 2);
  assert.equal(res.stats.preprint, 1);
  assert.equal(res.stats.unverified, 1);
  assert.ok(res.stats.fixes >= 5, `expected >=5 auto-fixes, got ${res.stats.fixes}`);

  assert.ok(res.formatted.includes('Speculative Decoding \\& 100\\% Lossless Sampling'));
  assert.ok(res.formatted.includes('eprint = {2406.16858}'));
  assert.ok(res.formatted.includes('archivePrefix = {arXiv}'));
  assert.ok(res.entries.some(e => e.key === 'leviathan2023fasta'));

  // Re-parsing cleaned output produces zero syntax issues
  const second = fixAndFormatBibtex(res.formatted);
  assert.equal(second.stats.fixes, 0);
  assert.equal(second.stats.total, 4);
});

test('preserves & and % inside URL and DOI fields without escaping', () => {
  const bib = `@inproceedings{urltest2025,
  title = {Benchmarks & 50% Speedup},
  booktitle = {NeurIPS},
  year = {2025},
  url = {https://example.org/paper?a=1&b=2%20test}
}`;
  const res = fixAndFormatBibtex(bib);
  assert.ok(res.formatted.includes('title = {Benchmarks \\& 50\\% Speedup}'));
  assert.ok(res.formatted.includes('url = {https://example.org/paper?a=1&b=2%20test}'));
});

test('verifies top venues across domains and DBLP keys while rejecting workshops and findings', () => {
  assert.equal(verifyVenue({ key: 'a', fields: { booktitle: 'Proceedings of CVPR' } }).venue, 'CVPR');
  assert.equal(verifyVenue({ key: 'b', fields: { booktitle: 'Conference on Robot Learning (CoRL)' } }).venue, 'CoRL');
  assert.equal(verifyVenue({ key: 'c', fields: { booktitle: 'USENIX OSDI' } }).venue, 'OSDI');
  assert.equal(verifyVenue({ key: 'd', fields: { journal: 'Nature' } }).venue, 'Nature');
  assert.equal(verifyVenue({ key: 'DBLP:conf/iclr/Asai24', fields: {} }).venue, 'ICLR');

  const workshop = verifyVenue({ key: 'w', fields: { booktitle: 'NeurIPS Workshop on Agents' } });
  assert.equal(workshop.status, 'unverified');
  assert.match(workshop.reason, /Workshop/i);

  const findings = verifyVenue({ key: 'f', fields: { booktitle: 'Findings of EMNLP' } });
  assert.equal(findings.status, 'unverified');

  const preprint = verifyVenue({ key: 'p', fields: { journal: 'CoRR', eprint: '2501.00001' } });
  assert.equal(preprint.status, 'preprint');
});

test('synthesizes citation key when omitted', () => {
  const parsed = parseBibtex(`@inproceedings{
  title = {FlashAttention: Fast and Memory-Efficient Exact Attention},
  author = {Tri Dao and Daniel Y. Fu},
  booktitle = {NeurIPS},
  year = {2022}
}`);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].key, 'dao2022flashattention');
  assert.ok(parsed.issues.some(i => i.type === 'missing_key'));
});

test('formats human report and GitHub Actions annotations', () => {
  const res = fixAndFormatBibtex(SAMPLE_BIBTEX);
  const text = formatReportText(res, 'refs.bib');
  assert.match(text, /4 entries \| 2 verified top CS \| 1 arXiv preprints \| 1 unverified/);
  const ann = formatGithubAnnotations(res, 'refs.bib');
  assert.match(ann, /::warning file=refs\.bib/);
  assert.match(ann, /::notice file=refs\.bib/);
});

test('CLI supports --json, --fix --out, --strict, --list-venues, and stdin', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-bibtex-test-'));
  try {
    const inFile = join(dir, 'sample.bib');
    const outFile = join(dir, 'clean.bib');
    writeFileSync(inFile, SAMPLE_BIBTEX, 'utf8');

    const jsonRaw = execFileSync(process.execPath, [CLI_PATH, inFile, '--json'], { encoding: 'utf8' });
    const parsed = JSON.parse(jsonRaw);
    assert.equal(parsed.stats.total, 4);
    assert.equal(parsed.stats.verified, 2);

    execFileSync(process.execPath, [CLI_PATH, inFile, '--fix', '--out', outFile], { encoding: 'utf8' });
    const cleaned = readFileSync(outFile, 'utf8');
    assert.ok(cleaned.includes('archivePrefix = {arXiv}'));

    // Stdin mode
    const stdinOut = execFileSync(process.execPath, [CLI_PATH, '-', '--json'], {
      input: cleaned,
      encoding: 'utf8',
    });
    const stdinParsed = JSON.parse(stdinOut);
    assert.equal(stdinParsed.stats.fixes, 0);

    // --strict fails when preprints / unverified entries remain
    assert.throws(() => {
      execFileSync(process.execPath, [CLI_PATH, inFile, '--strict'], { encoding: 'utf8', stdio: 'pipe' });
    }, (err) => err.status === 1);

    // --list-venues prints canonical venues
    const venuesOut = execFileSync(process.execPath, [CLI_PATH, '--list-venues'], { encoding: 'utf8' });
    assert.match(venuesOut, /NeurIPS/);
    assert.match(venuesOut, /OSDI/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
