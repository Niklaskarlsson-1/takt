import { PrismaClient } from '@prisma/client';

export * from '@prisma/client';

// En klient per process. I utveckling laddas moduler om ofta, så klienten
// sparas på globalThis för att inte öppna nya anslutningar vid varje ändring.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
