'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function RecipeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch(`/api/recipes/${id}`)
      .then((res) => setData(res))
      .catch((err: any) => setError(err?.message || 'Receta no encontrada.'));
  }, [id]);

  return (
    <AppShell>
      <div className="glass-strong panel" style={{ maxWidth: 720, margin: '0 auto' }}>
        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}
        {!data && !error && <p className="meta">Cargando receta…</p>}
        {data && (
          <>
            <p className="eyebrow">Receta de aprovechamiento</p>
            <h1 className="h-modal" style={{ margin: '6px 0 8px' }}>
              {data.recipe.name}
            </h1>
            <p className="meta" style={{ marginBottom: 20 }}>
              {data.recipe.description}
            </p>

            <h2 className="h-card" style={{ marginBottom: 10 }}>
              Ingredientes y disponibilidad en inventario
            </h2>
            <ul
              style={{
                listStyle: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                marginBottom: 22,
              }}
            >
              {data.ingredients.map((ing: any) => (
                <li
                  key={ing.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.8)',
                    border: '1px solid var(--borde)',
                  }}
                >
                  <span>
                    <strong>{ing.name}</strong> — {ing.quantity} {ing.unit}
                  </span>
                  <span className={`badge ${ing.available ? 'badge-admin' : 'badge-normal'}`}>
                    {ing.available ? 'Disponible en refri' : 'Sin stock vigente'}
                  </span>
                </li>
              ))}
            </ul>

            <h2 className="h-card" style={{ marginBottom: 8 }}>
              Preparación
            </h2>
            <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, marginBottom: 22 }}>
              {data.recipe.preparation}
            </p>

            <Link href="/recipes" className="link">
              ← Volver a recetas
            </Link>
          </>
        )}
      </div>
    </AppShell>
  );
}
