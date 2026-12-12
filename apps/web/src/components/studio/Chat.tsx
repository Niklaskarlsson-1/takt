'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type * as Y from 'yjs';

export interface ChatMessage {
  id: string;
  name: string;
  color: string;
  text: string;
  at: number;
}

const MAX_MESSAGES = 200;
const EMPTY: ChatMessage[] = [];

/**
 * Chatten ligger i samma Yjs-dokument som låten, så den synkas och sparas
 * utan extra infrastruktur. Den ingår inte i ångra-historiken.
 */
export function Chat({ doc, me, color, canWrite }: { doc: Y.Doc; me: string; color: string; canWrite: boolean }) {
  const list = doc.getArray<ChatMessage>('chat');
  const cache = useRef<ChatMessage[]>(EMPTY);
  const messages = useSyncExternalStore(
    (cb) => {
      const onChange = () => {
        cache.current = list.toArray();
        cb();
      };
      list.observe(onChange);
      return () => list.unobserve(onChange);
    },
    () => {
      if (cache.current === EMPTY && list.length > 0) cache.current = list.toArray();
      return cache.current;
    },
    () => EMPTY
  );
  const [text, setText] = useState('');
  const scroller = useRef<HTMLOListElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages.length]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const clean = text.trim().slice(0, 500);
    if (!clean) return;
    doc.transact(() => {
      list.push([{ id: crypto.randomUUID(), name: me, color, text: clean, at: Date.now() }]);
      if (list.length > MAX_MESSAGES) list.delete(0, list.length - MAX_MESSAGES);
    });
    setText('');
  }

  return (
    <section aria-label="Chatt" className="card flex h-full min-h-72 flex-col">
      <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Chatt</h2>
      <ol ref={scroller} aria-live="polite" className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3 text-sm">
        {messages.length === 0 && <li className="text-faint">Inga meddelanden ännu.</li>}
        {messages.map((m) => (
          <li key={m.id} className="animate-fade-in">
            <span className="font-semibold" style={{ color: m.color }}>{m.name}</span>{' '}
            <time className="text-[11px] text-faint" dateTime={new Date(m.at).toISOString()}>
              {new Date(m.at).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}
            </time>
            <p className="break-words text-text/90">{m.text}</p>
          </li>
        ))}
      </ol>
      {canWrite ? (
        <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
          <label htmlFor="chat-input" className="sr-only">Meddelande</label>
          <input id="chat-input" className="field-input py-2 text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder="Skriv något…" maxLength={500} autoComplete="off" />
          <button type="submit" className="btn btn-primary py-2">Skicka</button>
        </form>
      ) : (
        <p className="border-t border-line p-3 text-xs text-faint">Lyssnare kan läsa chatten men inte skriva.</p>
      )}
    </section>
  );
}
