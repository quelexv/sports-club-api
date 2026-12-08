import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../middleware/errors.js';

const publicUser = { id: true, email: true, name: true, role: true };

export async function register(data) {
  const email = data.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(409, 'Email уже зарегистрирован');
  const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
  return prisma.user.create({ data: { email, name: data.name, passwordHash, role: 'user' }, select: publicUser });
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !(await argon2.verify(user.passwordHash, password))) throw new HttpError(401, 'Неверные учётные данные');
  const accessToken = jwt.sign({ role: user.role }, process.env.JWT_SECRET, {
    subject: String(user.id), algorithm: 'HS256', issuer: 'sports-clubs-api', expiresIn: '1h'
  });
  return { accessToken, tokenType: 'Bearer', expiresIn: 3600, user: { id: user.id, email: user.email, name: user.name, role: user.role } };
}
