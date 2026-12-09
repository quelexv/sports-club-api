import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const future = (days, hour) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
};

try {
  if (await prisma.club.count()) {
    console.log('Demo data skipped: clubs already exist.');
  } else {
    const wave = await prisma.club.create({ data: { name: 'Волна', city: 'Алматы', description: 'Плавание и занятия для начинающих и опытных спортсменов.' } });
    const arena = await prisma.club.create({ data: { name: 'Арена', city: 'Астана', description: 'Силовые и функциональные тренировки в небольших группах.' } });
    const rhythm = await prisma.club.create({ data: { name: 'Ритм', city: 'Шымкент', description: 'Групповые занятия и тренировки на выносливость.' } });
    const swimming = await prisma.coach.create({ data: { name: 'Иван Петров', specialty: 'Плавание', clubId: wave.id } });
    const strength = await prisma.coach.create({ data: { name: 'Айдана Сулейменова', specialty: 'Функциональный тренинг', clubId: arena.id } });
    const running = await prisma.coach.create({ data: { name: 'Максим Ким', specialty: 'Бег', clubId: rhythm.id } });
    await prisma.session.createMany({ data: [
      { title: 'Плавание для начинающих', startsAt: future(2, 18), capacity: 12, clubId: wave.id, coachId: swimming.id },
      { title: 'Техника плавания', startsAt: future(5, 19), capacity: 10, clubId: wave.id, coachId: swimming.id },
      { title: 'Функциональная тренировка', startsAt: future(3, 18), capacity: 16, clubId: arena.id, coachId: strength.id },
      { title: 'Беговая группа', startsAt: future(4, 19), capacity: 20, clubId: rhythm.id, coachId: running.id }
    ] });
    console.log('Demo data ready: 3 clubs, 3 coaches, 4 sessions.');
  }
} finally { await prisma.$disconnect(); }
