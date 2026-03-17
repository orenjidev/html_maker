const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Ensure directories exist ───
const uploadsDir = path.join(__dirname, 'uploads');
const exportsDir = path.join(__dirname, 'exports');
[uploadsDir, exportsDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ─── Middleware ───
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));

// ─── Multer config for image & attachment uploads ───
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB per file
  fileFilter: (req, file, cb) => cb(null, true) // allow all types
});

// ─── In-memory project store (per session — swap for DB in production) ───
const projects = {};

function getOrCreateProject(id) {
  if (!projects[id]) {
    projects[id] = {
      id,
      blocks: [],
      settings: {
        bgColor: '#f4f4f7',
        width: 600,
        fontFamily: 'Arial, Helvetica, sans-serif'
      },
      attachments: [],
      createdAt: new Date()
    };
  }
  return projects[id];
}

// ═══════════════════════════════════════
//  ROUTES
// ═══════════════════════════════════════

// ─── Main page ───
app.get('/', (req, res) => {
  const projectId = uuidv4();
  res.redirect(`/editor/${projectId}`);
});

app.get('/editor/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  res.render('editor', { project });
});

// ─── API: Save project state ───
app.post('/api/projects/:id/save', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  const { blocks, settings } = req.body;
  if (blocks) project.blocks = blocks;
  if (settings) project.settings = { ...project.settings, ...settings };
  res.json({ success: true, project });
});

// ─── API: Load project state ───
app.get('/api/projects/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  res.json({ success: true, project });
});

// ─── API: Upload image ───
app.post('/api/upload/image', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `/uploads/${req.file.filename}`;
  res.json({ success: true, url, filename: req.file.filename });
});

// ─── API: Upload attachments ───
app.post('/api/upload/attachments', upload.array('files', 20), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files uploaded' });
  }
  const files = req.files.map(f => ({
    id: uuidv4(),
    originalName: f.originalname,
    filename: f.filename,
    size: f.size,
    mimetype: f.mimetype,
    url: `/uploads/${f.filename}`
  }));
  res.json({ success: true, files });
});

// ─── API: Delete attachment ───
app.delete('/api/upload/:filename', (req, res) => {
  const filepath = path.join(uploadsDir, req.params.filename);
  if (fs.existsSync(filepath)) {
    fs.unlinkSync(filepath);
  }
  res.json({ success: true });
});

// ─── API: Generate HTML ───
app.post('/api/generate-html', (req, res) => {
  const { blocks, settings } = req.body;
  const html = generateEmailHTML(blocks, settings);
  res.json({ success: true, html });
});

// ─── API: Download HTML file ───
app.post('/api/download-html', (req, res) => {
  const { blocks, settings } = req.body;
  const html = generateEmailHTML(blocks, settings);
  res.setHeader('Content-Type', 'text/html');
  res.setHeader('Content-Disposition', 'attachment; filename="email.html"');
  res.send(html);
});

// ─── API: Send test email (placeholder) ───
app.post('/api/send-test', (req, res) => {
  // In production, integrate with nodemailer / SendGrid / etc.
  res.json({
    success: false,
    message: 'Configure SMTP settings in .env to enable sending. See README.md for details.'
  });
});

// ═══════════════════════════════════════
//  HTML GENERATION ENGINE
// ═══════════════════════════════════════
function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function blockToHTML(b, baseUrl) {
  const d = b.data || {};
  const base = baseUrl || '';

  switch (b.type) {
    case 'heading':
      return `<${d.tag || 'h1'} style="margin:0;padding:${d.padding || '20px 30px'};color:${d.color || '#1a1a2e'};text-align:${d.align || 'center'};font-size:${d.fontSize || 28}px;font-family:inherit;">${esc(d.text || 'Heading')}</${d.tag || 'h1'}>`;

    case 'text':
      return `<div style="padding:${d.padding || '10px 30px'};color:${d.color || '#444'};text-align:${d.align || 'left'};font-size:${d.fontSize || 15}px;line-height:${d.lineHeight || 1.6};font-family:inherit;">${(d.text || '').replace(/\n/g, '<br>')}</div>`;

    case 'image': {
      let src = d.src || '';
      if (src && !src.startsWith('http') && !src.startsWith('data:')) {
        src = base + src;
      }
      const img = src
        ? `<img src="${src}" alt="${esc(d.alt || '')}" style="max-width:${d.width || '100%'};height:auto;display:block;margin:0 auto;border:0;">`
        : `<div style="padding:30px;border:2px dashed #ccc;text-align:center;color:#999;">No image set</div>`;
      const wrapped = d.linkUrl ? `<a href="${esc(d.linkUrl)}" target="_blank">${img}</a>` : img;
      return `<div style="padding:${d.padding || '10px 30px'};text-align:${d.align || 'center'};">${wrapped}</div>`;
    }

    case 'button':
      return `<div style="padding:${d.padding || '10px 30px'};text-align:${d.align || 'center'};">
        <a href="${esc(d.url || '#')}" target="_blank" style="display:inline-block;padding:12px 32px;background:${d.bgColor || '#6c7bf7'};color:${d.textColor || '#fff'};text-decoration:none;border-radius:${d.borderRadius || 6}px;font-size:${d.fontSize || 16}px;font-weight:600;font-family:inherit;">${esc(d.text || 'Button')}</a>
      </div>`;

    case 'divider':
      return `<div style="padding:${d.padding || '10px 30px'};"><hr style="border:none;border-top:${d.thickness || 1}px ${d.style || 'solid'} ${d.color || '#e0e0e0'};margin:0;"></div>`;

    case 'spacer':
      return `<div style="height:${d.height || 30}px;"></div>`;

    case 'columns':
      return `<div style="padding:${d.padding || '10px 30px'};">
        <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="width:50%;vertical-align:top;padding-right:${(d.gap||20)/2}px;color:${d.color||'#444'};font-size:14px;font-family:inherit;">${(d.leftText||'').replace(/\n/g,'<br>')}</td>
          <td style="width:50%;vertical-align:top;padding-left:${(d.gap||20)/2}px;color:${d.color||'#444'};font-size:14px;font-family:inherit;">${(d.rightText||'').replace(/\n/g,'<br>')}</td>
        </tr></table>
      </div>`;

    case 'social': {
      const plats = (d.platforms || 'facebook,twitter,linkedin').split(',').map(p => p.trim()).filter(Boolean);
      const icons = { facebook:'🔵 Facebook', twitter:'🐦 Twitter', linkedin:'🔗 LinkedIn', instagram:'📷 Instagram', youtube:'▶ YouTube' };
      const links = plats.map(p => `<a href="#" style="display:inline-block;margin:0 8px;color:#6c7bf7;text-decoration:none;font-size:13px;">${icons[p]||p}</a>`).join('');
      return `<div style="padding:${d.padding||'20px 30px'};text-align:${d.align||'center'};">${links}</div>`;
    }

    case 'html':
      return `<div style="padding:${d.padding || '10px 30px'};">${d.code || ''}</div>`;

    default:
      return '';
  }
}

function generateEmailHTML(blocks, settings) {
  const bg = (settings && settings.bgColor) || '#f4f4f7';
  const width = (settings && settings.width) || 600;
  const font = (settings && settings.fontFamily) || 'Arial, Helvetica, sans-serif';

  const inner = (blocks || []).map(b => blockToHTML(b)).join('\n            ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email</title>
</head>
<body style="margin:0;padding:0;background:${bg};font-family:${font};">
  <center>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${bg};">
      <tr>
        <td align="center" style="padding:20px 10px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${width}" style="max-width:${width}px;background:#ffffff;border-radius:8px;overflow:hidden;">
            <tr>
              <td>
            ${inner}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`;
}

// ═══════════════════════════════════════
//  START
// ═══════════════════════════════════════
app.listen(PORT, () => {
  console.log(`\n  ✉  MailForge is running at http://localhost:${PORT}\n`);
});
