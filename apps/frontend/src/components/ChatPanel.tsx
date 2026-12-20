'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRealtime } from '@/context/RealtimeContext';

interface ChatPanelProps {
  fullPage?: boolean;
  onClose?: () => void;
}

export function ChatPanel({ fullPage = false, onClose }: ChatPanelProps) {
  const { user } = useAuth();
  const {
    connected,
    statusText,
    messages,
    hasMore,
    onlineUsers,
    sendMessage,
    loadOlderMessages,
  } = useRealtime();

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected || sending) return;
    if (!draft.trim()) {
      setError('Escribe un mensaje.');
      return;
    }
    setSending(true);
    setError(null);
    const res = await sendMessage(draft);
    setSending(false);
    if (!res.ok) {
      setError(res.message || 'No se pudo enviar el mensaje.');
      return;
    }
    setDraft('');
  };

  return (
    <section
      aria-label="Chat del equipo"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: fullPage ? 520 : 420,
      }}
    >
      <header
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--borde)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <h2 className="h-card">Sala General</h2>
          <p className="meta" role="status" aria-live="polite">
            <span
              className="color-dot"
              style={{
                background: connected ? '#11803E' : '#E09B2D',
                marginRight: 6,
                verticalAlign: 'middle',
              }}
            />
            {statusText} · {onlineUsers.length} conectado{onlineUsers.length === 1 ? '' : 's'}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            aria-label="Cerrar ventana de chat"
            style={{ minHeight: 36, padding: '0 12px' }}
          >
            ✕
          </button>
        )}
      </header>

      {onlineUsers.length > 0 && (
        <div
          style={{
            padding: '8px 18px',
            borderBottom: '1px solid var(--borde)',
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            background: 'rgba(255,255,255,0.45)',
          }}
        >
          <span className="meta" style={{ fontWeight: 600 }}>
            En línea:
          </span>
          {onlineUsers.map((u) => (
            <span key={u.id} className="badge badge-normal">
              {u.name}
            </span>
          ))}
        </div>
      )}

      {hasMore && (
        <div style={{ padding: '8px 18px', textAlign: 'center' }}>
          <button
            type="button"
            className="link"
            onClick={() => void loadOlderMessages()}
            disabled={!connected}
          >
            Cargar mensajes anteriores
          </button>
        </div>
      )}

      <ul
        ref={listRef}
        style={{
          listStyle: 'none',
          flex: 1,
          overflowY: 'auto',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {messages.length === 0 ? (
          <li className="meta" style={{ textAlign: 'center', marginTop: 24 }}>
            Aún no hay mensajes en la sala General. ¡Saluda a tu equipo!
          </li>
        ) : (
          messages.map((msg) => {
            const mine = msg.sender.id === user?.id;
            return (
              <li
                key={msg.id}
                style={{
                  alignSelf: mine ? 'flex-end' : 'flex-start',
                  maxWidth: '82%',
                  padding: '10px 14px',
                  borderRadius: 16,
                  background: mine ? 'var(--acento)' : 'rgba(255,255,255,0.9)',
                  color: mine ? '#fff' : 'var(--tinta)',
                  border: mine ? 'none' : '1px solid var(--borde)',
                  boxShadow: 'var(--e1)',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    opacity: mine ? 0.9 : 0.72,
                    marginBottom: 4,
                  }}
                >
                  {msg.sender.name} ·{' '}
                  <time dateTime={msg.createdAt}>
                    {new Date(msg.createdAt).toLocaleTimeString('es', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>
                <p style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 14 }}>
                  {msg.content}
                </p>
              </li>
            );
          })
        )}
      </ul>

      <form
        onSubmit={handleSubmit}
        style={{
          padding: '12px 16px',
          borderTop: '1px solid var(--borde)',
          background: 'rgba(255,255,255,0.75)',
        }}
      >
        {error && (
          <p role="alert" style={{ color: 'var(--peligro)', fontSize: 12, marginBottom: 8 }}>
            {error}
          </p>
        )}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <label htmlFor="chat-input" className="sr-only">
            Escribe un mensaje
          </label>
          <textarea
            id="chat-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
            placeholder="Escribe un mensaje para tu equipo..."
            maxLength={2000}
            rows={2}
            disabled={!connected || sending}
            style={{
              flex: 1,
              borderRadius: 14,
              border: '1px solid var(--borde)',
              padding: '10px 12px',
              background: '#fff',
              resize: 'none',
              fontSize: 14,
            }}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!connected || sending || !draft.trim()}
          >
            {sending ? '...' : 'Enviar'}
          </button>
        </div>
        <div className="meta" style={{ fontSize: 11, marginTop: 4, textAlign: 'right' }}>
          {draft.length}/2000
        </div>
      </form>
    </section>
  );
}
