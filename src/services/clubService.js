import { prisma } from '../config/prisma.js';
import { HttpError } from '../middleware/errors.js';

const detail = { coaches: { select: { id: true, name: true, specialty: true } }, sessions: { select: { id: true, title: true, startsAt: true, capacity: true, coachId: true } } };

export const listClubs = () => prisma.club.findMany({ orderBy: { id: 'asc' } });
export async function getClub(id) {
  const club = await prisma.club.findUnique({ where: { id }, include: detail });
  if (!club) throw new HttpError(404, 'Клуб не найден');
  return club;
}
export const createClub = data => prisma.club.create({ data });
export async function updateClub(id, data) {
  await getClub(id);
  return prisma.club.update({ where: { id }, data });
}
export async function deleteClub(id) {
  const club = await getClub(id);
  if (club.coaches.length || club.sessions.length) throw new HttpError(409, 'Сначала удалите связанные данные клуба');
  await prisma.club.delete({ where: { id } });
}
