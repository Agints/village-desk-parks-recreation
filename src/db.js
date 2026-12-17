import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const PROGRAM_CATEGORIES = [
  'Youth Sports',
  'Aquatics',
  'Adult Fitness',
  'Arts & Crafts',
  'Senior Wellness',
  'Outdoor Nature'
];

export const REG_STATUSES = ['pending', 'approved', 'waitlisted', 'cancelled'];
export const TIME_SLOTS = ['08:00-10:00', '10:00-12:00', '13:00-15:00', '15:00-17:00', '17:00-19:00'];

export function createDatabase(dbPath = ':memory:') {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      age_group TEXT NOT NULL,
      schedule TEXT NOT NULL,
      location TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      enrolled INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open'
    );

    CREATE TABLE IF NOT EXISTS facilities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      facility_type TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      address TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS facility_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id INTEGER NOT NULL REFERENCES facilities(id),
      booking_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      group_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL,
      UNIQUE(facility_id, booking_date, time_slot)
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT NOT NULL UNIQUE,
      program_id INTEGER NOT NULL REFERENCES programs(id),
      participant_name TEXT NOT NULL,
      guardian_or_contact TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  const count = db.prepare('SELECT COUNT(*) AS c FROM programs').get().c;
  if (count === 0) {
    seedData(db);
  }

  return db;
}

function seedData(db) {
  const now = new Date().toISOString();

  const insertProgram = db.prepare(`
    INSERT INTO programs (code, title, category, age_group, schedule, location, capacity, enrolled, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const programs = [
    ['PRG-101', 'Youth Soccer Fundamentals', 'Youth Sports', 'Ages 6-10', 'Sat 09:00-10:30', 'Meadowbrook Field A', 24, 18, 'open'],
    ['PRG-102', 'Community Lap & Swim Clinic', 'Aquatics', 'Ages 16+', 'Tue/Thu 07:00-08:00', 'Cedar Creek Aquatic Center', 16, 14, 'open'],
    ['PRG-103', 'Evening Watercolor Workshop', 'Arts & Crafts', 'Adults 18+', 'Wed 18:00-19:30', 'Cedar Creek Community Center', 14, 14, 'waitlist'],
    ['PRG-104', 'Senior Morning Tai Chi', 'Senior Wellness', 'Ages 60+', 'Mon/Wed/Fri 08:30-09:30', 'Pinecrest Pavilion', 30, 19, 'open']
  ];
  for (const p of programs) insertProgram.run(...p);

  const insertFacility = db.prepare(`
    INSERT INTO facilities (code, name, facility_type, capacity, address)
    VALUES (?, ?, ?, ?, ?)
  `);
  const facilities = [
    ['FAC-01', 'Cedar Creek Community Center - Hall A', 'Community Room', 120, '210 Cedar Creek Rd'],
    ['FAC-02', 'Meadowbrook Athletic Field A', 'Sports Field', 80, '540 Meadowbrook Ln'],
    ['FAC-03', 'Pinecrest Picnic Pavilion', 'Outdoor Pavilion', 60, '88 Pinecrest Park Dr']
  ];
  for (const f of facilities) insertFacility.run(...f);

  const today = new Date().toISOString().slice(0, 10);
  const insertBooking = db.prepare(`
    INSERT INTO facility_bookings (facility_id, booking_date, time_slot, group_name, contact_name, purpose, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?)
  `);
  insertBooking.run(1, today, '10:00-12:00', 'Neighborhood Civic Association', 'Casey Morgan', 'Quarterly Town Meeting', now);
  insertBooking.run(2, today, '15:00-17:00', 'Youth Athletics League', 'Devon Brooks', 'Spring Practice', now);

  const insertReg = db.prepare(`
    INSERT INTO registrations (request_code, program_id, participant_name, guardian_or_contact, contact_email, status, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReg.run('REG-2026-0001', 1, 'Liam Ortiz', 'Elena Ortiz', 'elena.ortiz@example.org', 'pending', 'First season playing soccer.', now);
  insertReg.run('REG-2026-0002', 4, 'Arthur Bennett', 'Arthur Bennett', 'arthur.bennett@example.org', 'approved', 'Returning participant.', now);
}
