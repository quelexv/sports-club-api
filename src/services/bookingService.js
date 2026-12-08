import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../middleware/errors.js';

export const myBookings = userId => prisma.booking.findMany({
  where: { userId },
  include: { session: { select: { id: true, title: true, startsAt: true, club: { select: { id: true, name: true } } } } },
  orderBy: { createdAt: 'desc' }
});

export async function createBooking(userId, sessionId) {
  try {
    return await prisma.$transaction(async tx => {
      const session = await tx.session.findUnique({ where: { id: sessionId } });
      if (!session) throw new HttpError(404, 'Занятие не найдено');
      if (session.startsAt <= new Date()) throw new HttpError(409, 'Запись на прошедшее занятие невозможна');
      const existing = await tx.booking.findUnique({ where: { userId_sessionId: { userId, sessionId } } });
      if (existing) throw new HttpError(409, 'Вы уже записаны');
      const count = await tx.booking.count({ where: { sessionId } });
      if (count >= session.capacity) throw new HttpError(409, 'Свободных мест нет');
      return tx.booking.create({ data: { userId, sessionId } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error.code === 'P2034') throw new HttpError(409, 'Попробуйте повторить запись');
    throw error;
  }
}

export async function deleteBooking(id, user) {
  const booking = await prisma.booking.findUnique({ where: { id } });
  if (!booking) throw new HttpError(404, 'Запись не найдена');
  if (user.role !== 'admin' && booking.userId !== user.id) throw new HttpError(403, 'Недостаточно прав');
  await prisma.booking.delete({ where: { id } });
}
