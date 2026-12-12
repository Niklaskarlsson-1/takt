'use client';

import { HocuspocusProvider } from '@hocuspocus/provider';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as Y from 'yjs';
import { normalizeSong, type SongData } from '@takt/engine';
import { createUndoManager, readSong } from '@takt/engine/ydoc';
import { getRealtimeTicket } from '@/app/studio/actions';
import { REALTIME_URL } from '@/lib/site';

export type ConnectionStatus = 'connecting' | 'connected' | 'offline' | 'denied';

/** Det andra i rummet ser om en person: namn, färg och vilken ruta pekaren är över. */
export interface Presence {
  clientId: number;
  name: string;
  color: string;
  /** T.ex. "drum:kick:5" eller "note:bass:45:12". */
  hover: string | null;
  /** Vilken flik personen tittar på. */
  view: string;
}

const COLORS = ['#ff6b7a', '#ffa94d', '#ffd43b', '#8ce99a', '#3bd5b0', '#5cb8ff', '#a78bfa', '#f784b5'];

/**
 * Kopplar ett Yjs-dokument till realtidsservern och ger tillbaka låten som
 * vanlig data. Innan servern svarat visas låten från sidladdningen, så
 * studion fungerar direkt och även om anslutningen bryts.
 */
export function useCollab(songId: string, initial: SongData, me: { id: string; name: string }) {
  const doc = useMemo(() => new Y.Doc(), []);
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [synced, setSynced] = useState(false);
  const [song, setSong] = useState<SongData>(() => normalizeSong(initial));
  const [undo, setUndo] = useState<Y.UndoManager | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    // Läs om låten högst en gång per bildruta, även om många ändringar kommer på en gång.
    const onUpdate = () => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => setSong(readSong(doc)));
    };
    doc.on('update', onUpdate);

    const p = new HocuspocusProvider({
      url: REALTIME_URL,
      name: `song:${songId}`,
      document: doc,
      token: async () => (await getRealtimeTicket(songId)) ?? '',
      onStatus: ({ status }) => setStatus(status === 'connected' ? 'connected' : status === 'connecting' ? 'connecting' : 'offline'),
      onSynced: ({ state }) => setSynced(state),
      onAuthenticationFailed: () => setStatus('denied'),
    });
    const color = colorFor(me.id);
    p.awareness?.setLocalStateField('user', { name: me.name, color });
    // Providern skapas i en effekt; tillståndet behövs för att visa vilka som är med.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProvider(p);
    const u = createUndoManager(doc);
    setUndo(u);

    return () => {
      cancelAnimationFrame(frame.current);
      doc.off('update', onUpdate);
      p.destroy();
      u.destroy();
    };
  }, [doc, songId, me.id, me.name]);


  return { doc, song, status, synced, provider, undo, color: colorFor(me.id) };
}

export const colorFor = (id: string) => COLORS[Math.abs(hash(id)) % COLORS.length];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** Vilka andra som är i rummet just nu. */
export function usePresence(provider: HocuspocusProvider | null): Presence[] {
  const subscribe = useMemo(
    () => (cb: () => void) => {
      provider?.awareness?.on('change', cb);
      return () => provider?.awareness?.off('change', cb);
    },
    [provider]
  );
  const cache = useRef<{ key: string; value: Presence[] }>({ key: '', value: [] });

  const getSnapshot = () => {
    const awareness = provider?.awareness;
    if (!awareness) return cache.current.value;
    const list: Presence[] = [];
    awareness.getStates().forEach((state, clientId) => {
      if (clientId === awareness.clientID || !state.user) return;
      list.push({ clientId, name: state.user.name, color: state.user.color, hover: state.hover ?? null, view: state.view ?? '' });
    });
    const key = JSON.stringify(list);
    if (key !== cache.current.key) cache.current = { key, value: list };
    return cache.current.value;
  };

  return useSyncExternalStore(subscribe, getSnapshot, () => cache.current.value);
}

/** Berätta för de andra var man är. */
export function setLocalPresence(provider: HocuspocusProvider | null, field: 'hover' | 'view', value: string | null) {
  provider?.awareness?.setLocalStateField(field, value);
}
