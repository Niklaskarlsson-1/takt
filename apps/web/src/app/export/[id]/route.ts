import { prisma } from '@takt/db';
import { downloadUrl } from '@takt/db/storage';
import { getCurrentUser } from '@/lib/auth';

/**
 * Nedladdningslänken från mejlet och exportknappen. Kontrollerar att det är
 * personens egen export och skickar vidare till en tidsbegränsad länk
 * direkt mot fillagringen, så att filen inte passerar webbservern.
 */
export async function GET(request: Request, { params }: RouteContext<'/export/[id]'>) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return Response.redirect(new URL(`/logga-in?till=/export/${id}`, request.url), 303);
  }
  const exp = await prisma.export.findFirst({
    where: { id, userId: user.id, status: 'DONE' },
    select: { fileKey: true, song: { select: { title: true } } },
  });
  if (!exp?.fileKey) return new Response('Exporten finns inte eller är inte klar.', { status: 404 });

  const safeName = exp.song.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'takt';
  return Response.redirect(await downloadUrl(exp.fileKey, `${safeName}.wav`), 303);
}
