import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { router } from './routes/index.js';
import { errorHandler, notFound } from './middleware/errors.js';

export const app = express();
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(express.static(publicDir));
app.use('/api', router);
app.use(notFound);
app.use(errorHandler);
