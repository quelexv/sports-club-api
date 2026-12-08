import { prisma } from '../config/prisma.js';
import { HttpError } from '../middleware/errors.js';

const include = { club: { select: { id: true, name: true } }, coach: { select: { id: true, name: true } }, _count: { select: { bookings: true } } };

export const listSessions = () => prisma.session.findMany({ include, orderBy: { startsAt: 'asc' } });
export async function getSession(id) {
  const session = await prisma.session.findUnique({ where: { id }, include });
  if (!session) throw new HttpError(404, 'Занятие не найдено');
  return session;
}
export async function createSession(data) {
  const [club, coach] = await Promise.all([
    prisma.club.findUnique({ where: { id: data.clubId } }),
    prisma.coach.findUnique({ where: { id: data.coachId } })
  ]);
  if (!club || !coach) throw new HttpError(404, 'Клуб или тренер не найден');
  if (coach.clubId !== club.id) throw new HttpError(400, 'Тренер не принадлежит клубу');
  return prisma.session.create({ data: { ...data, startsAt: new Date(data.startsAt) } });
}
