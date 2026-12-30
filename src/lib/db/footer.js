import prisma from './index.js';

const platformFooter = { id: 1 };
const settingsFields = { enabled: true, content: true };

export async function getPlatformFooter() {
  return await prisma.platformFooter.findUnique({
    where: platformFooter,
    select: settingsFields,
  }) ?? { enabled: false, content: '' };
}

export function savePlatformFooter(settings) {
  return prisma.platformFooter.upsert({
    where: platformFooter,
    create: { ...platformFooter, ...settings },
    update: settings,
    select: settingsFields,
  });
}

export async function getPaidFooter(username) {
  const user = await prisma.user.findUnique({
    where: { username, isPaid: true, isAdmin: false },
    select: { footerEnabled: true, footerContent: true },
  });

  return user && { enabled: user.footerEnabled, content: user.footerContent };
}

export async function savePaidFooter(username, { enabled, content }) {
  const { count } = await prisma.user.updateMany({
    where: { username, isPaid: true, isAdmin: false },
    data: { footerEnabled: enabled, footerContent: content },
  });

  return count === 1;
}
