'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ProductPhoto } from '@/components/ProductPhoto';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

export default function InventoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [item, setItem] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    void apiFetch<{ item: any }>(`/api/inventory/${id}`)
      .then((res) => setItem(res.item))
      .catch((err: any) => setError(err?.message || 'No se encontró el producto.'));
  }, [id]);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await apiFetch(`/api/inventory/${id}`, { method: 'DELETE', body: { confirm: 'yes' } });
      router.push('/inventory');
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar.');
    }
  };

  return (
    <AppShell>
      <div className="glass-strong panel" style={{ maxWidth: 640, margin: '0 auto' }}>
        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}
        {!item && !error && <p className="meta">Cargando ficha del producto…</p>}
        {item && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
              <ProductPhoto
                name={item.name}
                imageUrl={item.imageUrl}
                categoryColor={item.category?.color}
                size={84}
              />
              <div>
                <p className="eyebrow">{item.category?.name}</p>
                <h1 className="h-modal">{item.name}</h1>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <span className={`badge badge-${item.expiration.code}`}>
                    {item.expiration.label}
                  </span>
                  {item.lowStock && <span className="badge badge-low">Stock bajo</span>}
                </div>
              </div>
            </div>

            <dl
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 14,
                padding: 16,
                borderRadius: 16,
                background: 'rgba(255,255,255,0.75)',
                marginBottom: 20,
              }}
            >
              <div>
                <dt className="meta">Cantidad actual</dt>
                <dd style={{ fontSize: 18, fontWeight: 700 }}>
                  {item.quantity} {item.unit}
                </dd>
              </div>
              <div>
                <dt className="meta">Stock mínimo</dt>
                <dd style={{ fontSize: 18, fontWeight: 700 }}>
                  {item.minimumStock} {item.unit}
                </dd>
              </div>
              <div>
                <dt className="meta">Fecha de ingreso</dt>
                <dd style={{ fontWeight: 600 }}>{item.receivedDate}</dd>
              </div>
              <div>
                <dt className="meta">Fecha de caducidad</dt>
                <dd style={{ fontWeight: 600 }}>{item.expiresDisplay}</dd>
              </div>
            </dl>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Link href={`/inventory/${item.id}/edit`} className="btn btn-primary">
                Editar producto
              </Link>
              <Link href="/inventory" className="btn btn-secondary">
                ← Volver a la refri
              </Link>
            </div>

            {user?.role === 'ADMIN' && (
              <div
                style={{
                  marginTop: 24,
                  paddingTop: 18,
                  borderTop: '1px solid var(--borde)',
                }}
              >
                <p className="meta" style={{ marginBottom: 8 }}>
                  Zona de administración: eliminar este producto requiere confirmación explícita.
                </p>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <input
                    type="checkbox"
                    checked={confirmDelete}
                    onChange={(e) => setConfirmDelete(e.target.checked)}
                  />
                  <span style={{ fontSize: 14 }}>Confirmo que deseo eliminar este producto.</span>
                </label>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={!confirmDelete}
                  onClick={() => void handleDelete()}
                >
                  Eliminar producto
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
