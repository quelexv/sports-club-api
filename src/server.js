import { app } from './app.js';
import { readEnv } from './config/env.js';
import { prisma } from './config/prisma.js';

const { port } = readEnv();
const server = app.listen(port, () => console.log(`API: http://localhost:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await prisma.$disconnect(); process.exit(0); }));
}
