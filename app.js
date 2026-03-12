// ─── State ───────────────────────────────────────────────────────────────────
let parsedRows  = [];   // array of flat objects
let headers     = [];   // ordered column names
let sourceFile  = null;

// ─── DOM refs ────────────────────────────────────────────────────────────────
const dropZone    = document.getElementById('drop-zone');
const fileInput   = document.getElementById('file-input');
const errorBox    = document.getElementById('error-box');
const infoStrip   = document.getElementById('info-strip');
const exportBar   = document.getElementById('export-bar');
const previewWrap = document.getElementById('preview-wrap');
const tableHead   = document.getElementById('table-head');
const tableBody   = document.getElementById('table-body');
const previewCount= document.getElementById('preview-count');
const statRows    = document.getElementById('stat-rows');
const statCols    = document.getElementById('stat-cols');
const statSize    = document.getElementById('stat-size');
const statName    = document.getElementById('stat-name');

// ─── Drag & Drop ─────────────────────────────────────────────────────────────
dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) processFile(file);
});
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) processFile(fileInput.files[0]);
});

// ─── Core: flatten a nested object → returns array of row objects ─────────────
// Each array field explodes into multiple rows (cartesian product).
function flattenObject(obj, prefix, depth, maxDepth) {
  let rows = [{}];

  for (const key of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const val = obj[key];

    let partials;
    if (val !== null && typeof val === 'object' && depth < maxDepth) {
      if (Array.isArray(val)) {
        // Arrays are "free" depth-wise; explode into one partial per element
        partials = flattenArray(val, fullKey, depth, maxDepth);
      } else {
        partials = flattenObject(val, fullKey, depth + 1, maxDepth);
      }
    } else if (val !== null && typeof val === 'object') {
      // depth limit reached — serialize as JSON
      partials = [{ [fullKey]: JSON.stringify(val) }];
    } else {
      partials = [{ [fullKey]: val }];
    }

    // Cross-join existing rows with the new partials
    const next = [];
    for (const row of rows) {
      for (const p of partials) {
        next.push({ ...row, ...p });
      }
    }
    rows = next;
  }

  return rows;
}

// ─── Core: explode an array → one set of rows per element ────────────────────
function flattenArray(arr, prefix, depth, maxDepth) {
  // Empty array: contribute nothing, preserve the parent row
  if (arr.length === 0) return [{}];

  const rows = [];
  for (const val of arr) {
    if (val !== null && typeof val === 'object' && depth < maxDepth) {
      if (Array.isArray(val)) {
        rows.push(...flattenArray(val, prefix, depth, maxDepth));
      } else {
        rows.push(...flattenObject(val, prefix, depth, maxDepth));
      }
    } else if (val !== null && typeof val === 'object') {
      rows.push({ [prefix]: JSON.stringify(val) });
    } else {
      rows.push({ [prefix]: val });
    }
  }
  return rows;
}

// ─── Normalize JSON to row array ─────────────────────────────────────────────
function normalizeToRows(data, maxDepth) {
  // Unwrap common wrapper objects: { data: [...] }, { records: [...] }, etc.
  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data);
    if (keys.length === 1) {
      const inner = data[keys[0]];
      if (Array.isArray(inner)) data = inner;
    } else {
      // Try to find the first array-valued key
      const arrKey = keys.find(k => Array.isArray(data[k]));
      if (arrKey && keys.length <= 4) data = data[arrKey];
      else {
        // Treat the whole object as a single row
        data = [data];
      }
    }
  }

  if (!Array.isArray(data)) data = [data];

  return data.flatMap(item => {
    if (item === null || typeof item !== 'object') return [{ value: item }];
    return flattenObject(item, '', 0, maxDepth);
  });
}

// ─── Build ordered headers (union of all keys, preserving first-seen order) ──
function buildHeaders(rows) {
  const seen = new Set();
  const hdrs = [];
  for (const row of rows) {
    for (const k of Object.keys(row)) {
      if (!seen.has(k)) { seen.add(k); hdrs.push(k); }
    }
  }
  return hdrs;
}

// ─── File processing ─────────────────────────────────────────────────────────
function processFile(file) {
  hideError();
  sourceFile = file;
  const maxDepth = parseInt(document.getElementById('flatten-depth').value, 10);
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      parsedRows = normalizeToRows(data, maxDepth);
      headers    = buildHeaders(parsedRows);
      renderUI(file);
    } catch (err) {
      showError(`JSON parsing error: ${err.message}`);
    }
  };
  reader.onerror = () => showError('Unable to read the file.');
  reader.readAsText(file, 'UTF-8');
}

// Re-process when flatten depth changes (if a file is loaded)
document.getElementById('flatten-depth').addEventListener('change', () => {
  if (sourceFile) processFile(sourceFile);
});

// ─── Render UI after successful parse ────────────────────────────────────────
function renderUI(file) {
  // Stats
  statRows.textContent = parsedRows.length.toLocaleString('en-US');
  statCols.textContent = headers.length.toLocaleString('en-US');
  statSize.textContent = formatBytes(file.size);
  statName.textContent = file.name;
  infoStrip.style.display = 'flex';

  // Export bar
  exportBar.style.display = 'flex';

  // Preview (max 200 rows for performance)
  const previewRows = parsedRows.slice(0, 200);
  previewCount.textContent = `— ${previewRows.length} / ${parsedRows.length} rows shown`;

  // Table head
  tableHead.innerHTML = '<tr>' + headers.map(h =>
    `<th title="${escHtml(h)}">${escHtml(h)}</th>`
  ).join('') + '</tr>';

  // Table body
  tableBody.innerHTML = previewRows.map(row =>
    '<tr>' + headers.map(h => {
      const val = row[h];
      if (val === null || val === undefined) return `<td class="cell-null">null</td>`;
      if (typeof val === 'number')  return `<td class="cell-num">${val}</td>`;
      if (typeof val === 'boolean') return `<td class="cell-bool">${val}</td>`;
      return `<td>${escHtml(String(val))}</td>`;
    }).join('') + '</tr>'
  ).join('');

  previewWrap.style.display = 'block';
  dropZone.style.display = 'none';
}

// ─── CSV export ──────────────────────────────────────────────────────────────
document.getElementById('btn-csv').addEventListener('click', () => {
  const sep = document.getElementById('sep').value;
  const bom = document.getElementById('bom-check').checked;
  const lines = [];

  // Header row
  lines.push(headers.map(h => csvCell(h, sep)).join(sep));

  // Data rows
  for (const row of parsedRows) {
    lines.push(headers.map(h => {
      const v = row[h];
      return csvCell(v === null || v === undefined ? '' : String(v), sep);
    }).join(sep));
  }

  const content = lines.join('\r\n');
  const prefix  = bom ? '\uFEFF' : '';
  download(prefix + content, buildFileName('csv'), 'text/csv;charset=utf-8;');
});

function csvCell(val, sep) {
  // Quote if contains sep, quote, newline
  if (val.includes(sep) || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    return '"' + val.replace(/"/g, '""') + '"';
  }
  return val;
}

// ─── Excel export ─────────────────────────────────────────────────────────────
document.getElementById('btn-xlsx').addEventListener('click', () => {
  const sheetName = (document.getElementById('sheet-name').value.trim() || 'Data').slice(0, 31);

  // Build array-of-arrays for SheetJS
  const aoa = [headers];
  for (const row of parsedRows) {
    aoa.push(headers.map(h => {
      const v = row[h];
      return v === null || v === undefined ? '' : v;
    }));
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Auto column width
  const colWidths = headers.map((h, ci) => {
    let max = h.length;
    for (let ri = 1; ri < Math.min(aoa.length, 100); ri++) {
      const cell = aoa[ri][ci];
      if (cell !== undefined && cell !== null) {
        max = Math.max(max, String(cell).length);
      }
    }
    return { wch: Math.min(max + 2, 50) };
  });
  ws['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, buildFileName('xlsx'));
});

// ─── Reset ────────────────────────────────────────────────────────────────────
document.getElementById('btn-reset').addEventListener('click', reset);

function reset() {
  parsedRows = []; headers = []; sourceFile = null;
  infoStrip.style.display  = 'none';
  exportBar.style.display  = 'none';
  previewWrap.style.display = 'none';
  dropZone.style.display   = 'block';
  tableHead.innerHTML = '';
  tableBody.innerHTML = '';
  fileInput.value = '';
  hideError();
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = 'block';
}
function hideError() { errorBox.style.display = 'none'; }

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1024 / 1024).toFixed(2) + ' MB';
}

function buildFileName(ext) {
  const base = sourceFile
    ? sourceFile.name.replace(/\.json$/i, '')
    : 'export';
  const d = new Date();
  const ts = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  return `${base}_${ts}.${ext}`;
}

function download(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
