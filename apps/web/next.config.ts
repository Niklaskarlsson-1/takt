import path from 'node:path';
import type { NextConfig } from 'next';

// Alla appar i monorepot delar på .env i roten. I drift sätts variablerna av värden i stället.
try {
  process.loadEnvFile(path.join(import.meta.dirname, '../../.env'));
} catch {
  // Ingen .env-fil, t.ex. i drift.
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Paketen i monorepot är TypeScript-källkod och kompileras av Next.
  transpilePackages: ['@takt/engine', '@takt/db'],
  serverExternalPackages: ['@prisma/client', 'bullmq', 'ioredis'],
  turbopack: {
    root: path.join(import.meta.dirname, '../..'),
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
