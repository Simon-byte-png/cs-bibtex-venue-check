import { SAMPLE_BIBTEX, fixAndFormatBibtex } from '../src/index.js';

const inputEl = document.getElementById('bib-in');
const outputEl = document.getElementById('bib-out');
const statsEl = document.getElementById('bib-stats');
const issuesEl = document.getElementById('bib-issues');
const rowsEl = document.getElementById('bib-rows');
const statusEl = document.getElementById('bib-status');
const copyBtn = document.getElementById('btn-copy');

let lastResult = null;
let timer = null;

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function render(res) {
  lastResult = res;
  const { stats, issues, entries, formatted } = res;
  outputEl.textContent = formatted || '% Paste BibTeX on the left to inspect and format.';

  statsEl.innerHTML = [
    [stats.total, 'Entries'],
    [stats.verified, 'Verified Top CS'],
    [stats.preprint, 'arXiv Preprints'],
    [stats.unverified, 'Unverified'],
    [stats.fixes, 'Auto-fixes'],
  ].map(([n, label]) => `<div class="stat"><strong>${n}</strong><span>${label}</span></div>`).join('');

  issuesEl.innerHTML = !issues.length
    ? (stats.total ? '<li>No syntax issues detected.</li>' : '')
    : issues.map(i => `<li>${esc(i.message)}</li>`).join('');

  rowsEl.innerHTML = !entries.length
    ? '<tr><td colspan="3" class="empty">Paste entries or click Load sample to check venues.</td></tr>'
    : entries.map(e => {
        const v = e.verification;
        const domain = v.domain ? ` <span class="tag">${esc(v.domain)}</span>` : '';
        const reason = v.reason ? `<div class="muted">${esc(v.reason)}</div>` : '';
        return `<tr>
          <td><code>${esc(e.key)}</code>${e.year ? ` <span class="muted">(${esc(e.year)})</span>` : ''}${e.title ? `<div class="title">${esc(e.title)}</div>` : ''}</td>
          <td>${esc(v.venue)}${domain}${reason}</td>
          <td><span class="badge ${esc(v.status)}">${esc(v.badge)}</span></td>
        </tr>`;
      }).join('');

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
