const TOKEN = process.env.NOTION_TOKEN;
const DB_ID = process.env.NOTION_DATABASE_ID;
const NOTION_VER = '2022-06-28';

async function notionFetch(path, method = 'GET', body = null) {
  const r = await fetch('https://api.notion.com/v1' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      'Notion-Version': NOTION_VER,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || ('Notion error ' + r.status));
  return j;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!TOKEN || !DB_ID) return res.status(500).json({ ok: false, error: 'Missing NOTION env vars' });

  try {
    if (req.method === 'GET') {
      const q = await notionFetch('/databases/' + DB_ID + '/query', 'POST', { page_size: 50 });
      const rows = (q.results || []).map((row) => {
        const flat = { id: row.id };
        for (const [k, v] of Object.entries(row.properties || {})) {
          if (v.type === 'title') flat[k] = (v.title || []).map((t) => t.plain_text || '').join('');
          else if (v.type === 'rich_text') flat[k] = (v.rich_text || []).map((t) => t.plain_text || '').join('');
          else if (v.type === 'number') flat[k] = v.number;
          else if (v.type === 'checkbox') flat[k] = v.checkbox;
          else if (v.type === 'select') flat[k] = v.select ? v.select.name : '';
          else if (v.type === 'url') flat[k] = v.url || '';
          else if (v.type === 'date') flat[k] = v.date ? v.date.start : '';
        }
        return flat;
      });
      return res.status(200).json({ ok: true, rows, count: rows.length });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const db = await notionFetch('/databases/' + DB_ID, 'GET');
      const schema = db.properties || {};
      const input = body.row || body;
      const properties = {};
      for (const [propName, propDef] of Object.entries(schema)) {
        const matchKey = Object.keys(input).find((k) => k.toLowerCase() === propName.toLowerCase());
        if (!matchKey) continue;
        const val = input[matchKey];
        if (val === undefined || val === null) continue;
        if (propDef.type === 'title') properties[propName] = { title: [{ type: 'text', text: { content: String(val).slice(0, 1900) } }] };
        else if (propDef.type === 'rich_text') properties[propName] = { rich_text: [{ type: 'text', text: { content: String(val).slice(0, 1900) } }] };
        else if (propDef.type === 'number' && !Number.isNaN(Number(val))) properties[propName] = { number: Number(val) };
        else if (propDef.type === 'checkbox') properties[propName] = { checkbox: Boolean(val) };
        else if (propDef.type === 'select') properties[propName] = { select: { name: String(val).slice(0, 100) } };
        else if (propDef.type === 'url') properties[propName] = { url: String(val) };
        else if (propDef.type === 'date') properties[propName] = { date: { start: String(val) } };
      }
      const created = await notionFetch('/pages', 'POST', { parent: { database_id: DB_ID }, properties });
      return res.status(200).json({ ok: true, id: created.id });
    }
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
