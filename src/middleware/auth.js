import jwt from 'jsonwebtoken';
import { HttpError } from './errors.js';

export function requireAuth(req, _res, next) {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '');
  if (!match) return next(new HttpError(401, 'Требуется токен'));
  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'sports-clubs-api' });
    if (!Number.isInteger(payload.sub) && !/^\d+$/.test(String(payload.sub))) throw new Error('Invalid subject');
    req.user = { id: Number(payload.sub), role: payload.role };
    if (!['user', 'admin'].includes(req.user.role)) throw new Error('Invalid role');
    next();
  } catch { next(new HttpError(401, 'Недействительный токен')); }
}

export const requireRole = role => (req, _res, next) => req.user?.role === role ? next() : next(new HttpError(403, 'Недостаточно прав'));
