import { parseNumericInput, realRoot } from '../lib/rootMath.js';

function floorPowerRoot(n, degree) {
  if (n < 0n) return -floorPowerRoot(-n, degree) - (floorPowerRoot(-n, degree) ** BigInt(degree) === -n ? 0n : 1n);
  if (n < 2n) return n;
  const d = BigInt(degree);
  let low = 0n, high = 1n << BigInt(Math.ceil(n.toString(2).length / degree));
  while (low < high) {
    const mid = (low + high + 1n) / 2n;
    if (mid ** d <= n) low = mid; else high = mid - 1n;
  }
  return low;
}

export function initToolDesign(writeClipboardText) {
  // The enhanced controls use English/French labels. Other locales keep their own controls.
  if (!['en', 'fr'].includes(document.documentElement.lang)) return;
  const scope = document.querySelector('.tool-design-scope');
  if (!scope) return;
  const fr = document.documentElement.lang === 'fr';
  const t = (en, french) => fr ? french : en;
  const number = n => new Intl.NumberFormat(fr ? 'fr' : 'en', {
    maximumSignificantDigits: 12, useGrouping: false
  }).format(n);
  const tools = [
    ['cbrtResult', 'cbrtInput', 3],
    ['nthResult', 'nthValue', null],
    ['perfectResult', 'perfectInput', 2],
    ['cubeResult', 'cubeInput', 3]
  ];
  function action(label, run) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tool-action'; b.textContent = label;
    b.addEventListener('click', async () => {
      try { await run(); b.textContent = t('Copied!', 'Copié !'); }
      catch { b.textContent = t('Copy unavailable', 'Copie indisponible'); }
      setTimeout(() => { b.textContent = label; }, 2000);
    });
    return b;
  }
  function positionPanel(raw, degree, checker) {
    const panel = document.createElement('aside');
    panel.className = 'tool-side-panel';
    if (checker && degree === 2) {
      if (!/^[+-]?\d+(?:[.,]0+)?$/.test(raw)) return null;
      const n = BigInt(raw.replace(/[.,]0+$/, ''));
      if (n < 0n || n.toString().length > 512) return null;
      const root = floorPowerRoot(n, 2);
      const h = document.createElement('h2'); h.textContent = t('Squares nearby', 'Carrés proches'); panel.append(h);
      for (const r of [root > 0n ? root - 1n : null, root, root + 1n].filter(v => v !== null)) {
        const row = document.createElement('div'); row.className = 'tool-nearby-row';
        const label = document.createElement('span'), value = document.createElement('strong');
        label.textContent = r + '²'; value.textContent = String(r * r); row.append(label, value); panel.append(row);
      }
      return panel;
    }
    let n;
    try { n = parseNumericInput(raw); } catch { return null; }
    if (!Number.isInteger(degree) || degree < 1 || degree > 10000 || (n < 0 && degree % 2 === 0)) return null;
    const root = realRoot(n, degree);
    const low = Math.floor(root), high = low + 1;
    const a = low ** degree, b = high ** degree;
    if (![root, a, b].every(Number.isFinite) || Math.max(Math.abs(a), Math.abs(b)) > Number.MAX_SAFE_INTEGER) return null;
    const title = document.createElement('h2');
    title.textContent = checker ? t('Between two cubes', 'Entre deux cubes') : t('Where it sits', 'Encadrement');
    panel.append(title);
    const value = document.createElement('div'); value.className = 'square-position-value';
    value.textContent = checker ? raw : new Intl.NumberFormat(fr ? 'fr' : 'en', {maximumFractionDigits:3, useGrouping:false}).format(root);
    const track = document.createElement('div'); track.className = 'square-position-track'; track.setAttribute('aria-hidden','true');
    const dot = document.createElement('span'); dot.className = 'square-position-dot';
    const fraction = checker ? (n - a) / (b - a) : root - low;
    dot.style.left = Math.max(0, Math.min(100, fraction * 100)) + '%'; track.append(dot);
    const labels = document.createElement('div'); labels.className = 'square-position-labels';
    const left = document.createElement('span'), right = document.createElement('span');
    const superscript = String(degree).split('').map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
    left.textContent = checker ? number(a) + ' = ' + low + '³' : superscript + '√' + number(a) + ' = ' + number(low);
    right.textContent = checker ? number(b) + ' = ' + high + '³' : superscript + '√' + number(b) + ' = ' + number(high);
    labels.append(left, right); panel.append(value, track, labels); return panel;
  }
  for (const [resultId, inputId, fixedDegree] of tools) {
    const result = document.getElementById(resultId), input = document.getElementById(inputId);
    if (!result || !input) continue;
    const flow = result.closest('.calc-widget-flow');
    if (!flow) continue;
    const checker = resultId === 'perfectResult' || resultId === 'cubeResult';
    let side;
    function enhance() {
      side?.remove(); side = null;
      if (!result.querySelector('.result-filled') || result.querySelector('.result-error')) return;
      const raw = input.value.trim();
      const degree = fixedDegree ?? Number(document.getElementById('nthDegree')?.value);
      const filled = result.querySelector('.result-filled');
      let header = filled.querySelector('.result-panel-header');
      if (!header) {
        header = document.createElement('div'); header.className = 'tool-result-header';
        const label = document.createElement('span'); label.textContent = t('Answer', 'Résultat');
        header.append(label); filled.prepend(header);
      }
      const expression = filled.querySelector('.result-expression'), answer = filled.querySelector('.result-answer');
      const radical = !checker && filled.querySelector('.result-simplified-value');
      let exactText = null;
      if (radical && answer && expression?.textContent.includes('≈')) {
        exactText = radical.querySelector('[aria-label]')?.getAttribute('aria-label') || radical.textContent.trim();
        const value = answer.querySelector(':scope > span');
        const decimal = value?.textContent.trim();
        if (value && decimal) {
          value.replaceChildren(...[...radical.childNodes].map(node => node.cloneNode(true)));
          expression.textContent = expression.textContent.replace('≈', '=');
          const line = document.createElement('div'); line.className = 'result-decimal-line';
          line.textContent = t('Decimal value', 'Valeur décimale') + ': ≈ ' + decimal;
          answer.after(line);
          const banner = radical.closest('.result-simplified-banner');
          const details = filled.querySelector('.result-steps');
          if (banner && details) details.append(banner);
          const label = header.querySelector('.result-panel-label');
          if (label) label.textContent = t('Exact answer', 'Réponse exacte');
        }
      }
      const actions = document.createElement('div'); actions.className = 'square-result-actions';
      const originalCopy = filled.querySelector('.btn-copy-result');
      if (exactText) {
        originalCopy?.remove();
        actions.append(action(t('Copy','Copier'), () => writeClipboardText(exactText)));
      } else if (originalCopy) actions.append(originalCopy);
      else {
        const answer = filled.querySelector('.verdict-hero-title')?.textContent || raw;
        actions.append(action(t('Copy','Copier'), () => writeClipboardText(answer)));
      }
      actions.append(action(t('Share link','Partager le lien'), () => {
        const url = new URL(location.href);
        const params = new URLSearchParams({value:raw});
        if (fixedDegree === null) params.set('degree', String(degree));
        url.hash = params.toString();
        return writeClipboardText(url.href);
      }));
      header.append(actions);
      if (!checker && expression && answer) answer.prepend(expression);
      side = checker ? positionPanel(raw, degree, true) : null;
      if (side) flow.append(side);
    }
    new MutationObserver(enhance).observe(result, {childList:true});
    if (result.children.length) enhance();
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.has('value')) {
      input.value = params.get('value');
      if (fixedDegree === null && params.has('degree')) document.getElementById('nthDegree').value = params.get('degree');
      input.dispatchEvent(new Event('change', {bubbles:true}));
    }
  }
  const chart = document.getElementById('chartResultsWrapper');
  if (chart) {
    const panel = document.createElement('aside'); panel.className = 'tool-side-panel tool-chart-jump';
    const title = document.createElement('h2'); title.textContent = t('Find a number','Trouver un nombre');
    const label = document.createElement('label'); label.htmlFor = 'chartJump'; label.textContent = t('Jump to a number','Aller au nombre');
    const input = document.createElement('input'); input.id = 'chartJump'; input.type = 'text'; input.inputMode = 'decimal';
    const output = document.createElement('output'); output.htmlFor = 'chartJump'; output.setAttribute('aria-live','polite');
    const note = document.createElement('p'); note.textContent = t('Green rows are perfect squares.','Les lignes vertes sont des carrés parfaits.');
    panel.append(title, label, input, output, note); chart.append(panel);
    input.addEventListener('input', () => {
      const raw = input.value.trim();
      if (!raw) { output.textContent = ''; return; }
      let n;
      try { n = parseNumericInput(raw); } catch { output.textContent = t('Enter a valid number.','Saisissez un nombre valide.'); return; }
      if (n < 0) { output.textContent = t('Enter a nonnegative number.','Saisissez un nombre positif ou nul.'); return; }
      output.textContent = '√' + number(n) + (Number.isInteger(Math.sqrt(n)) ? ' = ' : ' ≈ ') + number(Math.sqrt(n));
      const row = [...document.querySelectorAll('#chartTableBody tr')].find(tr => {
        const text = tr.cells[0]?.textContent.trim().replaceAll(',', '');
        return Number(text) === n;
      });
      if (row) {
        const container = document.getElementById('chartTableContainer');
        container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top;
      }
    });
  }
}
