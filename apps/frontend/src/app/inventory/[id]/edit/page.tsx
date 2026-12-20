'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { FoodFormValues, InventoryForm } from '@/components/InventoryForm';
import { apiFetch } from '@/lib/api';

export default function EditInventoryItemPage() {
  const { id } = useParams<{ id: string }>();
  const [initial, setInitial] = useState<Partial<FoodFormValues> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<{ item: any }>(`/api/inventory/${id}`)
      .then((res) =>
        setInitial({
          name: res.item.name,
          categoryId: res.item.categoryId,
          quantity: res.item.quantity,
          unit: res.item.unit,
          minimumStock: res.item.minimumStock,
          receivedDate: res.item.receivedDate,
          expiresDate: res.item.expiresDate,
          imageUrl: res.item.imageUrl || '',
        }),
      )
      .catch((err: any) => setError(err?.message || 'No se encontró el producto.'));
  }, [id]);

  return (
    <AppShell>
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      {!initial && !error && <div className="glass-strong panel">Cargando datos del producto…</div>}
      {initial && <InventoryForm itemId={id} initial={initial} />}
    </AppShell>
  );
}
