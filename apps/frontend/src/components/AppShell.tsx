'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useRealtime } from '@/context/RealtimeContext';
import { initials } from '@/lib/fotos';
import { ChatPanel } from './ChatPanel';

interface AppShellProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  hideChatBubble?: boolean;
}

export function AppShell({
  children,
  requireAdmin = false,
  hideChatBubble = false,
}: AppShellProps) {
  const { user, loading, logout } = useAuth();
  const {
    unreadCount,
    notifications,
    chatOpen,
    setChatOpen,
    dismissNotification,
    onlineUsers,
  } = useRealtime();
  const pathname = usePathname();
  const router = useRouter();
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setChatOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setChatOpen]);

  if (loading || !user) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="kitchen-backdrop" aria-hidden="true" />
        <div className="glass-strong panel" role="status" aria-live="polite" style={{ zIndex: 2 }}>
          Cargando tu espacio de trabajo…
        </div>
      </div>
    );
  }

  if (requireAdmin && user.role !== 'ADMIN') {
    return (
      <div className="app-container">
        <div className="kitchen-backdrop" aria-hidden="true" />
        <main id="main-content" className="main-wrap" style={{ paddingTop: 64 }}>
          <div className="glass-strong panel" style={{ maxWidth: 520, margin: '0 auto' }}>
            <h1 className="h-modal">Acceso restringido</h1>
            <p className="meta" style={{ margin: '12px 0 20px' }}>
              Se requiere autorización de administración para acceder a esta sección.
            </p>
            <Link href="/dashboard" className="btn btn-primary">
              Volver al resumen
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const navItems = [
    { href: '/dashboard', label: 'Resumen' },
    { href: '/inventory', label: 'Refri' },
    { href: '/expiration', label: 'Caducidad' },
    { href: '/categories', label: 'Categorías' },
    { href: '/recipes', label: 'Recetas' },
    ...(user.role === 'ADMIN' ? [{ href: '/team', label: 'Equipo' }] : []),
    { href: '/chat', label: 'Chat' },
  ];

  return (
    <div className="app-container">
      <div className="kitchen-backdrop" aria-hidden="true" />

      <header className="topbar">
        <nav aria-label="Navegación principal" className="glass topbar-nav">
          <Link
            href="/dashboard"
            style={{ fontWeight: 800, padding: '6px 12px', fontSize: 14, color: 'var(--acento)' }}
          >
            FWF
          </Link>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-pill${pathname.startsWith(item.href) ? ' active' : ''}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="topbar-right">
          {/* Notification Bell */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="glass btn btn-pill"
              onClick={() => setBellOpen((o) => !o)}
              aria-expanded={bellOpen}
              aria-label={`Notificaciones en tiempo real (${notifications.length + unreadCount})`}
              style={{ minHeight: 42, padding: '0 14px' }}
            >
              🔔
              {(notifications.length > 0 || unreadCount > 0) && (
                <span className="badge badge-critical" style={{ padding: '2px 7px' }}>
                  {notifications.length + unreadCount > 9
                    ? '9+'
                    : notifications.length + unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div
                className="glass-strong panel"
                role="region"
                aria-label="Centro de avisos en tiempo real"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 50,
                  width: 320,
                  zIndex: 70,
                  padding: 16,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <strong style={{ fontSize: 14 }}>Avisos en vivo</strong>
                  <Link href="/chat" className="link" onClick={() => setBellOpen(false)}>
                    Ir al chat →
                  </Link>
                </div>
                {notifications.length === 0 ? (
                  <p className="meta">Sin avisos recientes de inventario o equipo.</p>
                ) : (
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 12,
                          background: 'rgba(255,255,255,0.85)',
                          fontSize: 13,
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <Link
                          href={n.href || '/inventory'}
                          onClick={() => setBellOpen(false)}
                          style={{ flex: 1 }}
                        >
                          {n.message}
                        </Link>
                        <button
                          type="button"
                          onClick={() => dismissNotification(n.id)}
                          aria-label="Descartar aviso"
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <Link
            href="/account"
            className="glass btn btn-pill"
            style={{ minHeight: 42, padding: '4px 14px 4px 6px' }}
          >
            <span className="avatar" aria-hidden="true">
              {initials(user.name)}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{user.name}</span>
          </Link>

          <button
            type="button"
            className="btn btn-secondary btn-pill"
            style={{ minHeight: 42 }}
            onClick={async () => {
              await logout();
              router.push('/login');
            }}
          >
            Salir
          </button>
        </div>
      </header>

      <main id="main-content" className="main-wrap" tabIndex={-1}>
        {children}
      </main>

      {/* Live RabbitMQ / WebSocket toast stack */}
      {notifications.length > 0 && (
        <div className="live-toast-stack" role="status" aria-live="polite">
          {notifications.slice(0, 2).map((n) => (
            <div
              key={n.id}
              className="glass-strong"
              style={{
                padding: '10px 14px',
                borderRadius: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 13,
              }}
            >
              <span>{n.message}</span>
              <button
                type="button"
                onClick={() => dismissNotification(n.id)}
                aria-label="Cerrar notificación"
                style={{ fontWeight: 700 }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Floating Chat Bubble */}
      {!hideChatBubble && (
        <>
          {chatOpen && (
            <div className="glass-strong chat-drawer" role="dialog" aria-label="Chat del equipo">
              <ChatPanel onClose={() => setChatOpen(false)} />
            </div>
          )}
          <button
            type="button"
            className="chat-fab"
            onClick={() => setChatOpen(!chatOpen)}
            aria-expanded={chatOpen}
            aria-label={`Abrir chat del equipo (${onlineUsers.length} conectados)`}
          >
            <span>💬 Chat</span>
            {unreadCount > 0 && (
              <span
                style={{
                  background: '#fff',
                  color: 'var(--acento)',
                  borderRadius: 999,
                  padding: '2px 8px',
                  fontSize: 12,
                }}
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </>
      )}
    </div>
  );
}
