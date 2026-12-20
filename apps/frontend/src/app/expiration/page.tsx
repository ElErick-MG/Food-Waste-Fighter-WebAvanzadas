'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

function ExpirationInner() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/expiration', { query: { q, status, page } });
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el listado de caducidad.');
    } finally {
      setLoading(false);
    }
  }, [q, status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="glass-strong panel" aria-labelledby="exp-title">
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <p className="eyebrow">Control de caducidad</p>
          <h1 id="exp-title" className="h-modal">
            Semáforo de vencimientos
          </h1>
          {data && (
            <p className="meta">
              Fecha del negocio: {data.today} ({data.businessTimezone})
            </p>
          )}
        </div>
        <Link href="/inventory" className="btn btn-secondary">
          ← Abrir la refri
        </Link>
      </header>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {[
          ['', 'Todos'],
          ['expired', 'Caducados'],
          ['critical', 'Críticos (0–2d)'],
          ['warning', 'Advertencia (3–5d)'],
          ['soon', 'Próximos (0–5d)'],
          ['normal', 'Normal (6+d)'],
          ['low', 'Stock bajo'],
        ].map(([val, label]) => (
          <button
            key={val || 'all'}
            type="button"
            className="chip"
            aria-pressed={status === val}
            onClick={() => {
              setStatus(val);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          void load();
        }}
        style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}
      >
        <label htmlFor="exp-q" className="sr-only">
          Buscar alimento
        </label>
        <input
          id="exp-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por nombre o categoría…"
          style={{
            flex: 1,
            minWidth: 220,
            minHeight: 44,
            borderRadius: 14,
            border: '1px solid var(--borde)',
            padding: '0 14px',
            background: '#fff',
          }}
        />
        <button type="submit" className="btn btn-ink">
          Filtrar
        </button>
      </form>

      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      {loading && <p className="meta">Consultando fechas de caducidad…</p>}

      {!loading && data && (
        <>
          {data.items.length === 0 ? (
            <p className="meta">No hay productos con ese criterio de caducidad.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th>Caducidad</th>
                    <th>Cantidad</th>
                    <th>Estado</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item: any) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                      </td>
                      <td>{item.category?.name}</td>
                      <td>{item.expiresDisplay}</td>
                      <td>
                        {item.quantity} {item.unit}
                      </td>
                      <td>
                        <span className={`badge badge-${item.expiration.code}`}>
                          {item.expiration.label}
                        </span>{' '}
                        {item.lowStock && <span className="badge badge-low">Stock bajo</span>}
                      </td>
                      <td>
                        <Link href={`/inventory/${item.id}`} className="link">
                          Ver ficha →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div
            style={{
              marginTop: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span className="meta">
              Página {data.pagination.page} de {data.pagination.pages} ({data.pagination.total}{' '}
              productos)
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
    </section>
  );
}

export default function ExpirationPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="glass-strong panel">Cargando caducidad…</div>}>
        <ExpirationInner />
      </Suspense>
    </AppShell>
  );
}
