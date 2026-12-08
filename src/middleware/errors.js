import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const notFound = (_req, _res, next) => next(new HttpError(404, 'Маршрут не найден'));

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Ошибка валидации', details: err.issues.map(i => ({ field: i.path.join('.'), message: i.message })) });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002' || err.code === 'P2003' || err.code === 'P2014') return res.status(409).json({ error: 'Конфликт данных' });
    if (err.code === 'P2025') return res.status(404).json({ error: 'Запись не найдена' });
  }
  if (err instanceof SyntaxError && 'body' in err) return res.status(400).json({ error: 'Некорректный JSON' });
  const status = err instanceof HttpError ? err.status : 500;
  if (status === 500) console.error(err);
  return res.status(status).json({ error: status === 500 ? 'Внутренняя ошибка сервера' : err.message });
}
