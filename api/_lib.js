import { timingSafeEqual } from 'node:crypto';

export const UNITS = {
  MMH: 'Mediversal Maatri Hospital',
  MH: 'Mediversal Multi Super Specialty Hospital',
  MSH: 'Mediversal Simran Hospital',
};

export const ID_RE = /^(MMH|MH|MSH)-\d{6}-\d{6}-[A-Z0-9]{4}$/;

/** Checks the shared access code (ACCESS_CODE env var). Sends 401/500 and returns false on failure. */
export async function requireAuth(req, res) {
  const expected = process.env.ACCESS_CODE || '';
  if (!expected) {
    res.status(500).json({ error: 'Server is not configured (ACCESS_CODE missing).' });
    return false;
  }
  const given = String(req.headers['x-access-code'] || '').trim();
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  const ok = a.length === b.length && timingSafeEqual(a, b);
  if (!ok) {
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    res.status(401).json({ error: 'Invalid access code.' });
    return false;
  }
  return true;
}

export async function streamToText(stream) {
  return await new Response(stream).text();
}

export function clip(v, max) {
  return String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

export function validSignature(s) {
  if (s === '' || s == null) return '';
  if (typeof s !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > 400_000) return null;
  return s;
}
