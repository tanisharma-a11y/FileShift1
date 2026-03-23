/**
 * FileShift — app.js  v2.1
 *
 * What's new in v2.1:
 *   • Image → PDF  (PNG, JPEG, WEBP, GIF, BMP, SVG)
 *   • Text → PDF   (TXT, HTML, JSON → A4 PDF with word-wrap)
 *
 * Libraries used:
 *   • jsPDF    — client-side PDF generation
 *   • PDF.js   — PDF → image rendering
 *   • JSZip    — multi-file ZIP download
 *   • FileSaver.js — cross-browser saveAs()
 */

async function waitForLibs() {
  const check = () =>
    typeof pdfjsLib    !== 'undefined' &&
    typeof JSZip       !== 'undefined' &&
    typeof saveAs      !== 'undefined' &&
    typeof window.jspdf !== 'undefined';
  if (check()) return;
  return new Promise(resolve => {
    const id = setInterval(() => { if (check()) { clearInterval(id); resolve(); } }, 50);
  });
}

const OUTPUT_FORMATS = Object.freeze({
  'application/pdf':   ['jpeg', 'png', 'webp'],
  'image/png':         ['pdf', 'jpeg', 'webp', 'gif', 'bmp'],
  'image/jpeg':        ['pdf', 'png', 'webp', 'gif'],
  'image/jpg':         ['pdf', 'png', 'webp', 'gif'],
  'image/webp':        ['pdf', 'png', 'jpeg', 'gif'],
  'image/gif':         ['pdf', 'png', 'jpeg', 'webp'],
  'image/bmp':         ['pdf', 'png', 'jpeg', 'webp'],
  'image/svg+xml':     ['pdf', 'png', 'jpeg'],
  'text/plain':        ['pdf', 'html', 'markdown', 'json'],
  'text/html':         ['pdf', 'txt', 'markdown'],
  'application/json':  ['pdf', 'txt', 'html', 'json'],
});

const FORMAT_LABELS = Object.freeze({
  pdf:'PDF', jpeg:'JPEG', png:'PNG', webp:'WEBP', gif:'GIF', bmp:'BMP',
  txt:'Plain text', html:'HTML', markdown:'Markdown', json:'JSON',
});

const LOSSY_FORMATS = new Set(['jpeg', 'webp']);

const FILE_ICONS = Object.freeze({
  'application/pdf':'📕','image/png':'🖼','image/jpeg':'🖼','image/jpg':'🖼',
  'image/webp':'🖼','image/gif':'🎞','image/bmp':'🖼','image/svg+xml':'🎨',
  'text/plain':'📄','text/html':'🌐','application/json':'📋',
});

const JSPDF_IMG_TYPE = Object.freeze({
  'image/jpeg':'JPEG','image/jpg':'JPEG','image/png':'PNG','image/webp':'WEBP',
});

const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const state = { file:null, format:null, quality:92, results:[], converting:false };

const el = {
  themeToggle:document.getElementById('themeToggle'),
  installBtn:document.getElementById('installBtn'),
  hamburger:document.getElementById('hamburger'),
  mobileMenu:document.getElementById('mobileMenu'),
  drawerClose:document.getElementById('drawerClose'),
  s1:document.getElementById('s1'), s2:document.getElementById('s2'), s3:document.getElementById('s3'),
  ind1:document.getElementById('step-ind-1'), ind2:document.getElementById('step-ind-2'), ind3:document.getElementById('step-ind-3'),
  dropzone:document.getElementById('dropzone'), fileInput:document.getElementById('fileInput'),
  fileIcon:document.getElementById('fileIcon'), fileName:document.getElementById('fileName'), fileMeta:document.getElementById('fileMeta'),
  removeFile:document.getElementById('removeFile'), formatChips:document.getElementById('formatChips'),
  qualityRow:document.getElementById('qualityRow'), qualitySlider:document.getElementById('qualitySlider'), qualityVal:document.getElementById('qualityVal'),
  convertBtn:document.getElementById('convertBtn'), convertLabel:document.getElementById('convertLabel'),
  btnSpinner:document.getElementById('btnSpinner'), progressWrap:document.getElementById('progressWrap'),
  progFill:document.getElementById('progFill'), progLabel:document.getElementById('progLabel'),
  doneTitle:document.getElementById('doneTitle'), doneMeta:document.getElementById('doneMeta'),
  previewBlock:document.getElementById('previewBlock'), dlSlot:document.getElementById('dlSlot'),
  shareBtn:document.getElementById('shareBtn'), resetBtn:document.getElementById('resetBtn'),
  toastRegion:document.getElementById('toastRegion'),
};

function withTransition(fn) {
  if (document.startViewTransition) return document.startViewTransition(fn);
  fn();
}

function gotoStep(n) {
  withTransition(() => {
    el.s1.classList.toggle('hidden', n !== 1);
    el.s2.classList.toggle('hidden', n !== 2);
    el.s3.classList.toggle('hidden', n !== 3);
    [el.ind1, el.ind2, el.ind3].forEach((ind, i) => {
      ind.classList.remove('is-active','is-done');
      if (i+1 === n) ind.classList.add('is-active');
      if (i+1 < n)  ind.classList.add('is-done');
      ind.setAttribute('aria-current', i+1 === n ? 'step' : 'false');
    });
  });
}

function initTheme() {
  const saved = localStorage.getItem('theme');
  const pref  = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = saved || pref;
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  withTransition(() => { document.documentElement.dataset.theme = next; });
  localStorage.setItem('theme', next);
}

let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredInstallPrompt = e; el.installBtn.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  el.installBtn.classList.add('hidden'); deferredInstallPrompt = null; toast('App installed!','ok');
});

function loadFile(file) {
  if (!file) return;
  revokeResults();
  state.file = file; state.format = null; state.results = [];
  el.fileIcon.textContent = FILE_ICONS[file.type] || '📁';
  el.fileName.textContent = file.name;
  el.fileMeta.textContent = formatBytes(file.size) + '  ·  ' + (file.type || 'unknown');
  buildChips(file.type);
  updateConvertBtn();
  hideQuality();
  gotoStep(2);
}

function buildChips(mimeType) {
  const formats = OUTPUT_FORMATS[mimeType];
  el.formatChips.innerHTML = '';
  if (!formats || formats.length === 0) {
    el.formatChips.innerHTML = '<p style="font-size:0.85rem;color:var(--text-3)">No conversions available for this file type.</p>';
    return;
  }
  formats.forEach(fmt => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (fmt === 'pdf' ? ' chip-pdf' : '');
    btn.textContent = FORMAT_LABELS[fmt] || fmt.toUpperCase();
    btn.dataset.format = fmt;
    btn.setAttribute('role','radio'); btn.setAttribute('aria-checked','false');
    btn.addEventListener('click', () => selectFormat(fmt));
    el.formatChips.appendChild(btn);
  });
}

function selectFormat(fmt) {
  state.format = fmt;
  el.formatChips.querySelectorAll('.chip').forEach(c => {
    const sel = c.dataset.format === fmt;
    c.classList.toggle('selected', sel);
    c.setAttribute('aria-checked', String(sel));
  });
  LOSSY_FORMATS.has(fmt) ? showQuality() : hideQuality();
  updateConvertBtn();
}

function showQuality() { el.qualityRow.classList.remove('hidden'); }
function hideQuality()  { el.qualityRow.classList.add('hidden'); }

function updateConvertBtn() {
  if (state.format) {
    el.convertBtn.disabled = false;
    el.convertLabel.textContent = `Convert to ${FORMAT_LABELS[state.format] || state.format.toUpperCase()}`;
    el.convertBtn.setAttribute('aria-busy','false');
  } else {
    el.convertBtn.disabled = true;
    el.convertLabel.textContent = 'Pick a format first';
  }
}

function reset() {
  revokeResults();
  state.file = null; state.format = null; state.results = []; state.converting = false;
  el.fileInput.value = ''; el.formatChips.innerHTML = '';
  el.previewBlock.innerHTML = ''; el.dlSlot.innerHTML = '';
  el.progressWrap.classList.add('hidden'); el.qualityRow.classList.add('hidden');
  el.shareBtn.classList.add('hidden');
  gotoStep(1);
}

function revokeResults() {
  state.results.forEach(r => URL.revokeObjectURL(r.url));
  state.results = [];
}

async function startConversion() {
  if (!state.file || !state.format || state.converting) return;
  state.converting = true;
  setLoading(true);
  state.results = [];
  try {
    await waitForLibs();
    const mime = state.file.type;
    if (state.format === 'pdf') {
      mime.startsWith('image/') ? await convertImageToPdf() : await convertTextToPdf();
    } else if (mime === 'application/pdf') {
      await convertPdfToImage();
    } else if (mime.startsWith('image/')) {
      await convertImageToImage();
    } else {
      await convertText();
    }
    await showResults();
  } catch (err) {
    console.error(err);
    toast('Conversion failed: ' + err.message, 'err');
    setLoading(false);
  } finally {
    state.converting = false;
  }
}

function setLoading(on) {
  el.convertBtn.disabled = on;
  el.convertBtn.setAttribute('aria-busy', String(on));
  el.btnSpinner.classList.toggle('hidden', !on);
  if (on) {
    el.convertLabel.textContent = 'Converting…';
    el.progressWrap.classList.remove('hidden');
    setProgress(0, 1);
  } else {
    el.progressWrap.classList.add('hidden');
  }
}

function setProgress(cur, total) {
  const pct = total > 0 ? Math.round((cur/total)*100) : 0;
  el.progFill.style.width = pct + '%';
  el.progFill.setAttribute('aria-valuenow', pct);
  el.progLabel.textContent = total > 1 ? `Page ${cur} of ${total}…` : 'Processing…';
}

// ── PDF → Image ──────────────────────────────────────────────────────────────
async function convertPdfToImage() {
  if (typeof pdfjsLib === 'undefined') throw new Error('PDF.js not loaded');
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const buffer = await state.file.arrayBuffer();
  const pdf    = await pdfjsLib.getDocument({ data: buffer }).promise;
  const total  = pdf.numPages;
  const mime   = mimeFor(state.format);
  const base   = baseName(state.file.name);
  const q      = state.quality / 100;
  for (let i = 1; i <= total; i++) {
    setProgress(i, total);
    const page     = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas   = document.createElement('canvas');
    canvas.width   = viewport.width;
    canvas.height  = viewport.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob     = await toBlob(canvas, mime, LOSSY_FORMATS.has(state.format) ? q : undefined);
    const filename = total > 1 ? `${base}_p${i}.${state.format}` : `${base}.${state.format}`;
    state.results.push({ blob, filename, url: URL.createObjectURL(blob) });
  }
}

// ── Image → Image ─────────────────────────────────────────────────────────────
function convertImageToImage() {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(state.file);
    const img    = new Image();
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (['jpeg','jpg','bmp'].includes(state.format)) {
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(objUrl);
        const mime     = mimeFor(state.format);
        const blob     = await toBlob(canvas, mime, LOSSY_FORMATS.has(state.format) ? state.quality/100 : undefined);
        const filename = `${baseName(state.file.name)}.${state.format}`;
        state.results.push({ blob, filename, url: URL.createObjectURL(blob) });
        setProgress(1, 1);
        resolve();
      } catch(e) { reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(objUrl); reject(new Error('Image failed to load')); };
    img.src = objUrl;
  });
}

// ── Image → PDF (NEW) ─────────────────────────────────────────────────────────
function convertImageToPdf() {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(state.file);
    const img    = new Image();
    img.onload = async () => {
      try {
        URL.revokeObjectURL(objUrl);
        setProgress(1, 1);
        const { jsPDF } = window.jspdf;
        const imgW    = img.naturalWidth;
        const imgH    = img.naturalHeight;
        const mmPerPx = 25.4 / 96;           // 96 dpi browser default
        const pageW   = imgW  * mmPerPx;
        const pageH   = imgH  * mmPerPx;
        const doc = new jsPDF({
          orientation: pageW >= pageH ? 'landscape' : 'portrait',
          unit: 'mm',
          format: [pageW, pageH],
        });
        // For formats natively supported by jsPDF use DataURL directly;
        // otherwise rasterise to canvas first to get a PNG.
        const nativeType = JSPDF_IMG_TYPE[state.file.type];
        let imgData, imgFmt;
        if (nativeType) {
          imgData = await fileToDataURL(state.file);
          imgFmt  = nativeType;
        } else {
          const canvas = document.createElement('canvas');
          canvas.width = imgW; canvas.height = imgH;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, imgW, imgH);
          ctx.drawImage(img, 0, 0);
          imgData = canvas.toDataURL('image/png');
          imgFmt  = 'PNG';
        }
        doc.addImage(imgData, imgFmt, 0, 0, pageW, pageH);
        const pdfBlob  = doc.output('blob');
        const filename = `${baseName(state.file.name)}.pdf`;
        state.results.push({ blob: pdfBlob, filename, url: URL.createObjectURL(pdfBlob) });
        resolve();
      } catch(e) { reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(objUrl); reject(new Error('Image failed to load')); };
    img.src = objUrl;
  });
}

// ── Text / HTML / JSON → PDF (NEW) ────────────────────────────────────────────
async function convertTextToPdf() {
  const raw  = await state.file.text();
  const mime = state.file.type;
  setProgress(1, 1);
  const { jsPDF } = window.jspdf;
  const doc    = new jsPDF({ orientation:'portrait', unit:'mm', format:'a4' });
  const pageW  = doc.internal.pageSize.getWidth();
  const pageH  = doc.internal.pageSize.getHeight();
  const margin = 15;
  const maxW   = pageW - margin * 2;
  const lineH  = 6;
  let   curY   = margin + 10;

  // Extract plain text
  let plain = raw;
  if (mime === 'text/html') {
    const parsed = new DOMParser().parseFromString(raw, 'text/html');
    plain = (parsed.body.innerText || parsed.body.textContent || '').trim();
  } else if (mime === 'application/json') {
    try { plain = JSON.stringify(JSON.parse(raw), null, 2); } catch { plain = raw; }
  }

  // Header
  doc.setFontSize(11); doc.setFont('Helvetica','bold'); doc.setTextColor(50,50,50);
  doc.text(baseName(state.file.name), margin, margin);
  doc.setDrawColor(180,180,180);
  doc.line(margin, margin + 3, pageW - margin, margin + 3);
  doc.setFont('Helvetica','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);

  for (const srcLine of plain.split('\n')) {
    const wrapped = doc.splitTextToSize(srcLine || ' ', maxW);
    for (const line of wrapped) {
      if (curY + lineH > pageH - margin) { doc.addPage(); curY = margin; }
      doc.text(line, margin, curY);
      curY += lineH;
    }
  }

  const pdfBlob  = doc.output('blob');
  const filename = `${baseName(state.file.name)}.pdf`;
  state.results.push({ blob: pdfBlob, filename, url: URL.createObjectURL(pdfBlob) });
}

// ── Text → other text formats ─────────────────────────────────────────────────
async function convertText() {
  const raw  = await state.file.text();
  const mime = state.file.type;
  let output = '', ext = state.format;
  if (mime === 'text/plain') {
    if (state.format === 'html')     { output = wrapInHtml(escHtml(raw), state.file.name, 'pre'); }
    else if (state.format === 'markdown') { output = raw; ext = 'md'; }
    else if (state.format === 'json') { output = JSON.stringify({ lines: raw.split('\n') }, null, 2); ext = 'json'; }
  } else if (mime === 'text/html') {
    if (state.format === 'txt')      { const d = new DOMParser().parseFromString(raw,'text/html'); output = (d.body.innerText||d.body.textContent||'').trim(); ext='txt'; }
    else if (state.format === 'markdown') { output = htmlToMd(raw); ext = 'md'; }
  } else if (mime === 'application/json') {
    let parsed; try { parsed = JSON.parse(raw); } catch { throw new Error('Invalid JSON'); }
    if (state.format === 'json')     { output = JSON.stringify(parsed,null,2); ext='json'; }
    else if (state.format === 'txt') { output = JSON.stringify(parsed,null,2); ext='txt'; }
    else if (state.format === 'html'){ output = jsonToHtml(parsed); ext='html'; }
  }
  setProgress(1, 1);
  const blob = new Blob([output], { type:'text/plain;charset=utf-8' });
  const filename = `${baseName(state.file.name)}.${ext}`;
  state.results.push({ blob, filename, url: URL.createObjectURL(blob) });
}

// ── Show results ──────────────────────────────────────────────────────────────
async function showResults() {
  setLoading(false);
  const count   = state.results.length;
  const isPdf   = state.format === 'pdf';
  const isImage = state.results[0]?.blob.type.startsWith('image/');

  el.doneTitle.textContent = 'Converted!';
  el.doneMeta.textContent  = count === 1
    ? `1 file · ${FORMAT_LABELS[state.format]}`
    : `${count} files · ${FORMAT_LABELS[state.format]} · will be zipped`;

  el.previewBlock.innerHTML = '';
  if (isImage && count <= 9) {
    const wrap = document.createElement('div');
    wrap.className = 'preview-thumbs';
    state.results.forEach(r => {
      const img = document.createElement('img');
      img.className='preview-thumb'; img.src=r.url; img.alt=r.filename; img.loading='lazy';
      wrap.appendChild(img);
    });
    el.previewBlock.appendChild(wrap);
  } else if (isPdf) {
    const badge = document.createElement('div');
    badge.className = 'preview-pdf-badge';
    badge.innerHTML = `<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><span>${state.results[0].filename}</span>`;
    el.previewBlock.appendChild(badge);
  } else if (!isImage) {
    const pre = document.createElement('div');
    pre.className = 'preview-text';
    const text = await state.results[0].blob.text();
    pre.textContent = text.length > 900 ? text.slice(0,900)+'\n…' : text;
    el.previewBlock.appendChild(pre);
  }

  el.dlSlot.innerHTML = '';
  if (count === 1) {
    const a = document.createElement('a');
    a.className='btn-download'; a.href=state.results[0].url; a.download=state.results[0].filename;
    a.innerHTML=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download ${state.results[0].filename}`;
    el.dlSlot.appendChild(a);
  } else {
    const btn = document.createElement('button');
    btn.className='btn-download';
    btn.innerHTML=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download all ${count} files as ZIP`;
    btn.addEventListener('click', downloadZip);
    el.dlSlot.appendChild(btn);
  }

  if (navigator.canShare && count === 1) {
    const r = state.results[0];
    const sf = new File([r.blob], r.filename, { type: r.blob.type });
    if (navigator.canShare({ files: [sf] })) {
      el.shareBtn.classList.remove('hidden');
      el.shareBtn.onclick = () => navigator.share({ files:[sf], title:'Converted file from FileShift' }).catch(()=>{});
    }
  }
  gotoStep(3);
  toast('Done! File ready to download.', 'ok');
}

async function downloadZip() {
  const zip = new JSZip();
  state.results.forEach(r => zip.file(r.filename, r.blob));
  const content = await zip.generateAsync({ type:'blob', compression:'DEFLATE', compressionOptions:{level:6} });
  saveAs(content, `${baseName(state.file.name)}_${state.format}.zip`);
}

// ── Utilities ─────────────────────────────────────────────────────────────────
function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function wrapInHtml(content, title, tag='p') {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>${escHtml(title)}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:2.5rem auto;padding:0 1.5rem;line-height:1.7;color:#1a1a1a}pre{white-space:pre-wrap;word-break:break-word;font-family:'Courier New',monospace;font-size:.9rem}</style></head><body><${tag}>${content}</${tag}></body></html>`;
}
function jsonToHtml(obj) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>JSON Viewer</title><style>body{background:#0d1117;color:#e6edf3;font-family:'Courier New',monospace;padding:2rem;font-size:.9rem;line-height:1.6}pre{white-space:pre-wrap;word-break:break-all}</style></head><body><pre>${escHtml(JSON.stringify(obj,null,2))}</pre></body></html>`;
}
function htmlToMd(html) {
  return html
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi,(_,n,t)=>'#'.repeat(+n)+' '+t+'\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi,'**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi,'**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi,'*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi,'*$1*')
    .replace(/<a[^>]+href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,'[$2]($1)')
    .replace(/<br\s*\/?>/gi,'\n')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi,'$1\n\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi,'- $1\n')
    .replace(/<[^>]+>/g,'')
    .replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
    .replace(/&nbsp;/g,' ').replace(/&quot;/g,'"')
    .replace(/\n{3,}/g,'\n\n').trim();
}
function toBlob(canvas, mime, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, mime, quality));
}
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload  = () => resolve(r.result);
    r.onerror = () => reject(new Error('FileReader failed'));
    r.readAsDataURL(file);
  });
}
function mimeFor(fmt) {
  return { jpeg:'image/jpeg', jpg:'image/jpeg', png:'image/png', webp:'image/webp', gif:'image/gif', bmp:'image/bmp' }[fmt] || 'image/png';
}
function baseName(name) { return name.replace(/\.[^/.]+$/,''); }
function formatBytes(b) {
  if (b < 1024) return b+' B';
  if (b < 1048576) return (b/1024).toFixed(1)+' KB';
  return (b/1048576).toFixed(1)+' MB';
}
function toast(msg, type='info') {
  const t = document.createElement('div');
  t.className=`toast toast-${type}`; t.textContent=msg; t.setAttribute('role','status');
  el.toastRegion.appendChild(t);
  setTimeout(() => { t.style.transition='opacity .3s,transform .3s'; t.style.opacity='0'; t.style.transform='translateY(8px)'; setTimeout(()=>t.remove(),350); }, 3000);
}

// ── Events ────────────────────────────────────────────────────────────────────
function initEvents() {
  el.themeToggle.addEventListener('click', toggleTheme);
  el.installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') el.installBtn.classList.add('hidden');
    deferredInstallPrompt = null;
  });
  el.hamburger.addEventListener('click', () => {
    const open = el.mobileMenu.classList.toggle('open');
    el.hamburger.setAttribute('aria-expanded', String(open));
    if (open) el.drawerClose.focus();
  });
  el.drawerClose.addEventListener('click', () => { el.mobileMenu.classList.remove('open'); el.hamburger.setAttribute('aria-expanded','false'); });
  el.mobileMenu.addEventListener('click', e => { if (e.target===el.mobileMenu) { el.mobileMenu.classList.remove('open'); el.hamburger.setAttribute('aria-expanded','false'); } });
  el.mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { el.mobileMenu.classList.remove('open'); el.hamburger.setAttribute('aria-expanded','false'); }));
  el.dropzone.addEventListener('dragover', e => { e.preventDefault(); el.dropzone.classList.add('over'); });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('over'));
  el.dropzone.addEventListener('drop', e => { e.preventDefault(); el.dropzone.classList.remove('over'); const f=e.dataTransfer.files[0]; if(f) loadFile(f); });
  el.dropzone.addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' ') { e.preventDefault(); el.fileInput.click(); } });
  el.fileInput.addEventListener('change', e => { const f=e.target.files[0]; if(f) loadFile(f); });
  el.removeFile.addEventListener('click', reset);
  el.qualitySlider.addEventListener('input', () => { state.quality=+el.qualitySlider.value; el.qualityVal.textContent=state.quality; el.qualitySlider.setAttribute('aria-valuenow',state.quality); });
  el.convertBtn.addEventListener('click', startConversion);
  el.resetBtn.addEventListener('click', reset);
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .then(reg => {
          console.log('[SW] Registered:', reg.scope);
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            nw.addEventListener('statechange', () => {
              if (nw.state==='installed' && navigator.serviceWorker.controller) toast('Update available — refresh to apply.','info');
            });
          });
        })
        .catch(err => console.warn('[SW] Registration failed:', err));
    });
  }
}

initTheme();
initEvents();
registerSW();
gotoStep(1);
