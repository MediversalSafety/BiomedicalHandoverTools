import { UNITS, requireAuth, db, clip, validSignature } from './_lib.js';

// Records are rows in handover_records (Neon Postgres): meta = summary for the Previous Records list,
// record = the full form including signature images.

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
      const sql = await db();
      const rows = await sql.query('SELECT meta FROM handover_records ORDER BY created_at DESC');
      return res.status(200).json({ records: rows.map((r) => r.meta) });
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
      const sql = await db();
      await sql.query(
        'INSERT INTO handover_records (id, unit, created_at, handover_date, meta, record) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)',
        [id, unit, createdAt, record.handoverDate, JSON.stringify(meta), JSON.stringify(record)]
      );
      return res.status(201).json({ ok: true, id });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('records error', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
