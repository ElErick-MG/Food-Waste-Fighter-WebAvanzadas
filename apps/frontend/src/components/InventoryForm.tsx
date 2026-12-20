'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { ALLOWED_UNITS } from '@/lib/fotos';

export interface FoodFormValues {
  name: string;
  categoryId: string;
  quantity: string;
  unit: string;
  minimumStock: string;
  receivedDate: string;
  expiresDate: string;
  imageUrl: string;
}

interface InventoryFormProps {
  itemId?: string;
  initial?: Partial<FoodFormValues>;
}

const DECIMAL_RE = /^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/;

export function InventoryForm({ itemId, initial }: InventoryFormProps) {
  const router = useRouter();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [values, setValues] = useState<FoodFormValues>({
    name: initial?.name || '',
    categoryId: initial?.categoryId || '',
    quantity: initial?.quantity || '1.000',
    unit: initial?.unit || 'kg',
    minimumStock: initial?.minimumStock || '0',
    receivedDate: initial?.receivedDate || todayIso,
    expiresDate: initial?.expiresDate || todayIso,
    imageUrl: initial?.imageUrl || '',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void apiFetch<{ categories: Array<{ id: string; name: string }> }>('/api/categories')
      .then((res) => {
        setCategories(res.categories);
        setValues((prev) => ({
          ...prev,
          categoryId: prev.categoryId || res.categories[0]?.id || '',
        }));
      })
      .catch(() => setError('No se pudieron cargar las categorías.'));
  }, []);

  const setField = (key: keyof FoodFormValues, val: string) =>
    setValues((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (values.name.trim().length < 2) {
      setError('El nombre debe tener al menos 2 caracteres.');
      return;
    }
    if (!values.categoryId) {
      setError('Crea o selecciona una categoría antes de registrar un alimento.');
      return;
    }
    if (!DECIMAL_RE.test(values.quantity.trim()) || !DECIMAL_RE.test(values.minimumStock.trim())) {
      setError('Usa cantidades entre 0 y 999999999.999 con hasta 3 decimales y punto decimal.');
      return;
    }
    if (values.expiresDate < values.receivedDate) {
      setError('La caducidad no puede ser anterior a la fecha de ingreso.');
      return;
    }
    if (values.imageUrl.trim() && !values.imageUrl.trim().startsWith('https://')) {
      setError('La imagen opcional debe ser una URL completa que empiece por https://.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: values.name.trim(),
        categoryId: values.categoryId,
        quantity: values.quantity.trim(),
        unit: values.unit,
        minimumStock: values.minimumStock.trim(),
        receivedDate: values.receivedDate,
        expiresDate: values.expiresDate,
        imageUrl: values.imageUrl.trim(),
      };
      const res = await apiFetch<{ item: { id: string } }>(
        itemId ? `/api/inventory/${itemId}` : '/api/inventory',
        { method: itemId ? 'PATCH' : 'POST', body: payload },
      );
      router.push(`/inventory/${res.item.id}`);
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar el producto.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="glass-strong panel" style={{ maxWidth: 640, margin: '0 auto' }}>
      <p className="eyebrow">Inventario</p>
      <h1 className="h-modal" style={{ margin: '6px 0 16px' }}>
        {itemId ? 'Editar producto' : 'Registrar producto'}
      </h1>

      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}

      {categories.length === 0 && (
        <div className="alert alert-warn">
          No hay categorías disponibles.{' '}
          <Link href="/categories" className="link">
            Crea una categoría primero →
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="name">Nombre del alimento</label>
          <input
            id="name"
            required
            minLength={2}
            maxLength={120}
            value={values.name}
            onChange={(e) => setField('name', e.target.value)}
            placeholder="Ej. Leche entera"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="field">
            <label htmlFor="categoryId">Categoría</label>
            <select
              id="categoryId"
              required
              value={values.categoryId}
              onChange={(e) => setField('categoryId', e.target.value)}
            >
              <option value="">Selecciona…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="unit">Unidad</label>
            <select
              id="unit"
              value={values.unit}
              onChange={(e) => setField('unit', e.target.value)}
            >
              {ALLOWED_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="field">
            <label htmlFor="quantity">Cantidad (hasta 3 decimales)</label>
            <input
              id="quantity"
              required
              inputMode="decimal"
              value={values.quantity}
              onChange={(e) => setField('quantity', e.target.value)}
              placeholder="2.500"
            />
          </div>

          <div className="field">
            <label htmlFor="minimumStock">Stock mínimo</label>
            <input
              id="minimumStock"
              required
              inputMode="decimal"
              value={values.minimumStock}
              onChange={(e) => setField('minimumStock', e.target.value)}
              placeholder="1.000"
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="field">
            <label htmlFor="receivedDate">Fecha de ingreso</label>
            <input
              id="receivedDate"
              type="date"
              required
              value={values.receivedDate}
              onChange={(e) => setField('receivedDate', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="expiresDate">Fecha de caducidad</label>
            <input
              id="expiresDate"
              type="date"
              required
              value={values.expiresDate}
              onChange={(e) => setField('expiresDate', e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="imageUrl">Imagen del producto (URL https:// opcional)</label>
          <input
            id="imageUrl"
            type="url"
            maxLength={500}
            value={values.imageUrl}
            onChange={(e) => setField('imageUrl', e.target.value)}
            placeholder="https://..."
          />
          <p className="meta" style={{ fontSize: 12, marginTop: 4 }}>
            Déjalo vacío para usar la fotografía local sugerida o la inicial sobre el color de la
            categoría.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 18 }}>
          <Link href="/inventory" className="btn btn-secondary">
            Cancelar
          </Link>
          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            {submitting ? 'Guardando…' : itemId ? 'Guardar cambios' : 'Registrar producto'}
          </button>
        </div>
      </form>
    </div>
  );
}
