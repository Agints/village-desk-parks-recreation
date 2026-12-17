import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PROGRAM_CATEGORIES,
  REG_STATUSES,
  TIME_SLOTS,
  createDatabase
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function csvEscape(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function createApp({ dbPath = process.env.DB_PATH || ':memory:' } = {}) {
  const app = express();
  const db = createDatabase(dbPath);
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/health', (_req, res) => {
    const check = db.prepare('SELECT 1 AS ok').get();
    res.json({
      status: check?.ok === 1 ? 'ok' : 'degraded',
      service: 'village-desk-parks-recreation-lite',
      version: '1.0.0',
      db: check?.ok === 1 ? 'connected' : 'error',
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000)
    });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      categories: PROGRAM_CATEGORIES,
      registration_statuses: REG_STATUSES,
      time_slots: TIME_SLOTS
    });
  });

  app.get('/api/programs', (req, res) => {
    const { category, q } = req.query;
    const clauses = [];
    const params = [];

    if (category && PROGRAM_CATEGORIES.includes(String(category))) {
      clauses.push('category = ?');
      params.push(String(category));
    }
    if (q && String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      clauses.push('(code LIKE ? OR title LIKE ? OR location LIKE ?)');
      params.push(like, like, like);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const programs = db.prepare(`SELECT * FROM programs ${where} ORDER BY id ASC`).all(...params);
    res.json({ programs });
  });

  app.get('/api/programs.csv', (_req, res) => {
    const rows = db.prepare('SELECT * FROM programs ORDER BY id ASC').all();
    const headers = ['code', 'title', 'category', 'age_group', 'schedule', 'location', 'capacity', 'enrolled', 'status'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((k) => csvEscape(r[k])).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="parks-programs.csv"');
    res.send(lines.join('\n') + '\n');
  });

  app.get('/api/facilities', (_req, res) => {
    const facilities = db.prepare('SELECT * FROM facilities ORDER BY id ASC').all();
    res.json({ facilities, time_slots: TIME_SLOTS });
  });

  app.get('/api/bookings', (req, res) => {
    const { date, facility_id } = req.query;
    const clauses = [];
    const params = [];

    if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      clauses.push('b.booking_date = ?');
      params.push(String(date));
    }
    if (facility_id && Number.isInteger(Number(facility_id))) {
      clauses.push('b.facility_id = ?');
      params.push(Number(facility_id));
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const bookings = db
      .prepare(`
        SELECT b.*, f.name AS facility_name, f.code AS facility_code
        FROM facility_bookings b
        JOIN facilities f ON f.id = b.facility_id
        ${where}
        ORDER BY b.booking_date ASC, b.time_slot ASC
      `)
      .all(...params);

    res.json({ bookings });
  });

  app.post('/api/bookings', (req, res) => {
    const { facility_id, booking_date, time_slot, group_name, contact_name, purpose } = req.body || {};

    if (!Number.isInteger(Number(facility_id))) {
      return res.status(400).json({ error: 'Valid facility_id is required' });
    }
    if (!booking_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(booking_date))) {
      return res.status(400).json({ error: 'Valid booking_date (YYYY-MM-DD) is required' });
    }
    if (!TIME_SLOTS.includes(String(time_slot))) {
      return res.status(400).json({ error: 'Valid time_slot is required' });
    }
    if (!group_name || String(group_name).trim().length < 2) {
      return res.status(400).json({ error: 'group_name is required' });
    }
    if (!contact_name || String(contact_name).trim().length < 2) {
      return res.status(400).json({ error: 'contact_name is required' });
    }

    const facility = db.prepare('SELECT id FROM facilities WHERE id = ?').get(Number(facility_id));
    if (!facility) {
      return res.status(404).json({ error: 'Facility not found' });
    }

    const conflict = db
      .prepare('SELECT id FROM facility_bookings WHERE facility_id = ? AND booking_date = ? AND time_slot = ?')
      .get(Number(facility_id), String(booking_date), String(time_slot));

    if (conflict) {
      return res.status(409).json({ error: 'Selected facility and time slot is already booked' });
    }

    const now = new Date().toISOString();
    const info = db
      .prepare(`
        INSERT INTO facility_bookings (facility_id, booking_date, time_slot, group_name, contact_name, purpose, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?)
      `)
      .run(
        Number(facility_id),
        String(booking_date),
        String(time_slot),
        String(group_name).trim(),
        String(contact_name).trim(),
        String(purpose || 'Community Use').trim(),
        now
      );

    const created = db
      .prepare(`
        SELECT b.*, f.name AS facility_name, f.code AS facility_code
        FROM facility_bookings b
        JOIN facilities f ON f.id = b.facility_id
        WHERE b.id = ?
      `)
      .get(info.lastInsertRowid);

    return res.status(201).json(created);
  });

  app.get('/api/registrations', (_req, res) => {
    const registrations = db
      .prepare(`
        SELECT r.*, p.code AS program_code, p.title AS program_title
        FROM registrations r
        JOIN programs p ON p.id = r.program_id
        ORDER BY r.id DESC
      `)
      .all();
    res.json({ registrations });
  });

  app.get('/api/registrations.csv', (_req, res) => {
    const rows = db
      .prepare(`
        SELECT r.request_code, p.code AS program_code, p.title AS program_title,
               r.participant_name, r.guardian_or_contact, r.contact_email, r.status, r.notes, r.created_at
        FROM registrations r
        JOIN programs p ON p.id = r.program_id
        ORDER BY r.id DESC
      `)
      .all();
    const headers = [
      'request_code',
      'program_code',
      'program_title',
      'participant_name',
      'guardian_or_contact',
      'contact_email',
      'status',
      'notes',
      'created_at'
    ];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(headers.map((k) => csvEscape(r[k])).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="parks-registrations.csv"');
    res.send(lines.join('\n') + '\n');
  });

  app.post('/api/registrations', (req, res) => {
    const { program_id, participant_name, guardian_or_contact, contact_email, notes = '' } = req.body || {};

    const program = db.prepare('SELECT * FROM programs WHERE id = ?').get(Number(program_id));
    if (!program) {
      return res.status(404).json({ error: 'Program not found' });
    }
    if (!participant_name || String(participant_name).trim().length < 2) {
      return res.status(400).json({ error: 'participant_name is required' });
    }
    if (!contact_email || !String(contact_email).includes('@')) {
      return res.status(400).json({ error: 'Valid contact_email is required' });
    }

    const row = db.prepare('SELECT MAX(id) AS maxId FROM registrations').get();
    const next = (row?.maxId || 0) + 1;
    const year = new Date().getUTCFullYear();
    const requestCode = `REG-${year}-${String(next).padStart(4, '0')}`;
    const initialStatus = program.enrolled >= program.capacity ? 'waitlisted' : 'pending';
    const now = new Date().toISOString();

    const info = db
      .prepare(`
        INSERT INTO registrations (request_code, program_id, participant_name, guardian_or_contact, contact_email, status, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        requestCode,
        program.id,
        String(participant_name).trim(),
        String(guardian_or_contact || participant_name).trim(),
        String(contact_email).trim(),
        initialStatus,
        String(notes || '').trim(),
        now
      );

    const created = db
      .prepare(`
        SELECT r.*, p.code AS program_code, p.title AS program_title
        FROM registrations r
        JOIN programs p ON p.id = r.program_id
        WHERE r.id = ?
      `)
      .get(info.lastInsertRowid);

    return res.status(201).json(created);
  });

  app.patch('/api/registrations/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM registrations WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Registration request not found' });
    }

    const { status, notes } = req.body || {};
    const nextStatus = status !== undefined ? status : existing.status;
    if (!REG_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const nextNotes = notes !== undefined ? String(notes).trim() : existing.notes;
    db.prepare('UPDATE registrations SET status = ?, notes = ? WHERE id = ?').run(nextStatus, nextNotes, id);

    // Keep simple enrolled counter synchronized when approving/cancelling
    if (existing.status !== 'approved' && nextStatus === 'approved') {
      db.prepare('UPDATE programs SET enrolled = MIN(capacity, enrolled + 1) WHERE id = ?').run(existing.program_id);
    } else if (existing.status === 'approved' && nextStatus !== 'approved') {
      db.prepare('UPDATE programs SET enrolled = MAX(0, enrolled - 1) WHERE id = ?').run(existing.program_id);
    }

    const updated = db
      .prepare(`
        SELECT r.*, p.code AS program_code, p.title AS program_title
        FROM registrations r
        JOIN programs p ON p.id = r.program_id
        WHERE r.id = ?
      `)
      .get(id);

    return res.json(updated);
  });

  app.locals.db = db;
  return app;
}
