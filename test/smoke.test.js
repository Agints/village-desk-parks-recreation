import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

function startServer() {
  const app = createApp({ dbPath: ':memory:' });
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            app.locals.db.close();
            server.close(done);
          })
      });
    });
  });
}

test('GET /health returns ok status and connected db', async () => {
  const ctx = await startServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'village-desk-parks-recreation-lite');
    assert.equal(body.db, 'connected');
  } finally {
    await ctx.close();
  }
});

test('Program catalog, facility booking conflict check, registration queue, and CSV export', async () => {
  const ctx = await startServer();
  try {
    // 1. Catalog list
    const progRes = await fetch(`${ctx.baseUrl}/api/programs`);
    assert.equal(progRes.status, 200);
    const { programs } = await progRes.json();
    assert.ok(programs.length >= 4);

    // 2. Book facility slot and verify duplicate slot returns 409
    const bookingPayload = {
      facility_id: 3,
      booking_date: '2026-08-15',
      time_slot: '13:00-15:00',
      group_name: 'Garden Club',
      contact_name: 'Nora Hayes',
      purpose: 'Monthly Workshop'
    };
    const b1 = await fetch(`${ctx.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bookingPayload)
    });
    assert.equal(b1.status, 201);

    const b2 = await fetch(`${ctx.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bookingPayload)
    });
    assert.equal(b2.status, 409);

    // 3. Submit registration request & approve it
    const r1 = await fetch(`${ctx.baseUrl}/api/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        program_id: 1,
        participant_name: 'Maya Lin',
        guardian_or_contact: 'David Lin',
        contact_email: 'david.lin@example.org',
        notes: 'Prefers Saturday morning group'
      })
    });
    assert.equal(r1.status, 201);
    const createdReg = await r1.json();
    assert.equal(createdReg.status, 'pending');

    const rPatch = await fetch(`${ctx.baseUrl}/api/registrations/${createdReg.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' })
    });
    assert.equal(rPatch.status, 200);
    const approvedReg = await rPatch.json();
    assert.equal(approvedReg.status, 'approved');

    // 4. CSV exports
    const csvRes = await fetch(`${ctx.baseUrl}/api/registrations.csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('Maya Lin'));

    const progCsv = await fetch(`${ctx.baseUrl}/api/programs.csv`);
    assert.equal(progCsv.status, 200);
    assert.ok((await progCsv.text()).includes('PRG-101'));
  } finally {
    await ctx.close();
  }
});
