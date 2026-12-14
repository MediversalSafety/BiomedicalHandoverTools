import { ID_RE, requireAuth, db } from './_lib.js';

// GET /api/record?id=...    -> full record (with signatures)
// DELETE /api/record?id=... -> remove a record
export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  const id = String(req.query?.id || '');
  if (!ID_RE.test(id)) return res.status(400).json({ error: 'Invalid record id.' });
  try {
    if (req.method === 'GET') {
      const rows = await (await db()).query('SELECT record FROM handover_records WHERE id = $1', [id]);
      if (!rows.length) return res.status(404).json({ error: 'Record not found.' });
      return res.status(200).json(rows[0].record);
    }
    if (req.method === 'DELETE') {
      await (await db()).query('DELETE FROM handover_records WHERE id = $1', [id]);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('record error', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
