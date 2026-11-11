import { requireAuth } from './_lib.js';

// Lets the login screen verify the access code.
export default async function handler(req, res) {
  if (!(await requireAuth(req, res))) return;
  res.status(200).json({ ok: true });
}
