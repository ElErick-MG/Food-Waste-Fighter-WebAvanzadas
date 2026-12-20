'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ProductPhoto } from '@/components/ProductPhoto';
import { apiFetch } from '@/lib/api';

const Fridge3DCanvas = dynamic(() => import('@/components/Fridge3DCanvas'), {
  ssr: false,
  loading: () => <div className="meta" style={{ textAlign: 'center', padding: 48 }}>Cargando refri 3D…</div>,
});

interface OverviewResponse {
  user: {
    id: string;
    name: string;
    email: string;
    role: 'ADMIN' | 'EMPLOYEE';
    companyId: string;
    companyName: string;
  };
  inventory: {
    metrics: { total: number; soon: number; expired: number; low: number };
    alerts: Array<{
      id: string;
      name: string;
      quantity: string;
      unit: string;
      lowStock: boolean;
      expiresDisplay: string;
      imageUrl: string | null;
      category: { name: string; color: string | null } | null;
      expiration: { code: string; label: string; days: number };
    }>;
    suggested: Array<{
      id: string;
      name: string;
      description: string;
      matches: string[];
    }>;
    todayDisplay: string;
    businessTimezone: string;
  };
  team: {
    totalMembers: number;
    adminsCount: number;
    employeesCount: number;
  };
  chat: {
    onlineCount: number;
    recentMessages: Array<{
      id: string;
      content: string;
      sender: { id: string; name: string };
    }>;
  };
  degradedServices: string[];
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<OverviewResponse>('/api/dashboard/overview');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell>
      {loading && (
        <div className="glass-strong panel" role="status">
          Cargando resumen compuesto desde los microservicios…
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          {error}{' '}
          <button type="button" className="link" onClick={() => void load()}>
            Reintentar
          </button>
        </div>
      )}

      {data && (
        <>
          {data.degradedServices.length > 0 && (
            <div className="alert alert-warn" role="status">
              Modo degradado activo (Circuit Breaker): algunos datos de{' '}
              <strong>{data.degradedServices.join(', ')}</strong> no están disponibles
              temporalmente.
            </div>
          )}

          <div className="dashboard-grid">
            {/* Left column: greeting + KPIs + team/chat composition metrics */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="glass panel" aria-labelledby="dash-title">
                <p className="eyebrow">{data.user.companyName}</p>
                <h1 id="dash-title" className="h-display" style={{ margin: '8px 0 6px' }}>
                  ¡Hola, {data.user.name}!
                </h1>
                <p className="meta">
                  Resumen de inventario · {data.team.totalMembers} integrante
                  {data.team.totalMembers === 1 ? '' : 's'} · {data.chat.onlineCount} en línea
                </p>

                <div className="kpi-grid" style={{ marginTop: 18 }}>
                  {[
                    {
                      key: 'total',
                      label: 'Alimentos registrados',
                      value: data.inventory.metrics.total,
                      href: '/inventory',
                      danger: false,
                    },
                    {
                      key: 'soon',
                      label: 'Próximos a caducar (0–5 días)',
                      value: data.inventory.metrics.soon,
                      href: '/expiration?status=soon',
                      danger: false,
                    },
                    {
                      key: 'expired',
                      label: 'Productos caducados',
                      value: data.inventory.metrics.expired,
                      href: '/expiration?status=expired',
                      danger: data.inventory.metrics.expired > 0,
                    },
                    {
                      key: 'low',
                      label: 'Stock bajo',
                      value: data.inventory.metrics.low,
                      href: '/inventory?status=low',
                      danger: data.inventory.metrics.low > 0,
                    },
                  ].map((kpi) => (
                    <Link
                      key={kpi.key}
                      href={kpi.href}
                      className={`kpi-card${kpi.danger ? ' alert-ring' : ''}`}
                    >
                      <span className="meta" style={{ fontWeight: 600 }}>
                        {kpi.label}
                      </span>
                      <span className="kpi-num" data-metric={kpi.key}>
                        {kpi.value}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>

              {/* Recent chat preview from composed chat-service */}
              <section className="glass panel" aria-labelledby="chat-preview-h">
                <header
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <h2 id="chat-preview-h" className="h-card">
                    Actividad del equipo ({data.chat.onlineCount} en línea)
                  </h2>
                  <Link href="/chat" className="link">
                    Abrir chat →
                  </Link>
                </header>
                {data.chat.recentMessages.length === 0 ? (
                  <p className="meta">Aún no hay mensajes recientes en la sala General.</p>
                ) : (
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {data.chat.recentMessages.slice(-3).map((m) => (
                      <li
                        key={m.id}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 12,
                          background: 'rgba(255,255,255,0.75)',
                          fontSize: 13,
                        }}
                      >
                        <strong>{m.sender.name}: </strong>
                        <span>{m.content}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Center column: 3D Fridge closed in kitchen niche */}
            <section
              className="glass panel"
              aria-label="Acceso rápido a la refrigeradora"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
                minHeight: 460,
              }}
            >
              <div style={{ width: '100%', height: 370 }}>
                <Fridge3DCanvas
                  doorsOpen={false}
                  warmLight
                  onActivate={() => router.push('/inventory')}
                  ariaLabel="Abrir mi refrigeradora interactiva"
                />
              </div>
              <Link href="/inventory" className="btn btn-primary btn-lg btn-pill" style={{ width: '100%' }}>
                Abrir mi refri
              </Link>
            </section>

            {/* Right column: expiration alerts + suggested recipes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="glass panel" aria-labelledby="alerts-h">
                <header
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <h2 id="alerts-h" className="h-card">
                    Alertas de caducidad
                  </h2>
                  <Link href="/expiration" className="link">
                    Ver todos →
                  </Link>
                </header>

                {data.inventory.alerts.length === 0 ? (
                  <div>
                    <p className="meta" style={{ marginBottom: 8 }}>
                      <strong>¡Tu inventario está vacío!</strong>
                    </p>
                    <Link href="/inventory/new" className="link">
                      Añade tu primer producto →
                    </Link>
                  </div>
                ) : (
                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {data.inventory.alerts.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/inventory#producto-${item.id}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            padding: 10,
                            borderRadius: 14,
                            background: 'rgba(255,255,255,0.78)',
                            border: '1px solid rgba(255,255,255,0.8)',
                          }}
                        >
                          <ProductPhoto
                            name={item.name}
                            imageUrl={item.imageUrl}
                            categoryColor={item.category?.color}
                            size={46}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ display: 'block', fontSize: 14 }}>{item.name}</strong>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                              <span className={`badge badge-${item.expiration.code}`}>
                                {item.expiration.label} · {item.expiresDisplay}
                              </span>
                              {item.lowStock && <span className="badge badge-low">Stock bajo</span>}
                            </div>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                <p className="meta" style={{ marginTop: 12, fontSize: 12 }}>
                  Fechas del negocio: {data.inventory.todayDisplay} ({data.inventory.businessTimezone}).
                </p>
              </section>

              <section className="glass panel" aria-labelledby="recipes-h">
                <header
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <h2 id="recipes-h" className="h-card">
                    Recetas sugeridas
                  </h2>
                  <Link href="/recipes" className="link">
                    Ver recetas →
                  </Link>
                </header>

                {data.inventory.suggested.length === 0 ? (
                  <p className="meta">
                    No hay recetas que coincidan con productos próximos a caducar con stock
                    disponible.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {data.inventory.suggested.map((recipe) => (
                      <article
                        key={recipe.id}
                        style={{
                          padding: 12,
                          borderRadius: 14,
                          background: 'rgba(255,255,255,0.78)',
                        }}
                      >
                        <h3 style={{ fontSize: 15, fontWeight: 700 }}>{recipe.name}</h3>
                        <p className="meta" style={{ fontSize: 12, color: 'var(--acento)', fontWeight: 600 }}>
                          Coincide con: {recipe.matches.join(', ')}
                        </p>
                        <p className="meta" style={{ margin: '4px 0 8px' }}>
                          {recipe.description}
                        </p>
                        <Link href={`/recipes/${recipe.id}`} className="link">
                          Ver receta completa →
                        </Link>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
