function escH(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function escA(s) {
  return String(s || '').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function parsePad(p) {
  const parts = String(p || '').trim().split(/\s+/).filter(Boolean);
  const toNum = v => {
    const m = String(v).match(/^(-?\d+(\.\d+)?)px$/i);
    return m ? parseFloat(m[1]) : 0;
  };
  if (!parts.length) return { t: 0, r: 0, b: 0, l: 0, raw: '0' };
  const a = parts.map(toNum);
  const t = a[0] ?? 0;
  const r = a[1] ?? a[0] ?? 0;
  const b = a[2] ?? a[0] ?? 0;
  const l = a[3] ?? a[1] ?? a[0] ?? 0;
  return { t, r, b, l, raw: String(p) };
}

function outlookBlockHTML(b, s) {
  const d = b.data || {};
  const ffv = d.fontFamily ? d.fontFamily : s.fontFamily;
  const tdPad = d.padding ? `padding:${escA(d.padding)};` : '';

  const wrap = (inner, tdExtra) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;">
      <tr>
        <td style="${tdPad}font-family:${escA(ffv)};mso-line-height-rule:exactly;${tdExtra || ''}">
          ${inner}
        </td>
      </tr>
    </table>`;

  switch (b.type) {
    case 'heading': {
      const tag = d.tag || 'h1';
      const fs = d.fontSize || 28;
      const align = d.align || 'center';
      const color = d.color || '#1a1a2e';
      const h = `<${tag} style="margin:0;${tdPad}color:${escA(color)};text-align:${escA(align)};font-size:${fs}px;line-height:${Math.round(fs * 1.2)}px;font-weight:700;font-family:${escA(ffv)};">${escH(d.text || '')}</${tag}>`;
      return wrap(h, '');
    }
    case 'text': {
      const fs = d.fontSize || 15;
      const lh = d.lineHeight || 1.6;
      const align = d.align || 'left';
      const color = d.color || '#444444';
      const html = String(d.text || '').replace(/\n/g, '<br>');
      const inner = `<div style="color:${escA(color)};text-align:${escA(align)};font-size:${fs}px;line-height:${Math.round(fs * lh)}px;font-family:${escA(ffv)};">${html}</div>`;
      return wrap(inner, '');
    }
    case 'image': {
      const align = d.align || 'center';
      const alt = escA(d.alt || '');
      const src = d.src ? escA(d.src) : '';
      if (!src) return wrap(`<div style="color:#888888;font-size:12px;">(Image placeholder)</div>`, `text-align:${escA(align)};`);
      const widthStr = String(d.width || '').trim();
      const widthPx = widthStr.endsWith('px') ? parseInt(widthStr, 10) : null;
      const imgAttrs = widthPx ? ` width="${widthPx}"` : '';
      const imgStyle = `display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;${widthPx ? `width:${widthPx}px;max-width:100%;height:auto;` : 'max-width:100%;height:auto;'}margin:0 auto;`;
      const img = `<img src="${src}" alt="${alt}"${imgAttrs} style="${imgStyle}">`;
      const wrapped = d.linkUrl ? `<a href="${escA(d.linkUrl)}" target="_blank" style="text-decoration:none;">${img}</a>` : img;
      return wrap(wrapped, `text-align:${escA(align)};`);
    }
    case 'button': {
      const align = d.align || 'center';
      const url = escA(d.url || '#');
      const text = escH(d.text || 'Button');
      const bg = escA(d.bgColor || '#6e7eff');
      const tc = escA(d.textColor || '#ffffff');
      const fs = d.fontSize || 16;
      const br = Math.max(0, Math.min(50, Number(d.borderRadius ?? 6)));
      const padX = 32;
      const padY = 12;
      const approxW = Math.min(Math.max(120, Math.round((String(d.text || '').length * fs * 0.58) + padX * 2)), Math.max(120, s.width - 60));
      const h = Math.max(36, fs + padY * 2);
      const arc = Math.max(0, Math.min(50, Math.round((br / h) * 100)));

      const vml = `<!--[if mso]>
        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:${h}px;v-text-anchor:middle;width:${approxW}px;" arcsize="${arc}%" stroke="f" fillcolor="${bg}">
          <w:anchorlock/>
          <center style="color:${tc};font-family:${escA(ffv)};font-size:${fs}px;font-weight:700;">
            ${text}
          </center>
        </v:roundrect>
      <![endif]-->`;

      const fallback = `<!--[if !mso]><!-- -->
        <a href="${url}" target="_blank" style="display:inline-block;background:${bg};color:${tc};text-decoration:none;border-radius:${br}px;font-size:${fs}px;line-height:${h}px;font-weight:700;font-family:${escA(ffv)};padding:0 ${padX}px;mso-padding-alt:0;">
          ${text}
        </a>
      <!--<![endif]-->`;

      return wrap(`${vml}${fallback}`, `text-align:${escA(align)};`);
    }
    case 'divider': {
      const color = escA(d.color || '#e0e0e0');
      const thickness = Math.max(1, Math.round(Number(d.thickness ?? 1)));
      const style = escA(d.style || 'solid');
      const line = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;"><tr><td style="border-top:${thickness}px ${style} ${color};font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
      return wrap(line, '');
    }
    case 'spacer': {
      const h = Math.max(0, Math.round(Number(d.height ?? 30)));
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;"><tr><td height="${h}" style="height:${h}px;line-height:${h}px;font-size:0;">&nbsp;</td></tr></table>`;
    }
    case 'columns': {
      const color = escA(d.color || '#444444');
      const gap = Math.max(0, Math.round(Number(d.gap ?? 20)));
      const left = String(d.leftText || '').replace(/\n/g, '<br>');
      const right = String(d.rightText || '').replace(/\n/g, '<br>');
      const leftPad = Math.floor(gap / 2);
      const rightPad = Math.ceil(gap / 2);
      const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;">
        <tr>
          <td width="50%" valign="top" style="padding-right:${leftPad}px;color:${color};font-size:14px;line-height:20px;font-family:${escA(ffv)};mso-line-height-rule:exactly;">
            ${left}
          </td>
          <td width="50%" valign="top" style="padding-left:${rightPad}px;color:${color};font-size:14px;line-height:20px;font-family:${escA(ffv)};mso-line-height-rule:exactly;">
            ${right}
          </td>
        </tr>
      </table>`;
      return wrap(table, '');
    }
    case 'social': {
      const align = d.align || 'center';
      const ps = String(d.platforms || '').split(',').map(p => p.trim()).filter(Boolean);
      const ic = { facebook: 'Facebook', twitter: 'Twitter', linkedin: 'LinkedIn', instagram: 'Instagram', youtube: 'YouTube' };
      const links = ps.map(p => `<a href="#" style="display:inline-block;margin:0 8px;color:#6e7eff;text-decoration:underline;font-size:13px;font-family:${escA(ffv)};">${escH(ic[p] || p)}</a>`).join('');
      return wrap(links || '', `text-align:${escA(align)};`);
    }
    case 'html': {
      return wrap(d.code || '', '');
    }
    default:
      return '';
  }
}

function webBlockHTML(b) {
  const d = b.data || {};
  const ff = d.fontFamily || 'inherit';
  switch (b.type) {
    case 'heading':
      return `<${d.tag||'h1'} style="margin:0;padding:${d.padding||'20px 30px'};color:${d.color||'#1a1a2e'};text-align:${d.align||'center'};font-size:${d.fontSize||28}px;font-family:${escA(ff)};">${escH(d.text||'Heading')}</${d.tag||'h1'}>`;
    case 'text':
      return `<div style="padding:${d.padding||'10px 30px'};color:${d.color||'#444'};text-align:${d.align||'left'};font-size:${d.fontSize||15}px;line-height:${d.lineHeight||1.6};font-family:${escA(ff)};">${String(d.text||'').replace(/\n/g,'<br>')}</div>`;
    case 'image': {
      const img=d.src?`<img src="${escA(d.src)}" alt="${escA(d.alt||'')}" style="max-width:${escA(d.width||'100%')};height:auto;display:block;margin:0 auto;border:0;">`:'';
      const w=d.linkUrl?`<a href="${escA(d.linkUrl)}" target="_blank">${img}</a>`:img;
      return `<div style="padding:${d.padding||'10px 30px'};text-align:${d.align||'center'};">${w}</div>`;
    }
    case 'button':
      return `<div style="padding:${d.padding||'10px 30px'};text-align:${d.align||'center'};"><a href="${escA(d.url||'#')}" target="_blank" style="display:inline-block;padding:12px 32px;background:${escA(d.bgColor||'#6c7bf7')};color:${escA(d.textColor||'#fff')};text-decoration:none;border-radius:${d.borderRadius||6}px;font-size:${d.fontSize||16}px;font-weight:600;font-family:${escA(ff)};">${escH(d.text||'Button')}</a></div>`;
    case 'divider':
      return `<div style="padding:${d.padding||'10px 30px'};"><hr style="border:none;border-top:${d.thickness||1}px ${d.style||'solid'} ${d.color||'#e0e0e0'};margin:0;"></div>`;
    case 'spacer':
      return `<div style="height:${d.height||30}px;"></div>`;
    case 'columns':
      return `<div style="padding:${d.padding||'10px 30px'};"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:50%;vertical-align:top;padding-right:${(d.gap||20)/2}px;color:${d.color||'#444'};font-size:14px;font-family:${escA(ff)};">${String(d.leftText||'').replace(/\n/g,'<br>')}</td><td style="width:50%;vertical-align:top;padding-left:${(d.gap||20)/2}px;color:${d.color||'#444'};font-size:14px;font-family:${escA(ff)};">${String(d.rightText||'').replace(/\n/g,'<br>')}</td></tr></table></div>`;
    case 'social': {
      const p=(d.platforms||'').split(',').map(s=>s.trim()).filter(Boolean);
      const ic={facebook:'🔵 Facebook',twitter:'🐦 Twitter',linkedin:'🔗 LinkedIn',instagram:'📷 Instagram',youtube:'▶ YouTube'};
      return `<div style="padding:${d.padding||'20px 30px'};text-align:${d.align||'center'};">${p.map(x=>`<a href="#" style="display:inline-block;margin:0 8px;color:#6c7bf7;text-decoration:none;font-size:13px;">${ic[x]||x}</a>`).join('')}</div>`;
    }
    case 'html':
      return `<div style="padding:${d.padding||'10px 30px'};">${d.code||''}</div>`;
    default:
      return '';
  }
}

function generateFullHTML({ blocks = [], settings = {}, mode = 'outlook' } = {}) {
  const bg = settings.bgColor || '#f4f4f7';
  const w = settings.width || 600;
  const f = settings.fontFamily || 'Arial, Helvetica, sans-serif';
  const s = { bgColor: bg, width: w, fontFamily: f };

  const blockFn = mode === 'web'
    ? (b) => webBlockHTML(b)
    : (b) => outlookBlockHTML(b, s);

  const inner = blocks.map(b => blockFn(b)).join('\n');

  const headOutlook = mode === 'outlook'
    ? `
  <!--[if mso]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:AllowPNG/>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <style>
    table { border-collapse: collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
    td { mso-line-height-rule: exactly; }
  </style>`
    : '';

  const contentTableStyle = mode === 'outlook'
    ? `background:#ffffff;`
    : `max-width:${w}px;background:#ffffff;border-radius:8px;overflow:hidden;`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email</title>${headOutlook}
</head>
<body style="margin:0;padding:0;background:${bg};font-family:${f};">
  <center>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${bg};mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;">
      <tr>
        <td align="center" style="padding:20px 10px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${w}" style="width:${w}px;${contentTableStyle}mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;">
            <tr>
              <td style="font-family:${f};">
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

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if (req.method==='OPTIONS') return res.status(200).end();
  if (req.method!=='POST') return res.status(405).json({error:'POST only'});
  const { blocks, settings, mode } = req.body || {};
  const html = generateFullHTML({ blocks: blocks || [], settings: settings || {}, mode: mode || 'outlook' });
  res.status(200).json({success:true,html});
};
