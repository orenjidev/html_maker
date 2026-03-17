function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function blockToHTML(b) {
  const d = b.data||{};
  switch(b.type) {
    case 'heading': return `<${d.tag||'h1'} style="margin:0;padding:${d.padding||'20px 30px'};color:${d.color||'#1a1a2e'};text-align:${d.align||'center'};font-size:${d.fontSize||28}px;font-family:inherit;">${esc(d.text||'Heading')}</${d.tag||'h1'}>`;
    case 'text': return `<div style="padding:${d.padding||'10px 30px'};color:${d.color||'#444'};text-align:${d.align||'left'};font-size:${d.fontSize||15}px;line-height:${d.lineHeight||1.6};font-family:inherit;">${(d.text||'').replace(/\n/g,'<br>')}</div>`;
    case 'image': { const img=d.src?`<img src="${d.src}" alt="${esc(d.alt||'')}" style="max-width:${d.width||'100%'};height:auto;display:block;margin:0 auto;border:0;">`:''; const w=d.linkUrl?`<a href="${esc(d.linkUrl)}" target="_blank">${img}</a>`:img; return `<div style="padding:${d.padding||'10px 30px'};text-align:${d.align||'center'};">${w}</div>`; }
    case 'button': return `<div style="padding:${d.padding||'10px 30px'};text-align:${d.align||'center'};"><a href="${esc(d.url||'#')}" target="_blank" style="display:inline-block;padding:12px 32px;background:${d.bgColor||'#6c7bf7'};color:${d.textColor||'#fff'};text-decoration:none;border-radius:${d.borderRadius||6}px;font-size:${d.fontSize||16}px;font-weight:600;font-family:inherit;">${esc(d.text||'Button')}</a></div>`;
    case 'divider': return `<div style="padding:${d.padding||'10px 30px'};"><hr style="border:none;border-top:${d.thickness||1}px ${d.style||'solid'} ${d.color||'#e0e0e0'};margin:0;"></div>`;
    case 'spacer': return `<div style="height:${d.height||30}px;"></div>`;
    case 'columns': return `<div style="padding:${d.padding||'10px 30px'};"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="width:50%;vertical-align:top;padding-right:${(d.gap||20)/2}px;color:${d.color||'#444'};font-size:14px;font-family:inherit;">${(d.leftText||'').replace(/\n/g,'<br>')}</td><td style="width:50%;vertical-align:top;padding-left:${(d.gap||20)/2}px;color:${d.color||'#444'};font-size:14px;font-family:inherit;">${(d.rightText||'').replace(/\n/g,'<br>')}</td></tr></table></div>`;
    case 'social': { const p=(d.platforms||'').split(',').map(s=>s.trim()).filter(Boolean); const ic={facebook:'🔵 Facebook',twitter:'🐦 Twitter',linkedin:'🔗 LinkedIn',instagram:'📷 Instagram',youtube:'▶ YouTube'}; return `<div style="padding:${d.padding||'20px 30px'};text-align:${d.align||'center'};">${p.map(x=>`<a href="#" style="display:inline-block;margin:0 8px;color:#6c7bf7;text-decoration:none;font-size:13px;">${ic[x]||x}</a>`).join('')}</div>`; }
    case 'html': return `<div style="padding:${d.padding||'10px 30px'};">${d.code||''}</div>`;
    default: return '';
  }
}

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if (req.method==='OPTIONS') return res.status(200).end();
  if (req.method!=='POST') return res.status(405).json({error:'POST only'});
  const {blocks,settings} = req.body||{};
  const bg=(settings&&settings.bgColor)||'#f4f4f7';
  const w=(settings&&settings.width)||600;
  const f=(settings&&settings.fontFamily)||'Arial, Helvetica, sans-serif';
  const inner = (blocks||[]).map(b=>blockToHTML(b)).join('\n');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Email</title></head><body style="margin:0;padding:0;background:${bg};font-family:${f};"><center><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${bg};"><tr><td align="center" style="padding:20px 10px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${w}" style="max-width:${w}px;background:#ffffff;border-radius:8px;overflow:hidden;"><tr><td>${inner}</td></tr></table></td></tr></table></center></body></html>`;
  res.status(200).json({success:true,html});
};
