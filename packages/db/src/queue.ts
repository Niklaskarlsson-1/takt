/** Kön för exporter. Webbappen lägger till jobb, workern tar hand om dem. */
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export const EXPORT_QUEUE = 'exports';

export interface ExportJob {
  exportId: string;
}

/**
 * En ny Redis-anslutning. BullMQ 6 behöver en färdig klient i ESM.
 * maxRetriesPerRequest: null gör att workern väntar ut ett avbrott i
 * stället för att ge upp.
 */
export function redisConnection() {
  return new Redis(process.env.REDIS_URL ?? 'redis://localhost:6380', { maxRetriesPerRequest: null });
}

let queue: Queue<ExportJob> | undefined;

export function exportQueue(): Queue<ExportJob> {
  queue ??= new Queue<ExportJob>(EXPORT_QUEUE, { connection: redisConnection() });
  return queue;
}
