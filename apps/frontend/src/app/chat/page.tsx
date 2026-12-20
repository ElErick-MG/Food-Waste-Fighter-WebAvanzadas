'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { ChatPanel } from '@/components/ChatPanel';
import { useRealtime } from '@/context/RealtimeContext';

export default function ChatPage() {
  const { markAllRead } = useRealtime();

  useEffect(() => {
    markAllRead();
  }, [markAllRead]);

  return (
    <AppShell hideChatBubble>
      <div style={{ maxWidth: 880, margin: '0 auto' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h1 className="h-modal" style={{ color: '#fff', textShadow: '0 2px 12px rgba(0,0,0,0.4)' }}>
            Chat del equipo
          </h1>
          <Link href="/dashboard" className="btn btn-secondary btn-pill">
            ← Volver al resumen
          </Link>
        </div>

        <div className="glass-strong" style={{ borderRadius: 24, overflow: 'hidden', height: '72vh' }}>
          <ChatPanel fullPage />
        </div>
      </div>
    </AppShell>
  );
}
