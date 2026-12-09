import 'dotenv/config';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
const prisma = new PrismaClient();
const created = {};
const statuses = [];
async function request(path, method = 'GET', body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  statuses.push(`${method} ${path} ${response.status}`);
  return { status: response.status, data };
}
const expect = (result, status) => { assert.equal(result.status, status, JSON.stringify(result.data)); return result.data; };

try {
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Sports Clubs/);

  const admin = expect(await request('/api/auth/login', 'POST', { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }), 200);
  const adminToken = admin.accessToken;
  const suffix = Date.now().toString(36);
  const club = expect(await request('/api/clubs', 'POST', { name: `Проверка ${suffix}`, city: 'Алматы' }, adminToken), 201);
  created.club = club.id;
  expect(await request(`/api/clubs/${club.id}`, 'PATCH', { city: 'Астана' }, adminToken), 200);
  const coach = expect(await request('/api/coaches', 'POST', { name: 'Тестовый тренер', specialty: 'Тест', clubId: club.id }, adminToken), 201);
  created.coach = coach.id;
  const session = expect(await request('/api/sessions', 'POST', { title: 'Проверочное занятие', startsAt: new Date(Date.now() + 86400000 * 3).toISOString(), capacity: 2, clubId: club.id, coachId: coach.id }, adminToken), 201);
  created.session = session.id;
  const detail = expect(await request(`/api/clubs/${club.id}`), 200);
  assert.equal(detail.city, 'Астана');
  assert.equal(detail.coaches[0].id, coach.id);
  assert.equal(detail.sessions[0].id, session.id);

  const email = `verify-${suffix}@example.test`;
  const password = `Demo-${suffix}-123`;
  const user = expect(await request('/api/auth/register', 'POST', { email, name: 'Тест API', password }), 201);
  created.user = user.id;
  const userToken = expect(await request('/api/auth/login', 'POST', { email, password }), 200).accessToken;
  expect(await request('/api/clubs', 'POST', {}, undefined), 401);
  expect(await request('/api/clubs', 'POST', {}, userToken), 403);
  const booking = expect(await request('/api/bookings', 'POST', { sessionId: session.id }, userToken), 201);
  created.booking = booking.id;
  expect(await request('/api/bookings', 'POST', { sessionId: session.id }, userToken), 409);
  const mine = expect(await request('/api/bookings/me', 'GET', undefined, userToken), 200);
  assert.ok(mine.some(item => item.id === booking.id));
  expect(await request(`/api/bookings/${booking.id}`, 'DELETE', undefined, userToken), 200);
  created.booking = null;
  expect(await request(`/api/clubs/${club.id}`, 'DELETE', undefined, adminToken), 409);
  console.log(`Live check passed: site plus ${statuses.length} HTTP requests.`);
  console.log(statuses.join('\n'));
} finally {
  try {
    if (created.booking) await prisma.booking.deleteMany({ where: { id: created.booking } });
    if (created.session) await prisma.session.deleteMany({ where: { id: created.session } });
    if (created.coach) await prisma.coach.deleteMany({ where: { id: created.coach } });
    if (created.club) await prisma.club.deleteMany({ where: { id: created.club } });
    if (created.user) await prisma.user.deleteMany({ where: { id: created.user } });
  } finally { await prisma.$disconnect(); }
}
