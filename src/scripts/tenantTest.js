import assert from 'node:assert/strict';

const BASE_URL = process.env.API_URL || 'http://127.0.0.1:3000';

async function request(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function login(email, password = 'Password123!') {
  const { status, json } = await request('POST', '/api/v1/auth/login', {
    body: { email, password },
  });
  assert.equal(status, 200, `Login failed for ${email}: ${JSON.stringify(json)}`);
  return json.data.accessToken;
}

async function run() {
  console.log(`Running multi-tenancy isolation test against ${BASE_URL}...\n`);

  const acmeAdminToken = await login('admin@acme.com');
  const globexAdminToken = await login('admin@globex.com');

  // 1. Fetch Acme tickets as Acme admin
  const acmeList = await request('GET', '/api/v1/tickets', { token: acmeAdminToken });
  assert.equal(acmeList.status, 200);
  assert.ok(acmeList.json.data.items.length > 0, 'Acme should have seeded tickets');
  const acmeTicketId = acmeList.json.data.items[0]._id;
  console.log(`[PASS] Acme admin fetched Acme ticket: ${acmeTicketId}`);

  // 2. Globex admin attempts to READ Acme ticket -> must be 404
  const readRes = await request('GET', `/api/v1/tickets/${acmeTicketId}`, {
    token: globexAdminToken,
  });
  assert.equal(readRes.status, 404, `Expected 404 on cross-tenant READ, got ${readRes.status}`);
  console.log(`[PASS] Globex admin READ Acme ticket -> HTTP ${readRes.status}`);

  // 3. Globex admin attempts to UPDATE Acme ticket -> must be 404
  const updateRes = await request('PATCH', `/api/v1/tickets/${acmeTicketId}`, {
    token: globexAdminToken,
    body: { title: 'Hacked by Globex' },
  });
  assert.equal(updateRes.status, 404, `Expected 404 on cross-tenant UPDATE, got ${updateRes.status}`);
  console.log(`[PASS] Globex admin UPDATE Acme ticket -> HTTP ${updateRes.status}`);

  // 4. Globex admin attempts to DELETE Acme ticket -> must be 404
  const deleteRes = await request('DELETE', `/api/v1/tickets/${acmeTicketId}`, {
    token: globexAdminToken,
  });
  assert.equal(deleteRes.status, 404, `Expected 404 on cross-tenant DELETE, got ${deleteRes.status}`);
  console.log(`[PASS] Globex admin DELETE Acme ticket -> HTTP ${deleteRes.status}`);

  // 5. Globex admin attempts to READ/ADD comments on Acme ticket -> must be 404
  const commentRes = await request('POST', `/api/v1/tickets/${acmeTicketId}/comments`, {
    token: globexAdminToken,
    body: { body: 'Cross-tenant comment attempt' },
  });
  assert.equal(commentRes.status, 404, `Expected 404 on cross-tenant COMMENT, got ${commentRes.status}`);
  console.log(`[PASS] Globex admin COMMENT on Acme ticket -> HTTP ${commentRes.status}`);

  console.log('\nALL MULTI-TENANCY ISOLATION CHECKS PASSED (404 enforced across tenants).');
}

run().catch((err) => {
  console.error('\n[FAIL]', err.message);
  process.exit(1);
});
