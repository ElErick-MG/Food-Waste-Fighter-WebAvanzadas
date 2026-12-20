'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

interface IngredientRow {
  name: string;
  quantity: string;
  unit: string;
}

export default function NewRecipePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [preparation, setPreparation] = useState('');
  const [ingredients, setIngredients] = useState<IngredientRow[]>([
    { name: '', quantity: '0.500', unit: 'kg' },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const updateRow = (idx: number, key: keyof IngredientRow, val: string) => {
    setIngredients((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: val } : row)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = ingredients
      .map((i) => ({ name: i.name.trim(), quantity: i.quantity.trim(), unit: i.unit.trim() }))
      .filter((i) => i.name);

    if (cleaned.length < 1 || cleaned.length > 20) {
      setError('Añade entre 1 y 20 ingredientes válidos.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ recipe: { id: string } }>('/api/recipes', {
        method: 'POST',
        body: {
          name: name.trim(),
          description: description.trim(),
          preparation: preparation.trim(),
          ingredients: cleaned,
        },
      });
      router.push(`/recipes/${res.recipe.id}`);
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar la receta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell requireAdmin>
      <div className="glass-strong panel" style={{ maxWidth: 680, margin: '0 auto' }}>
        <p className="eyebrow">Administración</p>
        <h1 className="h-modal" style={{ margin: '6px 0 16px' }}>
          Agregar nueva receta
        </h1>

        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="r-name">Nombre de la receta</label>
            <input
              id="r-name"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Crema de zanahoria"
            />
          </div>

          <div className="field">
            <label htmlFor="r-desc">Descripción</label>
            <input
              id="r-desc"
              required
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ideal para aprovechar vegetales próximos a caducar"
            />
          </div>

          <div className="field">
            <label htmlFor="r-prep">Pasos de preparación</label>
            <textarea
              id="r-prep"
              required
              maxLength={3000}
              rows={4}
              value={preparation}
              onChange={(e) => setPreparation(e.target.value)}
              placeholder="1. Lavar y cortar los vegetales..."
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <strong style={{ fontSize: 13 }}>Ingredientes (1 a 20)</strong>
              {ingredients.length < 20 && (
                <button
                  type="button"
                  className="link"
                  onClick={() =>
                    setIngredients((prev) => [...prev, { name: '', quantity: '1', unit: 'unidad' }])
                  }
                >
                  + Añadir ingrediente
                </button>
              )}
            </div>

            {ingredients.map((row, idx) => (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2fr 1fr 1fr auto',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <input
                  aria-label={`Ingrediente ${idx + 1}`}
                  placeholder="Ingrediente"
                  required
                  value={row.name}
                  onChange={(e) => updateRow(idx, 'name', e.target.value)}
                  style={{
                    minHeight: 42,
                    borderRadius: 12,
                    border: '1px solid var(--borde)',
                    padding: '0 10px',
                    background: '#fff',
                  }}
                />
                <input
                  aria-label={`Cantidad ${idx + 1}`}
                  placeholder="0.500"
                  required
                  value={row.quantity}
                  onChange={(e) => updateRow(idx, 'quantity', e.target.value)}
                  style={{
                    minHeight: 42,
                    borderRadius: 12,
                    border: '1px solid var(--borde)',
                    padding: '0 10px',
                    background: '#fff',
                  }}
                />
                <input
                  aria-label={`Unidad ${idx + 1}`}
                  placeholder="kg"
                  required
                  value={row.unit}
                  onChange={(e) => updateRow(idx, 'unit', e.target.value)}
                  style={{
                    minHeight: 42,
                    borderRadius: 12,
                    border: '1px solid var(--borde)',
                    padding: '0 10px',
                    background: '#fff',
                  }}
                />
                {ingredients.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label="Quitar ingrediente"
                    onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ minHeight: 42, padding: '0 12px' }}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <Link href="/recipes" className="btn btn-secondary">
              Cancelar
            </Link>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? 'Guardando…' : 'Guardar receta'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
