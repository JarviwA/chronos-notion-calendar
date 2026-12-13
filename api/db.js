const TOKEN = process.env.GH_DB_TOKEN;
const OWNER = process.env.GH_DB_OWNER;
const REPO = process.env.GH_DB_REPO;
const FILE_PATH = process.env.GH_DB_PATH || 'data/db.csv';

function parseCsv(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim().length > 0);
  if (!lines.length) return { headers: [], rows: [] };
  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { out.push(cur); cur = ''; }
        else cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = vals[idx] !== undefined ? vals[idx] : ''; });
    return obj;
  });
  return { headers, rows };
}

function toCsv(headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = headers.map(esc).join(',');
  const body = rows.map((r) => headers.map((h) => esc(r?.[h] ?? '')).join(','));
  return [head, ...body].join('\n') + '\n';
}

async function ghGetFile() {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE_PATH}`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'Vercel-GitHub-Sheet-DB' },
    cache: 'no-store',
  });
  if (r.status === 404) return { sha: null, text: '' };
  const j = await r.json();
  if (!r.ok) throw new Error(j.message || 'GitHub read failed');
  const text = Buffer.from(j.content || '', 'base64').toString('utf8');
  return { sha: j.sha, text };
}

async function ghPutFile(text, sha, message) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE_PATH}`;
  const body = { message, content: Buffer.from(text, 'utf8').toString('base64') };
  if (sha) body.sha = sha;
  const r = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Vercel-GitHub-Sheet-DB',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return r;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!TOKEN || !OWNER || !REPO) return res.status(500).json({ ok: false, error: 'Missing GH_DB env vars' });

  try {
    if (req.method === 'GET') {
      const { text } = await ghGetFile();
      const { headers, rows } = parseCsv(text);
      return res.status(200).json({ ok: true, headers, rows, count: rows.length });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const action = String(body.action || 'append').toLowerCase();
      for (let attempt = 0; attempt < 2; attempt++) {
        const { sha, text } = await ghGetFile();
        let { headers, rows } = parseCsv(text);
        if (action === 'replace' && Array.isArray(body.rows)) {
          if (Array.isArray(body.headers) && body.headers.length) headers = body.headers.map(String);
          else if (!headers.length && body.rows[0]) headers = Object.keys(body.rows[0]);
          rows = body.rows;
        } else if (action === 'delete') {
          const targetId = String(body.id ?? '');
          rows = rows.filter((r) => String(r.id ?? '') !== targetId);
        } else {
          const newRows = Array.isArray(body.rows) ? body.rows : (body.row ? [body.row] : [body]);
          for (const item of newRows) {
            if (!item || typeof item !== 'object') continue;
            if (!headers.length) headers = Object.keys(item);
            for (const k of Object.keys(item)) {
              if (!headers.includes(k)) headers.push(k);
            }
            const entry = { ...item };
            if (headers.includes('id') && !entry.id) entry.id = String(Date.now());
            if (headers.includes('created_at') && !entry.created_at) entry.created_at = new Date().toISOString();
            rows.push(entry);
          }
        }
        const nextCsv = toCsv(headers, rows);
        const putRes = await ghPutFile(nextCsv, sha, `Update ${FILE_PATH} via /api/db`);
        if (putRes.ok) return res.status(200).json({ ok: true, headers, rows, count: rows.length });
        if (putRes.status !== 409) {
          const errJson = await putRes.json().catch(() => ({}));
          throw new Error(errJson.message || `GitHub write failed (${putRes.status})`);
        }
      }
      return res.status(409).json({ ok: false, error: 'Conflict updating sheet, please retry' });
    }
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
