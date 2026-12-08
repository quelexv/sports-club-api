import { prisma } from '../config/prisma.js';
import { HttpError } from '../middleware/errors.js';

export const listCoaches = () => prisma.coach.findMany({ include: { club: { select: { id: true, name: true } } }, orderBy: { id: 'asc' } });
export async function createCoach(data) {
  if (!await prisma.club.findUnique({ where: { id: data.clubId } })) throw new HttpError(404, 'Клуб не найден');
  return prisma.coach.create({ data });
}
