// ═══════════════════════════════════════
//  STATE
// ═══════════════════════════════════════
let blocks = [];
let selectedBlockId = null;
let undoStack = [];
let attachments = [];
let dragSrcIndex = null;
let autoSaveTimer = null;

const defaults = {
  heading:  { tag:'h1', text:'Your Heading Here', color:'#1a1a2e', align:'center', fontSize:28, padding:'20px 30px' },
  text:     { text:'Write your email content here. You can customize the styling in the properties panel.', color:'#444444', align:'left', fontSize:15, lineHeight:1.6, padding:'10px 30px' },
  image:    { src:'', alt:'Image', width:'100%', align:'center', padding:'10px 30px', linkUrl:'' },
  button:   { text:'Click Here', url:'#', bgColor:'#6c7bf7', textColor:'#ffffff', borderRadius:6, fontSize:16, padding:'10px 30px', align:'center' },
  divider:  { color:'#e0e0e0', thickness:1, style:'solid', padding:'10px 30px' },
  spacer:   { height:30 },
  columns:  { leftText:'Left column content', rightText:'Right column content', color:'#444444', padding:'10px 30px', gap:20 },
  social:   { padding:'20px 30px', align:'center', platforms:'facebook,twitter,linkedin' },
  html:     { code:'<p style="text-align:center;color:#888;">Custom HTML here</p>', padding:'10px 30px' }
};

// ═══════════════════════════════════════
//  UTILS
// ═══════════════════════════════════════
function uid() { return 'b' + Math.random().toString(36).substr(2, 9); }
function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function escAttr(s) { return String(s).replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function syncColor(fromId, toId) {
  document.getElementById(toId).value = document.getElementById(fromId).value;
}

// ═══════════════════════════════════════
//  BLOCK MANAGEMENT
// ═══════════════════════════════════════
function saveUndo() {
  undoStack.push(JSON.stringify(blocks));
  if (undoStack.length > 40) undoStack.shift();
}

function undoAction() {
  if (!undoStack.length) return;
  blocks = JSON.parse(undoStack.pop());
  selectedBlockId = null;
  renderCanvas();
  renderProps();
}

function addBlock(type, index) {
  saveUndo();
  const id = uid();
  const data = JSON.parse(JSON.stringify(defaults[type]));
  const block = { id, type, data };
  if (typeof index === 'number') blocks.splice(index, 0, block);
  else blocks.push(block);
  selectedBlockId = id;
  renderCanvas();
  renderProps();
  triggerAutoSave();
}

function removeBlock(id) {
  saveUndo();
  blocks = blocks.filter(b => b.id !== id);
  if (selectedBlockId === id) selectedBlockId = null;
  renderCanvas();
  renderProps();
  triggerAutoSave();
}

function moveBlock(id, dir) {
  const i = blocks.findIndex(b => b.id === id);
  const ni = i + dir;
  if (ni < 0 || ni >= blocks.length) return;
  saveUndo();
  [blocks[i], blocks[ni]] = [blocks[ni], blocks[i]];
  renderCanvas();
  triggerAutoSave();
}

function duplicateBlock(id) {
  const i = blocks.findIndex(b => b.id === id);
  if (i === -1) return;
  saveUndo();
  const clone = JSON.parse(JSON.stringify(blocks[i]));
  clone.id = uid();
  blocks.splice(i + 1, 0, clone);
  selectedBlockId = clone.id;
  renderCanvas();
  renderProps();
  triggerAutoSave();
}

function selectBlock(id) {
  selectedBlockId = id;
  renderCanvas();
  renderProps();
}

function clearCanvas() {
  if (!blocks.length) return;
  saveUndo();
  blocks = [];
  selectedBlockId = null;
  renderCanvas();
  renderProps();
  showToast('Canvas cleared');
  triggerAutoSave();
}

// ═══════════════════════════════════════
//  BLOCK → EMAIL HTML
// ═══════════════════════════════════════
function blockToEmailHTML(b) {
  const d = b.data;
  switch (b.type) {
    case 'heading':
      return `<${d.tag} style="margin:0;padding:${d.padding};color:${d.color};text-align:${d.align};font-size:${d.fontSize}px;font-family:inherit;">${escHtml(d.text)}</${d.tag}>`;
    case 'text':
      return `<div style="padding:${d.padding};color:${d.color};text-align:${d.align};font-size:${d.fontSize}px;line-height:${d.lineHeight};font-family:inherit;">${d.text.replace(/\n/g,'<br>')}</div>`;
    case 'image': {
      const img = d.src
        ? `<img src="${escAttr(d.src)}" alt="${escAttr(d.alt)}" style="max-width:${d.width};height:auto;display:block;margin:0 auto;border:0;">`
        : `<div class="img-upload-zone">🖼 Click to upload or paste image URL</div>`;
      const wrapped = d.linkUrl ? `<a href="${escAttr(d.linkUrl)}" target="_blank">${img}</a>` : img;
      return `<div style="padding:${d.padding};text-align:${d.align};">${wrapped}</div>`;
    }
    case 'button':
      return `<div style="padding:${d.padding};text-align:${d.align};"><a href="${escAttr(d.url)}" target="_blank" style="display:inline-block;padding:12px 32px;background:${d.bgColor};color:${d.textColor};text-decoration:none;border-radius:${d.borderRadius}px;font-size:${d.fontSize}px;font-weight:600;font-family:inherit;">${escHtml(d.text)}</a></div>`;
    case 'divider':
      return `<div style="padding:${d.padding};"><hr style="border:none;border-top:${d.thickness}px ${d.style} ${d.color};margin:0;"></div>`;
    case 'spacer':
      return `<div style="height:${d.height}px;"></div>`;
    case 'columns':
      return `<div style="padding:${d.padding};"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:50%;vertical-align:top;padding-right:${d.gap/2}px;color:${d.color};font-size:14px;font-family:inherit;">${d.leftText.replace(/\n/g,'<br>')}</td><td style="width:50%;vertical-align:top;padding-left:${d.gap/2}px;color:${d.color};font-size:14px;font-family:inherit;">${d.rightText.replace(/\n/g,'<br>')}</td></tr></table></div>`;
    case 'social': {
      const plats = d.platforms.split(',').map(p=>p.trim()).filter(Boolean);
      const icons = {facebook:'🔵 Facebook',twitter:'🐦 Twitter',linkedin:'🔗 LinkedIn',instagram:'📷 Instagram',youtube:'▶ YouTube'};
      const links = plats.map(p=>`<a href="#" style="display:inline-block;margin:0 8px;color:#6c7bf7;text-decoration:none;font-size:13px;">${icons[p]||p}</a>`).join('');
      return `<div style="padding:${d.padding};text-align:${d.align};">${links}</div>`;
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
  const container = document.getElementById('blocksContainer');
  const empty = document.getElementById('emptyState');
  if (!blocks.length) { container.innerHTML = ''; empty.style.display = 'flex'; return; }
  empty.style.display = 'none';

  container.innerHTML = blocks.map((b, i) => `
    <div class="canvas-block ${b.id===selectedBlockId?'selected':''}"
         data-id="${b.id}" data-index="${i}" draggable="true"
         onclick="selectBlock('${b.id}')"
         ondragstart="onCanvasDragStart(event,${i})"
         ondragover="onCanvasDragOver(event)"
         ondrop="onCanvasDrop(event,${i})"
         ondragend="onCanvasDragEnd(event)">
      <div class="block-toolbar">
        <button title="Move Up" onclick="event.stopPropagation();moveBlock('${b.id}',-1)">▲</button>
        <button title="Move Down" onclick="event.stopPropagation();moveBlock('${b.id}',1)">▼</button>
        <button title="Duplicate" onclick="event.stopPropagation();duplicateBlock('${b.id}')">⧉</button>
        <button class="del" title="Delete" onclick="event.stopPropagation();removeBlock('${b.id}')">✕</button>
      </div>
      ${blockToEmailHTML(b)}
    </div>
  `).join('');

  // Image upload zones
  container.querySelectorAll('.img-upload-zone').forEach(zone => {
    zone.onclick = e => {
      e.stopPropagation();
      const blockEl = zone.closest('.canvas-block');
      const id = blockEl.dataset.id;
      selectedBlockId = id;
      renderProps();
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = () => { if (inp.files[0]) uploadImageForBlock(id, inp.files[0]); };
      inp.click();
    };
  });
}

// ═══════════════════════════════════════
//  DRAG & DROP — Palette → Canvas
// ═══════════════════════════════════════
document.querySelectorAll('.block-item').forEach(item => {
  item.addEventListener('dragstart', e => {
    e.dataTransfer.setData('block-type', item.dataset.type);
    e.dataTransfer.effectAllowed = 'copy';
  });
  item.addEventListener('dblclick', () => {
    addBlock(item.dataset.type);
    showToast(`${item.dataset.type} block added`);
  });
});

const emailCanvas = document.getElementById('emailCanvas');
emailCanvas.addEventListener('dragover', e => {
  e.preventDefault();
  e.dataTransfer.dropEffect = e.dataTransfer.types.includes('block-type') ? 'copy' : 'move';
});
emailCanvas.addEventListener('drop', e => {
  e.preventDefault();
  const type = e.dataTransfer.getData('block-type');
  if (type) { addBlock(type); showToast(`${type} block added`); }
});

// ═══════════════════════════════════════
//  DRAG & DROP — Reorder
// ═══════════════════════════════════════
function onCanvasDragStart(e, index) {
  if (e.dataTransfer.types.includes('block-type')) return;
  dragSrcIndex = index;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', index);
  e.target.style.opacity = '0.4';
}
function onCanvasDragOver(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
function onCanvasDrop(e, targetIndex) {
  e.preventDefault(); e.stopPropagation();
  if (dragSrcIndex === null || dragSrcIndex === targetIndex) return;
  saveUndo();
  const [moved] = blocks.splice(dragSrcIndex, 1);
  blocks.splice(targetIndex, 0, moved);
  dragSrcIndex = null;
  renderCanvas();
  triggerAutoSave();
}
function onCanvasDragEnd(e) { e.target.style.opacity = '1'; dragSrcIndex = null; }

// ═══════════════════════════════════════
//  PROPERTIES PANEL
// ═══════════════════════════════════════
function renderProps() {
  const emptyEl = document.getElementById('propsEmpty');
  const contentEl = document.getElementById('propsContent');
  if (!selectedBlockId) { emptyEl.style.display = 'block'; contentEl.style.display = 'none'; return; }
  const b = blocks.find(b => b.id === selectedBlockId);
  if (!b) return;
  emptyEl.style.display = 'none';
  contentEl.style.display = 'block';

  let html = `<h4 style="margin-bottom:14px;font-size:14px;color:var(--accent);text-transform:capitalize;">${b.type} Properties</h4>`;
  const d = b.data;

  switch (b.type) {
    case 'heading':
      html += formSelect('Tag','tag',d.tag,{h1:'H1',h2:'H2',h3:'H3',h4:'H4'});
      html += formText('Text','text',d.text);
      html += formColor('Color','color',d.color);
      html += formSelect('Align','align',d.align,{left:'Left',center:'Center',right:'Right'});
      html += formNumber('Font Size','fontSize',d.fontSize,10,72);
      html += formText('Padding','padding',d.padding);
      break;
    case 'text':
      html += formTextarea('Content','text',d.text);
      html += formColor('Color','color',d.color);
      html += formSelect('Align','align',d.align,{left:'Left',center:'Center',right:'Right'});
      html += formNumber('Font Size','fontSize',d.fontSize,10,36);
      html += formNumber('Line Height','lineHeight',d.lineHeight,1,3,0.1);
      html += formText('Padding','padding',d.padding);
      break;
    case 'image':
      html += `<div class="form-group"><label>Image</label>
        <button class="btn btn-sm" style="width:100%;margin-bottom:8px;" onclick="promptImageUpload('${b.id}')">📁 Upload Image</button>
        <input type="text" placeholder="Or paste image URL..." value="${escAttr(d.src)}" onchange="updateProp('src',this.value)">
      </div>`;
      html += formText('Alt Text','alt',d.alt);
      html += formText('Max Width','width',d.width);
      html += formText('Link URL','linkUrl',d.linkUrl);
      html += formSelect('Align','align',d.align,{left:'Left',center:'Center',right:'Right'});
      html += formText('Padding','padding',d.padding);
      if (d.src) html += `<div style="margin-top:8px;"><img src="${escAttr(d.src)}" style="max-width:100%;border-radius:6px;border:1px solid var(--border);"></div>`;
      break;
    case 'button':
      html += formText('Text','text',d.text);
      html += formText('URL','url',d.url);
      html += formColor('Background','bgColor',d.bgColor);
      html += formColor('Text Color','textColor',d.textColor);
      html += formNumber('Border Radius','borderRadius',d.borderRadius,0,50);
      html += formNumber('Font Size','fontSize',d.fontSize,10,36);
      html += formSelect('Align','align',d.align,{left:'Left',center:'Center',right:'Right'});
      html += formText('Padding','padding',d.padding);
      break;
    case 'divider':
      html += formColor('Color','color',d.color);
      html += formNumber('Thickness','thickness',d.thickness,1,10);
      html += formSelect('Style','style',d.style,{solid:'Solid',dashed:'Dashed',dotted:'Dotted'});
      html += formText('Padding','padding',d.padding);
      break;
    case 'spacer':
      html += formNumber('Height (px)','height',d.height,5,200);
      break;
    case 'columns':
      html += formTextarea('Left Column','leftText',d.leftText);
      html += formTextarea('Right Column','rightText',d.rightText);
      html += formColor('Text Color','color',d.color);
      html += formNumber('Gap (px)','gap',d.gap,0,60);
      html += formText('Padding','padding',d.padding);
      break;
    case 'social':
      html += formText('Platforms (comma-sep)','platforms',d.platforms);
      html += `<div style="font-size:11px;color:var(--text-muted);margin-top:-8px;margin-bottom:12px;">Options: facebook, twitter, linkedin, instagram, youtube</div>`;
      html += formSelect('Align','align',d.align,{left:'Left',center:'Center',right:'Right'});
      html += formText('Padding','padding',d.padding);
      break;
    case 'html':
      html += formTextarea('HTML Code','code',d.code);
      html += formText('Padding','padding',d.padding);
      break;
  }
  contentEl.innerHTML = html;
}

function formText(label,prop,val) {
  return `<div class="form-group"><label>${label}</label><input type="text" value="${escAttr(val)}" onchange="updateProp('${prop}',this.value)"></div>`;
}
function formTextarea(label,prop,val) {
  return `<div class="form-group"><label>${label}</label><textarea onchange="updateProp('${prop}',this.value)">${escHtml(val)}</textarea></div>`;
}
function formNumber(label,prop,val,min,max,step) {
  return `<div class="form-group"><label>${label}</label><input type="number" value="${val}" min="${min}" max="${max}" step="${step||1}" onchange="updateProp('${prop}',parseFloat(this.value))"></div>`;
}
function formColor(label,prop,val) {
  return `<div class="form-group"><label>${label}</label><div class="color-row"><input type="color" value="${val}" onchange="updateProp('${prop}',this.value);this.nextElementSibling.value=this.value;"><input type="text" value="${val}" onchange="updateProp('${prop}',this.value);this.previousElementSibling.value=this.value;"></div></div>`;
}
function formSelect(label,prop,val,options) {
  const opts = Object.entries(options).map(([k,v])=>`<option value="${k}" ${k===String(val)?'selected':''}>${v}</option>`).join('');
  return `<div class="form-group"><label>${label}</label><select onchange="updateProp('${prop}',this.value)">${opts}</select></div>`;
}

function updateProp(prop, val) {
  const b = blocks.find(b => b.id === selectedBlockId);
  if (!b) return;
  saveUndo();
  b.data[prop] = val;
  renderCanvas();
  const el = document.querySelector(`.canvas-block[data-id="${selectedBlockId}"]`);
  if (el) el.classList.add('selected');
  triggerAutoSave();
}

// ═══════════════════════════════════════
//  IMAGE UPLOAD (server-side)
// ═══════════════════════════════════════
function promptImageUpload(blockId) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { if (inp.files[0]) uploadImageForBlock(blockId, inp.files[0]); };
  inp.click();
}

async function uploadImageForBlock(blockId, file) {
  const formData = new FormData();
  formData.append('image', file);
  try {
    const res = await fetch('/api/upload/image', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.success) {
      const b = blocks.find(b => b.id === blockId);
      if (b) {
        saveUndo();
        b.data.src = data.url;
        selectedBlockId = blockId;
        renderCanvas();
        renderProps();
        showToast('Image uploaded');
        triggerAutoSave();
      }
    }
  } catch (err) {
    showToast('Upload failed');
    console.error(err);
  }
}

// ═══════════════════════════════════════
//  ATTACHMENTS (server-side)
// ═══════════════════════════════════════
const attachZone = document.getElementById('attachZone');
attachZone.addEventListener('dragover', e => { e.preventDefault(); attachZone.classList.add('dragover'); });
attachZone.addEventListener('dragleave', () => attachZone.classList.remove('dragover'));
attachZone.addEventListener('drop', e => {
  e.preventDefault();
  attachZone.classList.remove('dragover');
  handleAttachmentUpload(e.dataTransfer.files);
});

async function handleAttachmentUpload(files) {
  const formData = new FormData();
  for (const f of files) formData.append('files', f);
  try {
    const res = await fetch('/api/upload/attachments', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.success) {
      attachments.push(...data.files);
      renderAttachments();
      showToast(`${data.files.length} file(s) uploaded`);
    }
  } catch (err) {
    showToast('Upload failed');
    console.error(err);
  }
}

async function removeAttachment(i) {
  const a = attachments[i];
  try { await fetch(`/api/upload/${a.filename}`, { method: 'DELETE' }); } catch {}
  attachments.splice(i, 1);
  renderAttachments();
}

function renderAttachments() {
  const list = document.getElementById('attachmentList');
  if (!attachments.length) { list.innerHTML = ''; return; }
  list.innerHTML = attachments.map((a, i) => {
    const icon = a.mimetype.startsWith('image') ? '🖼' : a.mimetype.includes('pdf') ? '📄' : '📎';
    const size = a.size < 1024 ? a.size + ' B' : a.size < 1048576 ? (a.size/1024).toFixed(1) + ' KB' : (a.size/1048576).toFixed(1) + ' MB';
    return `<div class="attachment-item">
      <div class="file-icon">${icon}</div>
      <div class="file-info"><div class="file-name">${escHtml(a.originalName)}</div><div class="file-size">${size}</div></div>
      <button class="remove-file" onclick="removeAttachment(${i})">✕</button>
    </div>`;
  }).join('');
}

// ═══════════════════════════════════════
//  EMAIL SETTINGS
// ═══════════════════════════════════════
function updateEmailSetting() {
  const canvas = document.getElementById('emailCanvas');
  canvas.style.width = document.getElementById('emailWidth').value + 'px';
  canvas.style.background = document.getElementById('emailBg').value || '#ffffff';
  canvas.style.fontFamily = document.getElementById('emailFont').value;
  triggerAutoSave();
}

function getSettings() {
  return {
    bgColor: document.getElementById('emailBg').value,
    width: parseInt(document.getElementById('emailWidth').value),
    fontFamily: document.getElementById('emailFont').value
  };
}

// ═══════════════════════════════════════
//  HTML GENERATION (client-side mirror)
// ═══════════════════════════════════════
function generateFullHTML() {
  const s = getSettings();
  const inner = blocks.map(b => blockToEmailHTML(b)).join('\n            ');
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
function switchTab(name, btn) {
  document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.panel-content').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('tab-' + name).classList.add('active');
  if (name === 'preview') refreshPreview();
  if (name === 'code') refreshCode();
}

function refreshPreview() {
  document.getElementById('previewFrame').srcdoc = generateFullHTML();
}

function refreshCode() {
  document.getElementById('codeOutput').textContent = generateFullHTML();
}

function setPreviewWidth(w, btn) {
  document.querySelectorAll('.preview-device').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('previewFrame').style.width = w + 'px';
}

function exportHTML() {
  navigator.clipboard.writeText(generateFullHTML()).then(() => showToast('HTML copied to clipboard!'));
}

function downloadHTML() {
  const blob = new Blob([generateFullHTML()], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'email.html';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Downloaded email.html');
}

// ═══════════════════════════════════════
//  AUTO-SAVE TO SERVER
// ═══════════════════════════════════════
function triggerAutoSave() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(saveToServer, 1500);
}

async function saveToServer() {
  try {
    await fetch(`/api/projects/${PROJECT_ID}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocks, settings: getSettings() })
    });
  } catch (err) {
    console.error('Auto-save failed:', err);
  }
}

// ─── INIT ───
renderCanvas();
