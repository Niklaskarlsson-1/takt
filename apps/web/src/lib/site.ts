export const SITE_URL =
  process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'http://localhost:3000';

/** Läses på servern vid varje begäran, så adressen kan ändras utan att bygga om appen. */
export const realtimeUrl = () => process.env.REALTIME_URL ?? 'ws://localhost:1234';
