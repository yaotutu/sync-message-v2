import prisma from './index.js';

const platformSettings = { id: 1 };

export async function getDefaultReceptionMinutes() {
  const settings = await prisma.cardReceptionSettings.findUniqueOrThrow({ where: platformSettings });
  return settings.defaultMinutes;
}

export async function getUserReceptionMinutes(username) {
  const user = await prisma.user.findUniqueOrThrow({ where: { username }, select: { receptionMinutes: true } });
  return user.receptionMinutes;
}

export function saveDefaultReceptionMinutes(defaultMinutes) {
  return prisma.cardReceptionSettings.update({ where: platformSettings, data: { defaultMinutes } });
}

export function saveUserReceptionMinutes(username, receptionMinutes) {
  return prisma.user.update({ where: { username }, data: { receptionMinutes } });
}
