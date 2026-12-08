import express from 'express';
import { router } from './routes/index.js';
import { errorHandler, notFound } from './middleware/errors.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use('/api', router);
app.use(notFound);
app.use(errorHandler);
