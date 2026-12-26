import { SAMPLE_BIBTEX, fixAndFormatBibtex } from '../src/index.js';

const VELLUM_APP_ORIGIN = 'https://vellum-app.samuelzhu.xyz';

export function buildVellumBridgeUrl(query, campaign = 'preprint_row') {
  const q = String(query ?? '').trim().slice(0, 140);
  const camp = String(campaign || 'preprint_row').trim();
  const raw = `${VELLUM_APP_ORIGIN}/?q=${encodeURIComponent(q)}&autostart=1&utm_source=github_bibtex&utm_medium=gh_pages&utm_campaign=${encodeURIComponent(camp)}#workspace`;
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' || parsed.origin !== VELLUM_APP_ORIGIN) {
    throw new Error('Invalid Vellum bridge URL');
  }
  return raw;
}

export function pickFlaggedSampleQuery(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const flagged = list.find(
    e => e && e.verification && (e.verification.status === 'preprint' || e.verification.status === 'unverified') && e.title
  );
  if (flagged) return flagged.title;
  const anyTitled = list.find(e => e && e.title);
  return anyTitled ? anyTitled.title : 'top CS peer-reviewed baselines';
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function makeBridgeLink(href, label) {
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = label;
  return a;
}

if (typeof document !== 'undefined') {
  const inputEl = document.getElementById('bib-in');
  const outputEl = document.getElementById('bib-out');
  const statsEl = document.getElementById('bib-stats');
  const issuesEl = document.getElementById('bib-issues');
  const rowsEl = document.getElementById('bib-rows');
  const statusEl = document.getElementById('bib-status');
  const ctaEl = document.getElementById('bib-cta');
  const copyBtn = document.getElementById('btn-copy');

  let lastResult = null;
  let timer = null;

  function render(res) {
    lastResult = res;
    const { stats, issues, entries, formatted } = res;
    outputEl.textContent = formatted || '% Paste BibTeX on the left to inspect and format.';

    const statNodes = [
      [stats.total, 'Entries'],
      [stats.verified, 'Verified Top CS'],
      [stats.preprint, 'arXiv Preprints'],
      [stats.unverified, 'Unverified'],
      [stats.fixes, 'Auto-fixes'],
    ].map(([n, label]) => {
      const box = el('div', 'stat');
      box.append(el('strong', '', n), el('span', '', label));
      return box;
    });
    statsEl.replaceChildren(...statNodes);

    if (!issues.length) {
      issuesEl.replaceChildren(...(stats.total ? [el('li', '', 'No syntax issues detected.')] : []));
    } else {
      issuesEl.replaceChildren(...issues.map(i => el('li', '', i.message)));
    }

    if (ctaEl) {
      if (stats.preprint > 0 || stats.unverified > 0) {
        const parts = [];
        if (stats.preprint > 0) parts.push(`${stats.preprint} ${stats.preprint === 1 ? 'arXiv preprint' : 'arXiv preprints'}`);
        if (stats.unverified > 0) parts.push(`${stats.unverified} ${stats.unverified === 1 ? 'unverified entry' : 'unverified entries'}`);

        const infoWrap = document.createElement('div');
        infoWrap.append(
          el('strong', '', `Found ${parts.join(' & ')}`),
          el('div', 'muted', 'Check whether peer-reviewed NeurIPS, ICLR, ICML, ACL, or CVPR versions exist.')
        );

        const sampleQuery = pickFlaggedSampleQuery(entries);
        const ctaLink = makeBridgeLink(
          buildVellumBridgeUrl(sampleQuery, 'preprint_replace'),
          'Screen peer-reviewed top-venue replacements on Vellum (15 free credits) →'
        );
        ctaLink.className = 'btn primary';
        ctaLink.style.textDecoration = 'none';

        ctaEl.hidden = false;
        ctaEl.replaceChildren(infoWrap, ctaLink);
      } else {
        ctaEl.hidden = true;
        ctaEl.replaceChildren();
      }
    }

    if (!entries.length) {
      const tr = document.createElement('tr');
      const td = el('td', 'empty', 'Paste entries or click Load sample to check venues.');
      td.colSpan = 3;
      tr.append(td);
      rowsEl.replaceChildren(tr);
    } else {
      const rowNodes = entries.map((e) => {
        const v = e.verification;
        const tr = document.createElement('tr');

        const tdKey = document.createElement('td');
        tdKey.append(el('code', '', e.key));
        if (e.year) {
          tdKey.append(' ', el('span', 'muted', `(${e.year})`));
        }
        if (e.title) {
          tdKey.append(el('div', 'title', e.title));
        }

        const tdVenue = document.createElement('td');
        tdVenue.append(document.createTextNode(v.venue));
        if (v.domain) {
          tdVenue.append(' ', el('span', 'tag', v.domain));
        }
        if (v.reason) {
          tdVenue.append(el('div', 'muted', v.reason));
        }

        const tdStatus = document.createElement('td');
        const badgeStatus = (v.status === 'verified' || v.status === 'preprint' || v.status === 'unverified')
          ? v.status
          : 'unverified';
        tdStatus.append(el('span', `badge ${badgeStatus}`, v.badge));

        if ((v.status === 'preprint' || v.status === 'unverified') && e.title) {
          const linkWrap = document.createElement('div');
          linkWrap.style.marginTop = '6px';
          const rowLink = makeBridgeLink(
            buildVellumBridgeUrl(e.title, 'preprint_row'),
            'Find peer-reviewed version →'
          );
          rowLink.style.fontSize = '12px';
          rowLink.style.color = 'var(--muted)';
          rowLink.style.textDecoration = 'underline';
          rowLink.style.textUnderlineOffset = '2px';
          linkWrap.append(rowLink);
          tdStatus.append(linkWrap);
        }

        tr.append(tdKey, tdVenue, tdStatus);
        return tr;
      });
      rowsEl.replaceChildren(...rowNodes);
    }

    statusEl.textContent = stats.total
      ? `Checked ${stats.total} entries: ${stats.verified} verified, ${stats.preprint} preprint, ${stats.unverified} unverified (${stats.fixes} auto-fixed).`
      : 'Ready. Runs 100% locally.';
  }

  function run() {
    render(fixAndFormatBibtex(inputEl.value));
  }

  inputEl.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, 150);
  });
  document.getElementById('btn-check').addEventListener('click', run);
  document.getElementById('btn-sample').addEventListener('click', () => {
    inputEl.value = SAMPLE_BIBTEX;
    run();
  });
  document.getElementById('btn-clear').addEventListener('click', () => {
    inputEl.value = '';
    run();
  });
  copyBtn.addEventListener('click', async () => {
    if (!lastResult?.formatted) return;
    try {
      await navigator.clipboard.writeText(lastResult.formatted);
      const prev = copyBtn.textContent;
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = prev; }, 1400);
    } catch {
      statusEl.textContent = 'Clipboard unavailable — select from Cleaned BibTeX.';
    }
  });
  document.getElementById('btn-dl').addEventListener('click', () => {
    if (!lastResult?.formatted) return;
    const blob = new Blob([lastResult.formatted], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verified.bib';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  run();
}
