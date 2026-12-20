'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

export default function RecipesPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    void apiFetch('/api/recipes', { query: { page } })
      .then((res) => setData(res))
      .catch((err: any) => setError(err?.message || 'No se pudieron cargar las recetas.'))
      .finally(() => setLoading(false));
  }, [page]);

  return (
    <AppShell>
      <div className="glass-strong panel" style={{ maxWidth: 880, margin: '0 auto' }}>
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div>
            <p className="eyebrow">Aprovechamiento</p>
            <h1 className="h-modal">Recetas de tu empresa</h1>
          </div>
          {user?.role === 'ADMIN' && (
            <Link href="/recipes/new" className="btn btn-primary btn-pill">
              + Nueva receta
            </Link>
          )}
        </header>

        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}
        {loading && <p className="meta">Cargando catálogo de recetas…</p>}

        {!loading && data && (
          <>
            {data.recipes.length === 0 ? (
              <p className="meta">Aún no hay recetas registradas.</p>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                  gap: 14,
                }}
              >
                {data.recipes.map((r: any) => (
                  <article
                    key={r.id}
                    style={{
                      padding: 16,
                      borderRadius: 16,
                      background: 'rgba(255,255,255,0.85)',
                      border: '1px solid var(--borde)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <h2 className="h-card">{r.name}</h2>
                      <p className="meta" style={{ marginTop: 6 }}>
                        {r.description}
                      </p>
                    </div>
                    <Link href={`/recipes/${r.id}`} className="link">
                      Ver ingredientes y preparación →
                    </Link>
                  </article>
                ))}
              </div>
            )}

            <div
              style={{
                marginTop: 18,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="meta">
                Página {data.pagination.page} de {data.pagination.pages}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={page >= data.pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente →
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
