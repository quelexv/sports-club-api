import { z } from 'zod';
import { parseId, strict, nonempty } from '../middleware/validate.js';
import { HttpError } from '../middleware/errors.js';
import * as auth from '../services/authService.js';
import * as clubs from '../services/clubService.js';
import * as coaches from '../services/coachService.js';
import * as sessions from '../services/sessionService.js';
import * as bookings from '../services/bookingService.js';

const registerSchema = strict({ email: z.email(), name: nonempty, password: z.string().min(8).max(128) });
const loginSchema = strict({ email: z.email(), password: z.string().min(1) });
const clubSchema = strict({ name: nonempty, city: nonempty, description: z.string().trim().max(500).nullable().optional() });
const coachSchema = strict({ name: nonempty, specialty: nonempty, clubId: z.number().int().positive() });
const sessionSchema = strict({ title: nonempty, startsAt: z.iso.datetime({ offset: true }), capacity: z.number().int().min(1).max(1000), clubId: z.number().int().positive(), coachId: z.number().int().positive() });
const bookingSchema = strict({ sessionId: z.number().int().positive() });

export const register = async (req, res) => res.status(201).json(await auth.register(registerSchema.parse(req.body)));
export const login = async (req, res) => res.json(await auth.login(loginSchema.parse(req.body)));
export const listClubs = async (_req, res) => res.json(await clubs.listClubs());
export const getClub = async (req, res) => res.json(await clubs.getClub(parseId(req.params.id)));
export const createClub = async (req, res) => res.status(201).json(await clubs.createClub(clubSchema.parse(req.body)));
export const updateClub = async (req, res) => {
  const data = clubSchema.partial().parse(req.body);
  if (!Object.keys(data).length) throw new HttpError(400, 'Укажите хотя бы одно поле');
  res.json(await clubs.updateClub(parseId(req.params.id), data));
};
export const deleteClub = async (req, res) => { await clubs.deleteClub(parseId(req.params.id)); res.status(200).json({ message: 'Клуб удалён' }); };
export const listCoaches = async (_req, res) => res.json(await coaches.listCoaches());
export const createCoach = async (req, res) => res.status(201).json(await coaches.createCoach(coachSchema.parse(req.body)));
export const listSessions = async (_req, res) => res.json(await sessions.listSessions());
export const getSession = async (req, res) => res.json(await sessions.getSession(parseId(req.params.id)));
export const createSession = async (req, res) => res.status(201).json(await sessions.createSession(sessionSchema.parse(req.body)));
export const myBookings = async (req, res) => res.json(await bookings.myBookings(req.user.id));
export const createBooking = async (req, res) => res.status(201).json(await bookings.createBooking(req.user.id, bookingSchema.parse(req.body).sessionId));
export const deleteBooking = async (req, res) => { await bookings.deleteBooking(parseId(req.params.id), req.user); res.json({ message: 'Запись удалена' }); };
