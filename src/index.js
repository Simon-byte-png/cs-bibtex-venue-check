import { DBLP_KEY_MAP, DOMAIN_LABELS, REJECTED_TRACK, VENUE_MATCHERS } from './venues.js';

export { DBLP_KEY_MAP, DOMAIN_LABELS, REJECTED_TRACK, VENUE_MATCHERS };

const NON_ESCAPE_FIELDS = new Set([
  'url',
  'doi',
  'eprint',
  'archiveprefix',
  'primaryclass',
  'pdf',
  'file',
  'biburl',
]);

const FIELD_ORDER = [
  'title',
  'author',
  'booktitle',
  'journal',
  'year',
  'volume',
  'number',
  'pages',
  'publisher',
  'series',
  'doi',
  'eprint',
  'archiveprefix',
  'primaryclass',
  'url',
  'howpublished',
  'note',
];

const FIELD_CANONICAL_NAME = {
  archiveprefix: 'archivePrefix',
  primaryclass: 'primaryClass',
};

export const SAMPLE_BIBTEX = [
  '@inproceedings{leviathan2023fast,',
  '  title = {Fast Inference from Transformers via Speculative Decoding & 100% Lossless Sampling}',
  '  author = {Yaniv Leviathan and Matan Kalman and Yossi Matias},',
  '  booktitle = {Proceedings of the 40th International Conference on Machine Learning (ICML)},',
  '  year = {2023},',
  '  url = {https://arxiv.org/abs/2211.17192}',
  '}',
  '',
  '@inproceedings{asai2024selfrag,',
  '  title = {Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection},',
  '  author = {Akari Asai and Zeqiu Wu and Yizhong Wang and Avirup Sil and Hannaneh Hajishirzi},',
  '  booktitle = {International Conference on Learning Representations (ICLR)},',
  '  year = {2024},',
  '  url = {https://openreview.net/forum?id=hSyW5go0v8}',
  '',
  '@misc{leviathan2023fast,',
  '  title = {EAGLE-2: Faster Inference of Language Models with Dynamic Draft Trees},',
  '  author = {Yuhui Li and Fangyun Wei and Chao Zhang and Hongyang Zhang},',
  '  year = {2024},',
  '  howpublished = {https://arxiv.org/abs/2406.16858}',
  '}',
  '',
  '@inproceedings{smith2025workshop,',
  '  title = {Preliminary Notes on Toy Agent Benchmarks},',
  '  author = {Alex Smith and Dana Lee},',
  '  booktitle = {NeurIPS Workshop on Synthetic Agents},',
  '  year = {2025}',
  '}',
].join('\n');

function stripOuterBraces(text) {
  let s = String(text || '').trim();
  while (s.length >= 2 && s[0] === '{' && s[s.length - 1] === '}') {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '{') depth++;
      else if (s[i] === '}') {
        depth--;
        if (depth === 0) { wrapsAll = false; break; }
      }
    }
    if (wrapsAll) s = s.slice(1, -1).trim();
    else break;
  }
  return s;
}

export function plainText(value) {
  return stripOuterBraces(String(value || ''))
    .replace(/\\([&%$#_{}])/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractArxivIdFromText(text) {
  const s = String(text || '');
  const m = s.match(/arxiv\.org\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(?:v\d+)?(?:\.pdf)?/i)
    || s.match(/\barxiv(?:\s*preprint)?\s*[:\s]+((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(?:v\d+)?/i)
    || s.match(/10\.48550\/arxiv\.(\d{4}\.\d{4,5})(?:v\d+)?/i);
  return m ? m[1] : '';
}

function escapeBareLatexChars(value) {
  const s = String(value || '');
  let changed = false;
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ((ch === '&' || ch === '%') && (i === 0 || s[i - 1] !== '\\')) {
      out += '\\' + ch;
      changed = true;
    } else {
      out += ch;
    }
  }
  return { value: out, changed };
}

function balanceBraces(value) {
  const s = String(value || '');
  let depth = 0;
  let fixed = '';
  let hadMismatch = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length) {
      fixed += ch + s[i + 1];
      i++;
      continue;
    }
    if (ch === '{') {
      depth++;
      fixed += ch;
    } else if (ch === '}') {
      if (depth > 0) {
        depth--;
        fixed += ch;
      } else {
        hadMismatch = true;
      }
    } else {
      fixed += ch;
    }
  }
  if (depth > 0) {
    hadMismatch = true;
    fixed += '}'.repeat(depth);
  }
  return { value: fixed, hadMismatch };
}

function synthesizeCiteKey(fields) {
  const author = plainText(fields.author || '');
  const first = author.split(/\s+and\s+/i)[0] || 'paper';
  const surname = (first.includes(',') ? first.split(',')[0] : first.trim().split(/\s+/).pop() || 'paper')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'paper';
  const year = (String(fields.year || '').match(/(?:19|20)\d{2}/) || ['nd'])[0];
  const stop = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'for', 'to', 'with', 'and']);
  const words = plainText(fields.title || '').toLowerCase().match(/[a-z0-9]{2,}/g) || [];
  const word = words.find(w => !stop.has(w)) || 'work';
  return surname + year + word;
}

function splitRawEntries(rawText) {
  const src = String(rawText || '').replace(/\r\n/g, '\n');
  const starts = [];
  const re = /(^|\n)\s*@([a-zA-Z]+)\s*([{(])/g;
  let match;
  while ((match = re.exec(src)) !== null) {
    const typeLower = match[2].toLowerCase();
    if (typeLower === 'comment' || typeLower === 'preamble' || typeLower === 'string') continue;
    const atIdx = src.indexOf('@', match.index);
    const line = src.slice(0, atIdx).split('\n').length;
    starts.push({ index: atIdx, line, type: typeLower, openChar: match[3] });
  }
  return starts.map((item, idx) => {
    const end = idx + 1 < starts.length ? starts[idx + 1].index : src.length;
    return {
      type: item.type,
      openChar: item.openChar,
      line: item.line,
      raw: src.slice(item.index, end).trim(),
    };
  });
}

function parseFieldsFromBody(bodyText, entryKey, issues, line) {
  const fields = {};
  const fieldOrderSeen = [];
  let i = 0;
  const len = bodyText.length;

  function skipWsAndCommas() {
    while (i < len && /[\s,]/.test(bodyText[i])) i++;
  }

  while (i < len) {
    skipWsAndCommas();
    if (i >= len) break;
    if (bodyText[i] === '%') {
      while (i < len && bodyText[i] !== '\n') i++;
      continue;
    }

    const nameStart = i;
    while (i < len && /[A-Za-z0-9_-]/.test(bodyText[i])) i++;
    const rawName = bodyText.slice(nameStart, i).trim();
    if (!rawName) { i++; continue; }

    while (i < len && /\s/.test(bodyText[i])) i++;
    if (bodyText[i] !== '=') {
      while (i < len && bodyText[i] !== '\n') i++;
      continue;
    }
    i++;
    while (i < len && /\s/.test(bodyText[i])) i++;

    let value = '';
    let valueEndedCleanly = false;
    if (bodyText[i] === '{') {
      i++;
      let depth = 1;
      const valStart = i;
      while (i < len && depth > 0) {
        const ch = bodyText[i];
        if (ch === '\\' && i + 1 < len) { i += 2; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) break;
        } else if (ch === '\n' && depth === 1) {
          const rest = bodyText.slice(i + 1);
          if (/^\s*[A-Za-z][A-Za-z0-9_-]*\s*=/.test(rest)) {
            issues.push({
              type: 'unmatched_brace',
              key: entryKey,
              line,
              message: `Repaired missing closing brace in "${rawName.toLowerCase()}" of ${entryKey}.`,
            });
            value = bodyText.slice(valStart, i).trim();
            valueEndedCleanly = true;
            i++;
            depth = 0;
            break;
          }
        }
        i++;
      }
      if (!valueEndedCleanly) {
        value = bodyText.slice(valStart, i).trim();
        if (depth === 0 && bodyText[i] === '}') {
          i++;
        } else if (depth > 0) {
          issues.push({
            type: 'unmatched_brace',
            key: entryKey,
            line,
            message: `Closed unmatched brace in "${rawName.toLowerCase()}" of ${entryKey}.`,
          });
        }
      }
    } else if (bodyText[i] === '"') {
      i++;
      const qStart = i;
      while (i < len) {
        if (bodyText[i] === '\\' && i + 1 < len) { i += 2; continue; }
        if (bodyText[i] === '"') break;
        if (bodyText[i] === '\n' && /^\s*[A-Za-z][A-Za-z0-9_-]*\s*=/.test(bodyText.slice(i + 1))) {
          issues.push({
            type: 'unmatched_quote',
            key: entryKey,
            line,
            message: `Closed unmatched quote in "${rawName.toLowerCase()}" of ${entryKey}.`,
          });
          break;
        }
        i++;
      }
      value = bodyText.slice(qStart, i).trim();
      if (bodyText[i] === '"') i++;
    } else {
      const bStart = i;
      while (i < len && bodyText[i] !== ',' && bodyText[i] !== '\n' && bodyText[i] !== '}') i++;
      value = bodyText.slice(bStart, i).trim();
    }

    let look = i;
    while (look < len && /[ \t\r\n]/.test(bodyText[look])) look++;
    if (look < len && bodyText[look] !== ',' && bodyText[look] !== '}' && bodyText[look] !== ')') {
      if (/^[A-Za-z][A-Za-z0-9_-]*\s*=/.test(bodyText.slice(look))) {
        issues.push({
          type: 'missing_comma',
          key: entryKey,
          line,
          message: `Inserted missing comma after "${rawName.toLowerCase()}" in ${entryKey}.`,
        });
      }
    } else if (look < len && bodyText[look] === ',') {
      i = look + 1;
    }

    const lower = rawName.toLowerCase();
    if (!Object.hasOwn(fields, lower)) fieldOrderSeen.push(lower);
    fields[lower] = value;
  }

  return { fields, fieldOrderSeen };
}

export function parseBibtex(rawText) {
  const issues = [];
  const blocks = splitRawEntries(rawText);
  const entries = [];

  for (let b = 0; b < blocks.length; b++) {
    const block = blocks[b];
    const raw = block.raw;
    const closeChar = block.openChar === '(' ? ')' : '}';
    const openIdx = raw.indexOf(block.openChar);
    if (openIdx < 0) continue;

    let depth = 0;
    let closeIdx = -1;
    for (let i = openIdx; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '\\' && i + 1 < raw.length) { i++; continue; }
      if (ch === block.openChar || ch === '{') depth++;
      else if (ch === closeChar || ch === '}') {
        depth--;
        if (depth === 0) { closeIdx = i; break; }
      }
    }

    const inner = closeIdx < 0 ? raw.slice(openIdx + 1) : raw.slice(openIdx + 1, closeIdx);
    const startsWithField = /^\s*[A-Za-z][A-Za-z0-9_-]*\s*=/.test(inner);
    const keyMatch = startsWithField ? null : inner.match(/^\s*([^\s,={}\n]+)\s*(,?)/);
    let key = '';
    let body = inner;
    if (keyMatch && !/=/.test(keyMatch[1])) {
      key = keyMatch[1].trim();
      body = inner.slice(keyMatch[0].length);
      if (!keyMatch[2] && /\S/.test(body)) {
        issues.push({
          type: 'missing_comma',
          key,
          line: block.line,
          message: `Inserted missing comma after citation key "${key}".`,
        });
      }
    }

    const tentativeKey = key || `entry${b + 1}`;
    if (closeIdx < 0) {
      issues.push({
        type: 'unmatched_brace',
        key: tentativeKey,
        line: block.line,
        message: `Added missing closing "${closeChar}" on entry ${tentativeKey}.`,
      });
    }

    const parsed = parseFieldsFromBody(body, tentativeKey, issues, block.line);
    if (!key) {
      key = synthesizeCiteKey(parsed.fields);
      issues.push({
        type: 'missing_key',
        key,
        line: block.line,
        message: `Generated missing citation key "${key}".`,
      });
    }

    entries.push({
      type: block.type,
      key,
      line: block.line,
      fields: parsed.fields,
      fieldOrderSeen: parsed.fieldOrderSeen,
    });
  }

  return { entries, issues };
}

export function verifyVenue(entry) {
  const fields = (entry && entry.fields) || {};
  const rawVenue = plainText(fields.booktitle || fields.journal || fields.series || '');
  const note = plainText(fields.note || fields.howpublished || '');
  const url = String(fields.url || '').trim();
  const doi = String(fields.doi || '').trim();
  const key = String((entry && entry.key) || '');
  const combined = `${rawVenue} ${note}`.trim();

  if (combined && REJECTED_TRACK.test(combined)) {
    return {
      status: 'unverified',
      badge: 'Unverified Venue',
      venue: rawVenue || note || 'Workshop / Non-archival',
      domain: '',
      domainCode: '',
      reason: 'Workshop or non-archival track',
    };
  }

  const dblpMatch = `${key} ${url}`.toLowerCase().match(/\b((?:conf|journals)\/[a-z0-9-]+)\//);
  if (dblpMatch && DBLP_KEY_MAP[dblpMatch[1]]) {
    const mapped = DBLP_KEY_MAP[dblpMatch[1]];
    return {
      status: 'verified',
      badge: 'Verified Top CS Venue',
      venue: mapped.short,
      domain: DOMAIN_LABELS[mapped.domain] || mapped.domain,
      domainCode: mapped.domain,
      tier: mapped.tier,
    };
  }

  const candidateTexts = [
    rawVenue,
    rawVenue.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim(),
    note,
  ];
  for (const candidate of candidateTexts) {
    if (!candidate || /^\s*(?:corr|arxiv|biorxiv|medrxiv)\s*$/i.test(candidate)) continue;
    for (const matcher of VENUE_MATCHERS) {
      if (matcher.pattern.test(candidate)) {
        return {
          status: 'verified',
          badge: 'Verified Top CS Venue',
          venue: matcher.short,
          domain: DOMAIN_LABELS[matcher.domain] || matcher.domain,
          domainCode: matcher.domain,
          tier: matcher.tier,
        };
      }
    }
  }

  const hasArxivSignal = Boolean(
    fields.eprint
    || /arxiv/i.test(String(fields.archiveprefix || ''))
    || /\b(?:arxiv|corr|biorxiv|medrxiv)\b/i.test(`${rawVenue} ${note} ${url}`)
    || /10\.48550\/arxiv\./i.test(doi)
  );
  if (hasArxivSignal) {
    return {
      status: 'preprint',
      badge: 'arXiv Preprint',
      venue: 'arXiv',
      domain: 'Preprint',
      domainCode: 'preprint',
      reason: 'Preprint without verified top-venue proceedings',
    };
  }

  return {
    status: 'unverified',
    badge: 'Unverified Venue',
    venue: rawVenue || 'Missing venue',
    domain: '',
    domainCode: '',
    reason: rawVenue ? 'Not in canonical 62-venue CS top-tier list' : 'Missing booktitle / journal field',
  };
}

export function fixAndFormatBibtex(rawText, { headerComment = '% Cleaned with cs-bibtex-venue-check (MIT) — https://github.com/Simon-byte-png/cs-bibtex-venue-check' } = {}) {
  const parsed = parseBibtex(rawText);
  const issues = parsed.issues.slice();
  const usedKeys = Object.create(null);
  const cleanedEntries = [];

  for (const entry of parsed.entries) {
    let key = entry.key;

    if (usedKeys[key.toLowerCase()]) {
      const origKey = key;
      let code = 97;
      while (usedKeys[`${origKey}${String.fromCharCode(code)}`.toLowerCase()]) code++;
      key = `${origKey}${String.fromCharCode(code)}`;
      issues.push({
        type: 'duplicate_key',
        key,
        line: entry.line,
        message: `Renamed duplicate citation key "${origKey}" to "${key}".`,
      });
    }
    usedKeys[key.toLowerCase()] = true;

    const fields = {};
    for (const fname of Object.keys(entry.fields)) {
      let val = String(entry.fields[fname] || '').replace(/\s+/g, ' ').trim();
      const balanced = balanceBraces(val);
      if (balanced.hadMismatch) {
        issues.push({
          type: 'unmatched_brace',
          key,
          line: entry.line,
          message: `Balanced unmatched braces inside "${fname}" of ${key}.`,
        });
      }
      val = balanced.value;

      if (!NON_ESCAPE_FIELDS.has(fname)) {
        const escaped = escapeBareLatexChars(val);
        if (escaped.changed) {
          issues.push({
            type: 'unescaped_char',
            key,
            line: entry.line,
            message: `Escaped bare "&" or "%" inside "${fname}" of ${key}.`,
          });
        }
        val = escaped.value;
      }
      fields[fname] = val;
    }

    if (!fields.eprint) {
      const arxivId = extractArxivIdFromText(
        [fields.url, fields.howpublished, fields.journal, fields.booktitle, fields.note, fields.doi]
          .filter(Boolean)
          .join(' ')
      );
      if (arxivId) {
        fields.eprint = arxivId;
        if (!fields.archiveprefix) fields.archiveprefix = 'arXiv';
        if (!fields.url) fields.url = `https://arxiv.org/abs/${arxivId}`;
        issues.push({
          type: 'missing_eprint',
          key,
          line: entry.line,
          message: `Extracted arXiv eprint "${arxivId}" and archivePrefix for ${key}.`,
        });
      }
    } else if (!fields.archiveprefix && /^\d{4}\.\d{4,5}/.test(fields.eprint)) {
      fields.archiveprefix = 'arXiv';
    }

    const yearMatch = String(fields.year || '').match(/(?:19|20)\d{2}/);
    const yearNum = yearMatch ? Number(yearMatch[0]) : 0;
    const fixedEntry = {
      type: entry.type,
      key,
      line: entry.line,
      year: yearNum,
      title: plainText(fields.title || ''),
      authors: plainText(fields.author || ''),
      fields,
      verification: null,
    };
    fixedEntry.verification = verifyVenue(fixedEntry);
    cleanedEntries.push(fixedEntry);
  }

  cleanedEntries.sort((a, b) => (b.year !== a.year ? b.year - a.year : a.key.localeCompare(b.key)));

  const formattedBlocks = cleanedEntries.map((entry) => {
    const orderedKeys = FIELD_ORDER.filter(f => Object.hasOwn(entry.fields, f) && entry.fields[f] !== '');
    const extras = Object.keys(entry.fields)
      .filter(f => !orderedKeys.includes(f) && entry.fields[f] !== '')
      .sort();
    const lines = [...orderedKeys, ...extras].map((f) => {
      const outName = FIELD_CANONICAL_NAME[f] || f;
      return `  ${outName} = {${entry.fields[f]}}`;
    });
    return `@${entry.type}{${entry.key},\n${lines.join(',\n')}\n}`;
  });

  const prefix = headerComment ? `${headerComment}\n\n` : '';
  const formatted = formattedBlocks.length ? `${prefix}${formattedBlocks.join('\n\n')}\n` : '';

  const stats = {
    total: cleanedEntries.length,
    verified: 0,
    preprint: 0,
    unverified: 0,
    fixes: issues.length,
  };
  for (const entry of cleanedEntries) {
    const st = entry.verification.status;
    if (st === 'verified') stats.verified++;
    else if (st === 'preprint') stats.preprint++;
    else stats.unverified++;
  }

  return { entries: cleanedEntries, issues, stats, formatted };
}

export const analyzeBibtex = fixAndFormatBibtex;

export function formatReportText(result, filename = '') {
  const lines = [];
  const { stats, entries, issues } = result;
  if (filename) lines.push(`File: ${filename}`);
  lines.push(
    `Summary: ${stats.total} entries | ${stats.verified} verified top CS | ${stats.preprint} arXiv preprints | ${stats.unverified} unverified | ${stats.fixes} syntax auto-fixes`
  );
  if (entries.length) {
    lines.push('');
    for (const e of entries) {
      const v = e.verification;
      const icon = v.status === 'verified' ? '[VERIFIED]' : (v.status === 'preprint' ? '[PREPRINT]' : '[UNVERIFIED]');
      const domain = v.domain ? ` (${v.domain})` : '';
      const year = e.year ? ` ${e.year}` : '';
      const reason = v.reason ? ` — ${v.reason}` : '';
      lines.push(`  ${icon} ${e.key}${year} | ${v.venue}${domain}${reason}`);
    }
  }
  if (issues.length) {
    lines.push('');
    lines.push('Auto-fixes:');
    for (const iss of issues) {
      lines.push(`  - [${iss.type}] ${iss.message}`);
    }
  }
  return lines.join('\n');
}

export function formatGithubAnnotations(result, filename = 'references.bib') {
  const lines = [];
  for (const iss of result.issues) {
    lines.push(`::warning file=${filename},line=${iss.line || 1},title=BibTeX syntax (${iss.type})::${iss.message}`);
  }
  for (const entry of result.entries) {
    if (entry.verification.status === 'preprint') {
      lines.push(`::notice file=${filename},line=${entry.line || 1},title=arXiv preprint (${entry.key})::${entry.title || entry.key} is cited as a preprint (${entry.verification.reason}).`);
    } else if (entry.verification.status === 'unverified') {
      lines.push(`::warning file=${filename},line=${entry.line || 1},title=Unverified venue (${entry.key})::${entry.verification.venue} — ${entry.verification.reason}.`);
    }
  }
  return lines.join('\n');
}
