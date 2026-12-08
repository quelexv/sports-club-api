import { z } from 'zod';

export const idParam = z.coerce.number().int().positive();
export const parseId = value => idParam.parse(value);
export const strict = shape => z.strictObject(shape);
export const nonempty = z.string().trim().min(1).max(120);
