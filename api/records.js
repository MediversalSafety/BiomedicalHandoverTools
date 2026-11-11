import { put, list, get } from '@vercel/blob';
import { UNITS, requireAuth, streamToText, clip, validSignature } from './_lib.js';

// Storage layout in the private Blob store:
//   meta/<id>.json  small summary used for the records list
//   full/<id>.json  complete record including signature images
async function readJson(pathname) {
  const r = await get(pathname, { access: 'private', useCache: false });
  if (!r || !r.stream) return null;
  return JSON.parse(await streamToText(r.stream));
}

async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    out.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}

function makeId(unit) {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString(); // IST wall-clock
  const d = ist.slice(2, 10).replace(/-/g, '');
  const t = ist.slice(11, 19).replace(/:/g, '');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rnd = '';
  for (let i = 0; i < 4; i++) rnd += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${unit}-${d}-${t}-${rnd}`;
}

export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  try {
    if (req.method === 'GET') {
      const blobs = await listAll('meta/');
      const metas = await Promise.all(blobs.map((b) => readJson(b.pathname).catch(() => null)));
      const records = metas.filter(Boolean).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return res.status(200).json({ records });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const unit = String(body.unit || '');
      if (!UNITS[unit]) return res.status(400).json({ error: 'Please select a valid unit.' });

      const items = (Array.isArray(body.items) ? body.items : [])
        .slice(0, 60)
        .map((i) => ({
          name: clip(i?.name, 200),
          qty: clip(i?.qty, 10),
          serial: clip(i?.serial, 200),
          remarks: clip(i?.remarks, 300),
        }))
        .filter((i) => i.name);
      if (!items.length) return res.status(400).json({ error: 'Add at least one equipment / accessory item.' });

      const party = (p, withDept) => ({
        ...(withDept ? { department: clip(p?.department, 120) } : {}),
        name: clip(p?.name, 120),
        empId: clip(p?.empId, 40),
        date: /^\d{4}-\d{2}-\d{2}$/.test(p?.date || '') ? p.date : '',
        signature: validSignature(p?.signature),
      });
      const userDept = party(body.userDept, true);
      const bmeDept = party(body.bmeDept, false);
      if (!userDept.department || !userDept.name || !bmeDept.name)
        return res.status(400).json({ error: 'User department, and both names are required.' });
      if (!userDept.signature || !bmeDept.signature)
        return res.status(400).json({ error: 'Both signatures are required.' });

      const id = makeId(unit);
      const createdAt = new Date().toISOString();
      const record = {
        id,
        unit,
        unitName: UNITS[unit],
        createdAt,
        handoverDate: /^\d{4}-\d{2}-\d{2}$/.test(body.handoverDate || '') ? body.handoverDate : createdAt.slice(0, 10),
        items,
        remarks: clip(body.remarks, 1000),
        userDept,
        bmeDept,
      };
      const meta = {
        id,
        unit,
        unitName: record.unitName,
        createdAt,
        handoverDate: record.handoverDate,
        department: userDept.department,
        userName: userDept.name,
        userEmpId: userDept.empId,
        bmeName: bmeDept.name,
        bmeEmpId: bmeDept.empId,
        itemCount: items.length,
        totalQty: items.reduce((s, i) => s + (parseInt(i.qty, 10) || 0), 0),
        itemsSummary: items.map((i) => i.name).join(', ').slice(0, 300),
        serials: items.map((i) => i.serial).filter(Boolean).join(', ').slice(0, 300),
      };
      const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false };
      await put(`full/${id}.json`, JSON.stringify(record), opts);
      await put(`meta/${id}.json`, JSON.stringify(meta), opts);
      return res.status(201).json({ ok: true, id });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('records error', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
