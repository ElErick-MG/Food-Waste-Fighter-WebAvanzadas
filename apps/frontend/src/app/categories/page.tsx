'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { CATEGORY_PALETTE } from '@/lib/fotos';
import { useAuth } from '@/context/AuthContext';

interface CategoryItem {
  id: string;
  name: string;
  color: string | null;
  itemsCount: number;
}

export default function CategoriesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState(CATEGORY_PALETTE[0].hex);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        categories: CategoryItem[];
        nextColor: string;
      }>('/api/categories');
      setCategories(res.categories);
      setColor(res.nextColor || CATEGORY_PALETTE[0].hex);
    } catch (err: any) {
      setError(err?.message || 'No se pudieron cargar las categorías.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/categories', {
        method: 'POST',
        body: { name: name.trim(), color },
      });
      setName('');
      setNotice(res.message);
      await load();
    } catch (err: any) {
      setError(err?.message || 'No se pudo crear la categoría.');
    }
  };

  const handleUpdate = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ message: string }>(`/api/categories/${id}`, {
        method: 'PATCH',
        body: { name: editName.trim(), color: editColor },
      });
      setEditingId(null);
      setNotice(res.message);
      await load();
    } catch (err: any) {
      setError(err?.message || 'No se pudo actualizar la categoría.');
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    if (!window.confirm(`¿Confirmas eliminar la categoría "${cat.name}"?`)) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ message: string }>(`/api/categories/${cat.id}`, {
        method: 'DELETE',
        body: { confirm: 'yes' },
      });
      setNotice(res.message);
      await load();
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar la categoría.');
    }
  };

  return (
    <AppShell>
      <div className="glass-strong panel" style={{ maxWidth: 760, margin: '0 auto' }}>
        <p className="eyebrow">Estantes de tu refri</p>
        <h1 className="h-modal" style={{ margin: '6px 0 6px' }}>
          Categorías
        </h1>
        <p className="meta" style={{ marginBottom: 18 }}>
          {isAdmin
            ? 'Cada categoría representa un estante en tu refri con su propio color.'
            : 'Cada categoría es un estante de tu refri. Solo administración puede editarlas.'}
        </p>

        {notice && (
          <div role="status" className="alert alert-success">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}
        {loading && <p className="meta">Cargando categorías…</p>}

        {!loading && categories.length === 0 && (
          <p className="meta" style={{ marginBottom: 16 }}>
            No hay categorías registradas todavía.
          </p>
        )}

        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {categories.map((cat) => (
            <li
              key={cat.id}
              style={{
                padding: 14,
                borderRadius: 16,
                background: 'rgba(255,255,255,0.82)',
                border: '1px solid var(--borde)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    className="color-dot"
                    style={{ width: 14, height: 14, background: cat.color || '#4A7FD6' }}
                  />
                  <div>
                    <strong>{cat.name}</strong>
                    <p className="meta" style={{ fontSize: 12 }}>
                      {cat.itemsCount} {cat.itemsCount === 1 ? 'producto' : 'productos'}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 12 }}>
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setEditingId(editingId === cat.id ? null : cat.id);
                        setEditName(cat.name);
                        setEditColor(cat.color || CATEGORY_PALETTE[0].hex);
                      }}
                    >
                      {editingId === cat.id ? 'Cancelar' : 'Editar'}
                    </button>
                    <button
                      type="button"
                      className="link-danger"
                      onClick={() => void handleDelete(cat)}
                    >
                      Eliminar
                    </button>
                  </div>
                )}
              </div>

              {isAdmin && editingId === cat.id && (
                <form
                  onSubmit={(e) => void handleUpdate(e, cat.id)}
                  style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--borde)' }}
                >
                  <div className="field">
                    <label htmlFor={`edit-name-${cat.id}`}>Nombre</label>
                    <input
                      id={`edit-name-${cat.id}`}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                      minLength={2}
                      maxLength={80}
                    />
                  </div>
                  <div className="field">
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                      Color del estante
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {CATEGORY_PALETTE.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          className="chip"
                          aria-pressed={editColor === swatch.hex}
                          onClick={() => setEditColor(swatch.hex)}
                        >
                          <span className="color-dot" style={{ background: swatch.hex }} />
                          {swatch.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Guardar cambios
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>

        {isAdmin && (
          <form
            onSubmit={handleCreate}
            style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--borde)' }}
          >
            <h2 className="h-card" style={{ marginBottom: 12 }}>
              Nueva categoría
            </h2>
            <div className="field">
              <label htmlFor="cat-new-name">Nombre de la categoría</label>
              <input
                id="cat-new-name"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Congelados"
              />
            </div>
            <div className="field">
              <span style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                Color
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {CATEGORY_PALETTE.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    className="chip"
                    aria-pressed={color === swatch.hex}
                    onClick={() => setColor(swatch.hex)}
                  >
                    <span className="color-dot" style={{ background: swatch.hex }} />
                    {swatch.name}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-lg">
              Guardar Categoría
            </button>
          </form>
        )}

        <p style={{ marginTop: 20 }}>
          <Link href="/inventory" className="link">
            ← Volver a la refri
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
