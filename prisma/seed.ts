import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@echoverse.ai' },
    update: {},
    create: { email: 'demo@echoverse.ai', name: 'Demo User' },
  });
  console.log('Seeded demo user:', demoUser.id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
