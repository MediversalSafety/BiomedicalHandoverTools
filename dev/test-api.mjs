// API tests against the real handlers and a real database.
// Run against a throwaway Neon branch that has the handover_records table (see api/_lib.js):
//   TEST_DATABASE_URL=postgresql://... node dev/test-api.mjs
// Each run cleans up the records it creates.
if (!process.env.TEST_DATABASE_URL) { console.error('Set TEST_DATABASE_URL to a throwaway Neon branch.'); process.exit(2); }
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ACCESS_CODE = 'TESTCODE';

const auth = (await import('../api/auth.js')).default;
const records = (await import('../api/records.js')).default;
const record = (await import('../api/record.js')).default;
const { ID_RE } = await import('../api/_lib.js');

// minimal stand-in for Vercel's Node request/response helpers
async function call(handler, { method = 'GET', code = 'TESTCODE', query = {}, body } = {}) {
  const req = { method, headers: code ? { 'x-access-code': code } : {}, query, body };
  let status = 200, json;
  const res = { status(n) { status = n; return res; }, json(o) { json = o; return res; }, setHeader() {} };
  await handler(req, res);
  return { status, json };
}

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const sig = 'data:image/png;base64,iVBORw0KGgo=';
const good = {
  unit: 'MSH', handoverDate: '2026-12-14', remarks: 'test',
  items: [{ name: 'Infusion pump', qty: '2', serial: 'SN-1, SN-2', remarks: 'new' }, { name: '' }],
  userDept: { department: 'ICU', name: 'Receiver', empId: 'E1', date: '2026-12-14', signature: sig },
  bmeDept: { name: 'BME person', empId: 'B1', date: '2026-12-14', signature: sig },
};

ok((await call(auth, { code: '' })).status === 401, 'no code is refused');
ok((await call(auth, { code: 'WRONG' })).status === 401, 'wrong code is refused');
ok((await call(auth)).status === 200, 'right code is accepted');
ok((await call(records, { code: 'WRONG' })).status === 401, 'records need the code');

ok((await call(records, { method: 'POST', body: { ...good, unit: 'XX' } })).status === 400, 'bad unit refused');
ok((await call(records, { method: 'POST', body: { ...good, items: [{ name: '' }] } })).status === 400, 'no items refused');
ok((await call(records, { method: 'POST', body: { ...good, bmeDept: { ...good.bmeDept, signature: '' } } })).status === 400, 'missing signature refused');
ok((await call(records, { method: 'POST', body: { ...good, userDept: { ...good.userDept, signature: 'javascript:x' } } })).status === 400, 'non-PNG signature refused');

const made = await call(records, { method: 'POST', body: good });
ok(made.status === 201 && ID_RE.test(made.json.id) && made.json.id.startsWith('MSH-'), 'valid record saved with an MSH id');
const id = made.json.id;
const made2 = await call(records, { method: 'POST', body: { ...good, unit: 'MMH' } });
ok(made2.status === 201, 'second record saved');

const list = await call(records);
const mine = list.json.records.filter((r) => [id, made2.json.id].includes(r.id));
ok(list.status === 200 && mine.length === 2, 'list shows both records');
ok(list.json.records[0].createdAt >= list.json.records[list.json.records.length - 1].createdAt, 'list is newest first');
const m = mine.find((r) => r.id === id);
ok(m && m.itemCount === 1 && m.totalQty === 2 && m.department === 'ICU' && m.unitName === 'Mediversal Simran Hospital', 'summary fields');
ok(m && !('signature' in (m.userDept || {})) && !JSON.stringify(m).includes('base64'), 'list carries no signatures');

const full = await call(record, { query: { id } });
ok(full.status === 200 && full.json.userDept.signature === sig && full.json.items[0].serial === 'SN-1, SN-2', 'full record with signatures');
ok((await call(record, { query: { id: 'bad id' } })).status === 400, 'bad id refused');
ok((await call(record, { query: { id: 'MSH-000000-000000-ZZZZ' } })).status === 404, 'unknown id is 404');

for (const x of [id, made2.json.id]) ok((await call(record, { method: 'DELETE', query: { id: x } })).status === 200, 'delete ok');
ok((await call(record, { query: { id } })).status === 404, 'deleted record is gone');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
