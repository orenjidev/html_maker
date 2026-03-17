// ═══════════════════════════════════════════════════
//  MAILFORGE — 100% CLIENT-SIDE (Vercel Free Tier)
//  Images: base64 encoded in browser
//  Attachments: in-memory blobs
//  Persistence: localStorage
//  No filesystem, no server uploads
// ═══════════════════════════════════════════════════

let blocks = [];
let selectedBlockId = null;
let undoStack = [];
let attachments = []; // { name, size, type, dataUrl }
let dragSrcIndex = null;

const SAVE_KEY = 'mailforge_v1';

// All Outlook-safe fonts for per-block font picker
const OUTLOOK_FONTS = {
  '':'(Use email default)',
  'Calibri, sans-serif':'Calibri',
  'Arial, Helvetica, sans-serif':'Arial',
  "'Arial Black', Arial, sans-serif":'Arial Black',
  "'Book Antiqua', Palatino, serif":'Book Antiqua',
  'Cambria, Georgia, serif':'Cambria',
  "'Candara', Calibri, sans-serif":'Candara',
  "'Century Gothic', sans-serif":'Century Gothic',
  "'Comic Sans MS', cursive":'Comic Sans MS',
  "Consolas, 'Courier New', monospace":'Consolas',
  'Constantia, Georgia, serif':'Constantia',
  'Corbel, Calibri, sans-serif':'Corbel',
  "'Courier New', Courier, monospace":'Courier New',
  "'Franklin Gothic Medium', Arial, sans-serif":'Franklin Gothic',
  'Garamond, Georgia, serif':'Garamond',
  'Georgia, serif':'Georgia',
  'Impact, Arial, sans-serif':'Impact',
  "'Lucida Console', Monaco, monospace":'Lucida Console',
  "'Lucida Sans Unicode', 'Lucida Grande', sans-serif":'Lucida Sans',
  "'Palatino Linotype', Palatino, serif":'Palatino Linotype',
  'Segoe UI, Tahoma, sans-serif':'Segoe UI',
  'Tahoma, Geneva, sans-serif':'Tahoma',
  "'Times New Roman', Times, serif":'Times New Roman',
  "'Trebuchet MS', sans-serif":'Trebuchet MS',
  'Verdana, Geneva, sans-serif':'Verdana',
};

const defaults = {
  heading:  { tag:'h1', text:'Your Heading Here', color:'#1a1a2e', align:'center', fontSize:28, padding:'20px 30px', fontFamily:'' },
  text:     { text:'Write your email content here. Customize styling in the properties panel.', color:'#444444', align:'left', fontSize:15, lineHeight:1.6, padding:'10px 30px', fontFamily:'' },
  image:    { src:'', alt:'Image', width:'100%', align:'center', padding:'10px 30px', linkUrl:'' },
  button:   { text:'Click Here', url:'#', bgColor:'#6e7eff', textColor:'#ffffff', borderRadius:6, fontSize:16, padding:'10px 30px', align:'center', fontFamily:'' },
  divider:  { color:'#e0e0e0', thickness:1, style:'solid', padding:'10px 30px' },
  spacer:   { height:30 },
  columns:  { leftText:'Left column content', rightText:'Right column content', color:'#444444', padding:'10px 30px', gap:20, fontFamily:'' },
  social:   { padding:'20px 30px', align:'center', platforms:'facebook,twitter,linkedin' },
  html:     { code:'<p style="text-align:center;color:#888;">Custom HTML here</p>', padding:'10px 30px' }
};

// ── Helpers ──
const uid = () => 'b' + Math.random().toString(36).substr(2, 9);
const escH = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const escA = s => String(s).replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const $ = id => document.getElementById(id);

function showToast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

// ── Undo ──
function saveUndo() {
  undoStack.push(JSON.stringify(blocks));
  if (undoStack.length > 40) undoStack.shift();
}

// ── Block operations (all on window for onclick) ──
window.undoAction = () => {
  if (!undoStack.length) return;
  blocks = JSON.parse(undoStack.pop());
  selectedBlockId = null;
  renderCanvas(); renderProps();
};

window.addBlock = (type, index) => {
  saveUndo();
  const b = { id: uid(), type, data: JSON.parse(JSON.stringify(defaults[type])) };
  typeof index === 'number' ? blocks.splice(index, 0, b) : blocks.push(b);
  selectedBlockId = b.id;
  renderCanvas(); renderProps(); autoSave();
};

window.removeBlock = id => {
  saveUndo();
  blocks = blocks.filter(b => b.id !== id);
  if (selectedBlockId === id) selectedBlockId = null;
  renderCanvas(); renderProps(); autoSave();
};

window.moveBlock = (id, dir) => {
  const i = blocks.findIndex(b => b.id === id);
  const n = i + dir;
  if (n < 0 || n >= blocks.length) return;
  saveUndo();
  [blocks[i], blocks[n]] = [blocks[n], blocks[i]];
  renderCanvas(); autoSave();
};

window.duplicateBlock = id => {
  const i = blocks.findIndex(b => b.id === id);
  if (i === -1) return;
  saveUndo();
  const c = JSON.parse(JSON.stringify(blocks[i]));
  c.id = uid();
  blocks.splice(i + 1, 0, c);
  selectedBlockId = c.id;
  renderCanvas(); renderProps(); autoSave();
};

window.selectBlock = id => {
  selectedBlockId = id;
  renderCanvas(); renderProps();
};

window.clearCanvas = () => {
  if (!blocks.length) return;
  if (!confirm('Clear all blocks?')) return;
  saveUndo();
  blocks = []; selectedBlockId = null;
  renderCanvas(); renderProps(); showToast('Canvas cleared'); autoSave();
};

// ═══════════════════════════════════════
//  BLOCK → EMAIL HTML
// ═══════════════════════════════════════
function ff(d) { return d.fontFamily ? d.fontFamily : 'inherit'; } // font-family helper

function blockHTML(b) {
  const d = b.data;
  switch (b.type) {
    case 'heading':
      return `<${d.tag} style="margin:0;padding:${d.padding};color:${d.color};text-align:${d.align};font-size:${d.fontSize}px;font-family:${ff(d)};">${escH(d.text)}</${d.tag}>`;
    case 'text':
      return `<div style="padding:${d.padding};color:${d.color};text-align:${d.align};font-size:${d.fontSize}px;line-height:${d.lineHeight};font-family:${ff(d)};">${d.text.replace(/\n/g, '<br>')}</div>`;
    case 'image': {
      const img = d.src
        ? `<img src="${escA(d.src)}" alt="${escA(d.alt)}" style="max-width:${d.width};height:auto;display:block;margin:0 auto;border:0;">`
        : `<div class="img-upload-zone">🖼 Click to upload or paste image URL</div>`;
      return `<div style="padding:${d.padding};text-align:${d.align};">${d.linkUrl ? `<a href="${escA(d.linkUrl)}" target="_blank">${img}</a>` : img}</div>`;
    }
    case 'button':
      return `<div style="padding:${d.padding};text-align:${d.align};"><a href="${escA(d.url)}" target="_blank" style="display:inline-block;padding:12px 32px;background:${d.bgColor};color:${d.textColor};text-decoration:none;border-radius:${d.borderRadius}px;font-size:${d.fontSize}px;font-weight:600;font-family:${ff(d)};">${escH(d.text)}</a></div>`;
    case 'divider':
      return `<div style="padding:${d.padding};"><hr style="border:none;border-top:${d.thickness}px ${d.style} ${d.color};margin:0;"></div>`;
    case 'spacer':
      return `<div style="height:${d.height}px;"></div>`;
    case 'columns':
      return `<div style="padding:${d.padding};"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:50%;vertical-align:top;padding-right:${d.gap / 2}px;color:${d.color};font-size:14px;font-family:${ff(d)};">${d.leftText.replace(/\n/g, '<br>')}</td><td style="width:50%;vertical-align:top;padding-left:${d.gap / 2}px;color:${d.color};font-size:14px;font-family:${ff(d)};">${d.rightText.replace(/\n/g, '<br>')}</td></tr></table></div>`;
    case 'social': {
      const ps = d.platforms.split(',').map(p => p.trim()).filter(Boolean);
      const ic = { facebook: '🔵 Facebook', twitter: '🐦 Twitter', linkedin: '🔗 LinkedIn', instagram: '📷 Instagram', youtube: '▶ YouTube' };
      return `<div style="padding:${d.padding};text-align:${d.align};">${ps.map(p => `<a href="#" style="display:inline-block;margin:0 8px;color:#6e7eff;text-decoration:none;font-size:13px;">${ic[p] || p}</a>`).join('')}</div>`;
    }
    case 'html':
      return `<div style="padding:${d.padding};">${d.code}</div>`;
    default: return '';
  }
}

// ═══════════════════════════════════════
//  RENDER CANVAS
// ═══════════════════════════════════════
function renderCanvas() {
  const container = $('blocksContainer'), empty = $('emptyState');
  if (!blocks.length) { container.innerHTML = ''; empty.style.display = 'flex'; return; }
  empty.style.display = 'none';

  container.innerHTML = blocks.map((b, i) => `
    <div class="canvas-block ${b.id === selectedBlockId ? 'selected' : ''}" data-id="${b.id}" data-index="${i}" draggable="true">
      <div class="block-toolbar">
        <button title="Move Up" data-act="up" data-bid="${b.id}">▲</button>
        <button title="Move Down" data-act="down" data-bid="${b.id}">▼</button>
        <button title="Duplicate" data-act="dup" data-bid="${b.id}">⧉</button>
        <button class="del" title="Delete" data-act="del" data-bid="${b.id}">✕</button>
      </div>
      ${blockHTML(b)}
    </div>`).join('');

  // Toolbar buttons
  container.querySelectorAll('.block-toolbar button').forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation();
      const id = btn.dataset.bid, a = btn.dataset.act;
      if (a === 'up') moveBlock(id, -1);
      else if (a === 'down') moveBlock(id, 1);
      else if (a === 'dup') duplicateBlock(id);
      else if (a === 'del') removeBlock(id);
    };
  });

  // Select + drag on canvas blocks
  container.querySelectorAll('.canvas-block').forEach(el => {
    el.onclick = () => selectBlock(el.dataset.id);
    el.ondragstart = e => {
      if (e.dataTransfer.types.includes('block-type')) return;
      dragSrcIndex = +el.dataset.index;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragSrcIndex);
      el.style.opacity = '.4';
    };
    el.ondragover = e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
    el.ondrop = e => {
      e.preventDefault(); e.stopPropagation();
      const ti = +el.dataset.index;
      if (dragSrcIndex === null || dragSrcIndex === ti) return;
      saveUndo();
      const [m] = blocks.splice(dragSrcIndex, 1);
      blocks.splice(ti, 0, m);
      dragSrcIndex = null;
      renderCanvas(); autoSave();
    };
    el.ondragend = e => { el.style.opacity = '1'; dragSrcIndex = null; };
  });

  // Image upload click zones
  container.querySelectorAll('.img-upload-zone').forEach(zone => {
    zone.onclick = e => {
      e.stopPropagation();
      const id = zone.closest('.canvas-block').dataset.id;
      selectedBlockId = id; renderProps();
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = () => { if (inp.files[0]) readImage(id, inp.files[0]); };
      inp.click();
    };
  });
}

// ═══════════════════════════════════════
//  IMAGE → BASE64 (no server!)
// ═══════════════════════════════════════
function readImage(blockId, file) {
  const r = new FileReader();
  r.onload = () => {
    const b = blocks.find(b => b.id === blockId);
    if (b) { saveUndo(); b.data.src = r.result; selectedBlockId = blockId; renderCanvas(); renderProps(); showToast('Image added'); autoSave(); }
  };
  r.readAsDataURL(file);
}

window.promptImageUpload = id => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { if (inp.files[0]) readImage(id, inp.files[0]); };
  inp.click();
};

// ═══════════════════════════════════════
//  PROPERTIES PANEL
// ═══════════════════════════════════════
function renderProps() {
  const pe = $('propsEmpty'), pc = $('propsContent');
  if (!selectedBlockId) { pe.style.display = 'block'; pc.style.display = 'none'; return; }
  const b = blocks.find(b => b.id === selectedBlockId);
  if (!b) return;
  pe.style.display = 'none'; pc.style.display = 'block';

  let h = `<h4 style="margin-bottom:14px;font-size:13px;color:var(--acc);text-transform:capitalize;">${b.type} Properties</h4>`;
  const d = b.data;

  switch (b.type) {
    case 'heading':
      h += fSel('Tag', 'tag', d.tag, { h1: 'H1', h2: 'H2', h3: 'H3', h4: 'H4' });
      h += fTxt('Text', 'text', d.text);
      h += fFont('Font', 'fontFamily', d.fontFamily);
      h += fClr('Color', 'color', d.color);
      h += fSel('Align', 'align', d.align, { left: 'Left', center: 'Center', right: 'Right' });
      h += fNum('Font Size', 'fontSize', d.fontSize, 10, 72);
      h += fTxt('Padding', 'padding', d.padding);
      break;
    case 'text':
      h += fArea('Content', 'text', d.text);
      h += fFont('Font', 'fontFamily', d.fontFamily);
      h += fClr('Color', 'color', d.color);
      h += fSel('Align', 'align', d.align, { left: 'Left', center: 'Center', right: 'Right' });
      h += fNum('Font Size', 'fontSize', d.fontSize, 10, 36);
      h += fNum('Line Height', 'lineHeight', d.lineHeight, 1, 3, 0.1);
      h += fTxt('Padding', 'padding', d.padding);
      break;
    case 'image':
      h += `<div class="form-group"><label>Image</label>
        <button class="btn btn-sm" style="width:100%;margin-bottom:6px;" onclick="promptImageUpload('${b.id}')">📁 Upload Image File</button>
        <input type="text" placeholder="Or paste image URL..." value="${escA(d.src.startsWith('data:') ? '(uploaded file)' : d.src)}" onchange="updateProp('src',this.value)">
      </div>`;
      h += fTxt('Alt Text', 'alt', d.alt);
      h += fTxt('Max Width', 'width', d.width);
      h += fTxt('Link URL', 'linkUrl', d.linkUrl);
      h += fSel('Align', 'align', d.align, { left: 'Left', center: 'Center', right: 'Right' });
      h += fTxt('Padding', 'padding', d.padding);
      if (d.src) h += `<div style="margin-top:6px;"><img src="${escA(d.src)}" style="max-width:100%;border-radius:6px;border:1px solid var(--bdr);"></div>`;
      break;
    case 'button':
      h += fTxt('Text', 'text', d.text);
      h += fTxt('URL', 'url', d.url);
      h += fFont('Font', 'fontFamily', d.fontFamily);
      h += fClr('Background', 'bgColor', d.bgColor);
      h += fClr('Text Color', 'textColor', d.textColor);
      h += fNum('Border Radius', 'borderRadius', d.borderRadius, 0, 50);
      h += fNum('Font Size', 'fontSize', d.fontSize, 10, 36);
      h += fSel('Align', 'align', d.align, { left: 'Left', center: 'Center', right: 'Right' });
      h += fTxt('Padding', 'padding', d.padding);
      break;
    case 'divider':
      h += fClr('Color', 'color', d.color);
      h += fNum('Thickness', 'thickness', d.thickness, 1, 10);
      h += fSel('Style', 'style', d.style, { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted' });
      h += fTxt('Padding', 'padding', d.padding);
      break;
    case 'spacer':
      h += fNum('Height (px)', 'height', d.height, 5, 200);
      break;
    case 'columns':
      h += fArea('Left Column', 'leftText', d.leftText);
      h += fArea('Right Column', 'rightText', d.rightText);
      h += fFont('Font', 'fontFamily', d.fontFamily);
      h += fClr('Text Color', 'color', d.color);
      h += fNum('Gap (px)', 'gap', d.gap, 0, 60);
      h += fTxt('Padding', 'padding', d.padding);
      break;
    case 'social':
      h += fTxt('Platforms (comma-sep)', 'platforms', d.platforms);
      h += `<div style="font-size:10px;color:var(--t3);margin-top:-6px;margin-bottom:10px;">facebook, twitter, linkedin, instagram, youtube</div>`;
      h += fSel('Align', 'align', d.align, { left: 'Left', center: 'Center', right: 'Right' });
      h += fTxt('Padding', 'padding', d.padding);
      break;
    case 'html':
      h += fArea('HTML Code', 'code', d.code);
      h += fTxt('Padding', 'padding', d.padding);
      break;
  }
  pc.innerHTML = h;
}

// Form helpers
function fTxt(l, p, v) { return `<div class="form-group"><label>${l}</label><input type="text" value="${escA(v)}" onchange="updateProp('${p}',this.value)"></div>`; }
function fArea(l, p, v) { return `<div class="form-group"><label>${l}</label><textarea onchange="updateProp('${p}',this.value)">${escH(v)}</textarea></div>`; }
function fNum(l, p, v, mi, ma, s) { return `<div class="form-group"><label>${l}</label><input type="number" value="${v}" min="${mi}" max="${ma}" step="${s || 1}" onchange="updateProp('${p}',parseFloat(this.value))"></div>`; }
function fClr(l, p, v) { return `<div class="form-group"><label>${l}</label><div class="color-row"><input type="color" value="${v}" onchange="updateProp('${p}',this.value);this.nextElementSibling.value=this.value;"><input type="text" value="${v}" onchange="updateProp('${p}',this.value);this.previousElementSibling.value=this.value;"></div></div>`; }
function fSel(l, p, v, opts) { return `<div class="form-group"><label>${l}</label><select onchange="updateProp('${p}',this.value)">${Object.entries(opts).map(([k, t]) => `<option value="${k}"${k === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`; }
function fFont(l, p, v) {
  const opts = Object.entries(OUTLOOK_FONTS).map(([val, label]) => {
    const sel = val === (v || '') ? ' selected' : '';
    const preview = val ? ` style="font-family:${val}"` : '';
    return `<option value="${escA(val)}"${sel}${preview}>${label}</option>`;
  }).join('');
  return `<div class="form-group"><label>${l} <span style="font-weight:400;text-transform:none;letter-spacing:0;color:var(--t3)">(Outlook-safe)</span></label><select onchange="updateProp('${p}',this.value)">${opts}</select></div>`;
}

window.updateProp = (prop, val) => {
  const b = blocks.find(b => b.id === selectedBlockId);
  if (!b) return;
  saveUndo();
  b.data[prop] = val;
  renderCanvas();
  const el = document.querySelector(`.canvas-block[data-id="${selectedBlockId}"]`);
  if (el) el.classList.add('selected');
  autoSave();
};

// ═══════════════════════════════════════
//  ATTACHMENTS (in-memory, no server)
// ═══════════════════════════════════════
function initAttachments() {
  const zone = $('attachZone');
  const inp = $('attachInput');

  zone.onclick = () => inp.click();
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('dragover'); };
  zone.ondragleave = () => zone.classList.remove('dragover');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('dragover'); addAttachments(e.dataTransfer.files); };
  inp.onchange = () => { addAttachments(inp.files); inp.value = ''; };
}

function addAttachments(files) {
  for (const f of files) {
    const r = new FileReader();
    r.onload = () => {
      attachments.push({ name: f.name, size: f.size, type: f.type, dataUrl: r.result });
      renderAttachments();
    };
    r.readAsDataURL(f);
  }
  showToast(`${files.length} file(s) attached`);
}

window.removeAttachment = i => { attachments.splice(i, 1); renderAttachments(); };

function renderAttachments() {
  const list = $('attachmentList');
  const note = $('attachNote');
  if (!attachments.length) { list.innerHTML = ''; note.style.display = 'none'; return; }
  note.style.display = 'block';
  list.innerHTML = attachments.map((a, i) => {
    const icon = a.type.startsWith('image') ? '🖼' : a.type.includes('pdf') ? '📄' : '📎';
    const sz = a.size < 1024 ? a.size + ' B' : a.size < 1048576 ? (a.size / 1024).toFixed(1) + ' KB' : (a.size / 1048576).toFixed(1) + ' MB';
    return `<div class="attachment-item">
      <div class="file-icon">${icon}</div>
      <div class="file-info"><div class="file-name">${escH(a.name)}</div><div class="file-size">${sz}</div></div>
      <button class="remove-file" onclick="removeAttachment(${i})">✕</button>
    </div>`;
  }).join('');
}

// ═══════════════════════════════════════
//  EMAIL SETTINGS
// ═══════════════════════════════════════
window.updateEmailSetting = () => {
  const canvas = $('emailCanvas');
  canvas.style.width = $('emailWidth').value + 'px';
  canvas.style.background = $('emailBg').value || '#fff';
  canvas.style.fontFamily = $('emailFont').value;
  autoSave();
};

function getSettings() {
  return {
    bgColor: $('emailBg').value,
    width: parseInt($('emailWidth').value),
    fontFamily: $('emailFont').value
  };
}

// ═══════════════════════════════════════
//  GENERATE FULL EMAIL HTML
// ═══════════════════════════════════════
function generateFullHTML() {
  const s = getSettings();
  const inner = blocks.map(b => blockHTML(b)).join('\n            ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email</title>
</head>
<body style="margin:0;padding:0;background:${s.bgColor};font-family:${s.fontFamily};">
  <center>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${s.bgColor};">
      <tr>
        <td align="center" style="padding:20px 10px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${s.width}" style="max-width:${s.width}px;background:#ffffff;border-radius:8px;overflow:hidden;">
            <tr><td>
            ${inner}
            </td></tr>
          </table>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`;
}

// ═══════════════════════════════════════
//  TABS / PREVIEW / EXPORT
// ═══════════════════════════════════════
function initTabs() {
  document.querySelectorAll('.panel-tab').forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.panel-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      $('tab-' + tab.dataset.tab).classList.add('active');
      if (tab.dataset.tab === 'preview') refreshPreview();
      if (tab.dataset.tab === 'code') refreshCode();
    };
  });
  document.querySelectorAll('.preview-device').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.preview-device').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      $('previewFrame').style.width = btn.dataset.w + 'px';
    };
  });
}

window.refreshPreview = () => { $('previewFrame').srcdoc = generateFullHTML(); };
function refreshCode() { $('codeOutput').textContent = generateFullHTML(); }

window.exportHTML = () => {
  navigator.clipboard.writeText(generateFullHTML()).then(() => showToast('HTML copied to clipboard!'));
};

window.downloadHTML = () => {
  const blob = new Blob([generateFullHTML()], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'email.html';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Downloaded email.html');
};

// ═══════════════════════════════════════
//  PERSISTENCE (localStorage)
// ═══════════════════════════════════════
let saveTimer = null;
function autoSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      // Don't save base64 images to localStorage (too large)
      const lite = blocks.map(b => {
        if (b.type === 'image' && b.data.src && b.data.src.startsWith('data:')) {
          return { ...b, data: { ...b.data, src: '' } }; // strip base64 for storage
        }
        return b;
      });
      localStorage.setItem(SAVE_KEY, JSON.stringify({ blocks: lite, settings: getSettings() }));
    } catch (e) { /* quota exceeded, ignore */ }
  }, 800);
}

window.saveProject = () => {
  const data = JSON.stringify({ blocks, settings: getSettings() }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mailforge-project.json';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Project saved as JSON');
};

window.loadProject = () => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json';
  inp.onchange = () => {
    if (!inp.files[0]) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (data.blocks) { saveUndo(); blocks = data.blocks; }
        if (data.settings) {
          $('emailBg').value = data.settings.bgColor || '#f4f4f7';
          $('emailBgText').value = data.settings.bgColor || '#f4f4f7';
          $('emailWidth').value = data.settings.width || 600;
          $('emailFont').value = data.settings.fontFamily || 'Arial, Helvetica, sans-serif';
          updateEmailSetting();
        }
        selectedBlockId = null;
        renderCanvas(); renderProps();
        showToast('Project loaded');
      } catch { showToast('Invalid project file'); }
    };
    r.readAsText(inp.files[0]);
  };
  inp.click();
};

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.blocks) blocks = data.blocks;
    if (data.settings) {
      $('emailBg').value = data.settings.bgColor || '#f4f4f7';
      $('emailBgText').value = data.settings.bgColor || '#f4f4f7';
      $('emailWidth').value = data.settings.width || 600;
      if (data.settings.fontFamily) $('emailFont').value = data.settings.fontFamily;
      updateEmailSetting();
    }
  } catch { /* ignore */ }
}

// ═══════════════════════════════════════
//  SIDEBAR DRAG → CANVAS
// ═══════════════════════════════════════
function initPaletteDrag() {
  document.querySelectorAll('.block-item').forEach(item => {
    item.ondragstart = e => {
      e.dataTransfer.setData('block-type', item.dataset.type);
      e.dataTransfer.effectAllowed = 'copy';
    };
    item.ondblclick = () => { addBlock(item.dataset.type); showToast(`${item.dataset.type} block added`); };
  });

  const canvas = $('emailCanvas');
  canvas.ondragover = e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = e.dataTransfer.types.includes('block-type') ? 'copy' : 'move';
  };
  canvas.ondrop = e => {
    e.preventDefault();
    const type = e.dataTransfer.getData('block-type');
    if (type) { addBlock(type); showToast(`${type} block added`); }
  };
}

// ═══════════════════════════════════════
//  INIT
// ═══════════════════════════════════════
loadFromStorage();
renderCanvas();
renderProps();
initPaletteDrag();
initTabs();
initAttachments();
