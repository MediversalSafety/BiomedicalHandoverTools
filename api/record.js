import { get, del } from '@vercel/blob';
import { ID_RE, requireAuth, streamToText } from './_lib.js';

// GET /api/record?id=...    -> full record (with signatures)
// DELETE /api/record?id=... -> remove a record
export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  const id = String(req.query?.id || '');
  if (!ID_RE.test(id)) return res.status(400).json({ error: 'Invalid record id.' });
  try {
    if (req.method === 'GET') {
      const r = await get(`full/${id}.json`, { access: 'private', useCache: false });
      if (!r || !r.stream) return res.status(404).json({ error: 'Record not found.' });
      return res.status(200).json(JSON.parse(await streamToText(r.stream)));
    }
    if (req.method === 'DELETE') {
      await del([`meta/${id}.json`, `full/${id}.json`]);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('record error', e);
    return res.status(500).json({ error: 'Storage error. Please try again.' });
  }
}
