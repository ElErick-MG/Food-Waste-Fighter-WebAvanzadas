'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { WS_BASE_URL } from '@/lib/api';
import { useAuth } from './AuthContext';

export interface ChatMessageItem {
  id: string;
  roomId: string;
  content: string;
  createdAt: string;
  sender: { id: string; name: string };
}

export interface OnlineUser {
  id: string;
  name: string;
}

export interface LiveNotification {
  id: string;
  kind: 'inventory' | 'expiring' | 'category' | 'recipe' | 'team';
  message: string;
  href?: string;
  createdAt: string;
}

interface RealtimeContextValue {
  connected: boolean;
  statusText: string;
  roomId: string | null;
  messages: ChatMessageItem[];
  hasMore: boolean;
  onlineUsers: OnlineUser[];
  unreadCount: number;
  notifications: LiveNotification[];
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  sendMessage: (content: string) => Promise<{ ok: boolean; message?: string }>;
  loadOlderMessages: () => Promise<void>;
  markAllRead: () => void;
  dismissNotification: (id: string) => void;
}

const RealtimeContext = createContext<RealtimeContextValue | undefined>(undefined);

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const chatOpenRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [statusText, setStatusText] = useState('Desconectado');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<LiveNotification[]>([]);
  const [chatOpen, setChatOpenState] = useState(false);

  const setChatOpen = useCallback((open: boolean) => {
    chatOpenRef.current = open;
    setChatOpenState(open);
    if (open) setUnreadCount(0);
  }, []);

  const markAllRead = useCallback(() => {
    setUnreadCount(0);
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const pushNotification = useCallback((item: Omit<LiveNotification, 'id' | 'createdAt'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setNotifications((prev) => [
      { ...item, id, createdAt: new Date().toISOString() },
      ...prev.slice(0, 7),
    ]);
  }, []);

  const mergeMessages = useCallback((incoming: ChatMessageItem[]) => {
    setMessages((prev) => {
      const map = new Map<string, ChatMessageItem>();
      for (const m of prev) map.set(m.id, m);
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      );
    });
  }, []);

  useEffect(() => {
    if (!user || !token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      setRoomId(null);
      setMessages([]);
      setOnlineUsers([]);
      setUnreadCount(0);
      setStatusText('Desconectado');
      return;
    }

    const socket = io(WS_BASE_URL, {
      auth: { token },
      reconnectionAttempts: 5,
      transports: ['polling', 'websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setStatusText('Conectado. Sincronizando conversación…');
    });

    socket.on('chat:ready', (data: { roomId: string; userId: string }) => {
      setRoomId(data.roomId);
      setConnected(true);
      setStatusText('Conectado al chat del equipo');

      socket.timeout(10_000).emit('chat:history', { roomId: data.roomId }, (err: any, res: any) => {
        if (!err && res?.ok) {
          setMessages(res.messages || []);
          setHasMore(Boolean(res.hasMore));
        }
      });
    });

    socket.on('chat:message', (msg: ChatMessageItem) => {
      mergeMessages([msg]);
      if (msg.sender.id !== user.id && !chatOpenRef.current) {
        setUnreadCount((c) => c + 1);
      }
    });

    socket.on('chat:presence', (data: { users: OnlineUser[] }) => {
      setOnlineUsers(data.users || []);
    });

    socket.on('inventory:changed', (evt: any) => {
      const actionMap: Record<string, string> = {
        created: 'registrado',
        updated: 'actualizado',
        deleted: 'eliminado',
      };
      const label = actionMap[evt.action] || 'modificado';
      const suffix = evt.nearExpiry
        ? ' Atención: próximo a caducar.'
        : evt.expiration === 'expired'
          ? ' Atención: caducado.'
          : '';
      pushNotification({
        kind: 'inventory',
        message: `Inventario ${label}${evt.name ? `: ${evt.name}` : '.'}${suffix}`,
        href: '/inventory',
      });
    });

    socket.on('inventory:expiring_soon', (evt: any) => {
      pushNotification({
        kind: 'expiring',
        message: `Alerta de caducidad: ${evt.name} (${evt.label || 'próximo a caducar'})`,
        href: '/expiration',
      });
    });

    socket.on('category:updated', (evt: any) => {
      pushNotification({
        kind: 'category',
        message: `Categoría actualizada: ${evt.name || ''}`,
        href: '/categories',
      });
    });

    socket.on('recipe:created', (evt: any) => {
      pushNotification({
        kind: 'recipe',
        message: `Nueva receta disponible: ${evt.name || ''}`,
        href: '/recipes',
      });
    });

    socket.on('team:notification', (evt: any) => {
      pushNotification({
        kind: 'team',
        message: evt.message || 'Nuevo integrante en el equipo.',
        href: '/team',
      });
    });

    socket.on('disconnect', (reason) => {
      setConnected(false);
      setOnlineUsers([]);
      setStatusText(
        reason === 'io server disconnect'
          ? 'Sesión finalizada. Inicia sesión de nuevo.'
          : 'Sin conexión. Intentando reconectar…',
      );
    });

    socket.on('connect_error', (err) => {
      setConnected(false);
      setStatusText(
        err.message === 'AUTH_REQUIRED'
          ? 'La sesión caducó. Inicia sesión de nuevo.'
          : 'No se pudo conectar al chat en tiempo real.',
      );
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, token, mergeMessages, pushNotification]);

  const sendMessage = useCallback(
    async (content: string): Promise<{ ok: boolean; message?: string }> => {
      const socket = socketRef.current;
      if (!socket || !connected || !roomId) {
        return { ok: false, message: 'El chat no está conectado.' };
      }
      const trimmed = content.trim();
      if (!trimmed) return { ok: false, message: 'Escribe un mensaje.' };
      if (trimmed.length > 2000) {
        return { ok: false, message: 'El mensaje admite hasta 2000 caracteres.' };
      }

      return new Promise((resolve) => {
        socket
          .timeout(10_000)
          .emit('chat:send', { roomId, content: trimmed }, (err: any, res: any) => {
            if (err || !res?.ok) {
              resolve({
                ok: false,
                message:
                  res?.message ||
                  'No se confirmó el envío. Revisa el historial antes de volver a enviar.',
              });
              return;
            }
            if (res.message) mergeMessages([res.message]);
            resolve({ ok: true });
          });
      });
    },
    [connected, roomId, mergeMessages],
  );

  const loadOlderMessages = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket || !connected || !roomId || !messages.length) return;
    const before = messages[0].id;
    await new Promise<void>((resolve) => {
      socket
        .timeout(10_000)
        .emit('chat:history', { roomId, before }, (err: any, res: any) => {
          if (!err && res?.ok) {
            mergeMessages(res.messages || []);
            setHasMore(Boolean(res.hasMore));
          }
          resolve();
        });
    });
  }, [connected, roomId, messages, mergeMessages]);

  return (
    <RealtimeContext.Provider
      value={{
        connected,
        statusText,
        roomId,
        messages,
        hasMore,
        onlineUsers,
        unreadCount,
        notifications,
        chatOpen,
        setChatOpen,
        sendMessage,
        loadOlderMessages,
        markAllRead,
        dismissNotification,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime debe usarse dentro de RealtimeProvider');
  return ctx;
}
