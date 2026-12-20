'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ProductPhoto } from '@/components/ProductPhoto';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

const Fridge3DCanvas = dynamic(() => import('@/components/Fridge3DCanvas'), {
  ssr: false,
});

interface ShelfProduct {
  id: string;
  nombre: string;
  categoriaId: string;
  cantidad: string;
  unidad: string;
  stockMin: string;
  bajo: boolean;
  ingreso: string;
  caducidad: string;
  dias: number;
  estado: 'expired' | 'critical' | 'warning' | 'normal';
  etiquetaEstado: string;
  imagen: string | null;
}

interface ShelfPayload {
  hoy: string;
  puedeEliminar: boolean;
  puedeCategorias: boolean;
  limite: number | null;
  categorias: Array<{ id: string; nombre: string; color: string | null }>;
  productos: ShelfProduct[];
}

interface ListResponse {
  items: Array<{
    id: string;
    name: string;
    quantity: string;
    unit: string;
    lowStock: boolean;
    expiresDisplay: string;
    category: { id: string; name: string; color: string | null };
    expiration: { code: string; label: string; days: number };
  }>;
  pagination: { total: number; page: number; pages: number };
}

const STATUS_FILTERS: Array<{
  key: string;
  label: string;
  match: (p: ShelfProduct) => boolean;
}> = [
  { key: '', label: 'Todos', match: () => true },
  { key: 'soon', label: 'Próximos (0–5d)', match: (p) => p.dias >= 0 && p.dias <= 5 },
  { key: 'expired', label: 'Caducados', match: (p) => p.dias < 0 },
  { key: 'critical', label: 'Críticos (0–2d)', match: (p) => p.dias >= 0 && p.dias <= 2 },
  { key: 'warning', label: 'Advertencia (3–5d)', match: (p) => p.dias >= 3 && p.dias <= 5 },
  { key: 'normal', label: 'Normal (6+d)', match: (p) => p.dias >= 6 },
  { key: 'low', label: 'Stock bajo', match: (p) => p.bajo },
];

function InventoryInner() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') || '';
  const initialCat = searchParams.get('categoryId') || '';

  const [viewMode, setViewMode] = useState<'fridge' | 'list'>('fridge');
  const [shelf, setShelf] = useState<ShelfPayload | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [catFilter, setCatFilter] = useState(initialCat);
  const [searchQ, setSearchQ] = useState('');
  const [page, setPage] = useState(1);
  const [listData, setListData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [confirmCheck, setConfirmCheck] = useState(false);

  const loadShelf = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ShelfPayload>('/api/inventory/shelf');
      setShelf(data);
      const hashId =
        typeof window !== 'undefined' && window.location.hash.startsWith('#producto-')
          ? window.location.hash.replace('#producto-', '')
          : null;
      if (hashId && data.productos.some((p) => p.id === hashId)) {
        setSelectedId(hashId);
      } else if (data.productos.length > 0) {
        setSelectedId((prev) => prev || data.productos[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el inventario.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadList = useCallback(async () => {
    try {
      const data = await apiFetch<ListResponse>('/api/inventory', {
        query: { q: searchQ, categoryId: catFilter, status: statusFilter, page },
      });
      setListData(data);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar la lista paginada.');
    }
  }, [searchQ, catFilter, statusFilter, page]);

  useEffect(() => {
    void loadShelf();
  }, [loadShelf]);

  useEffect(() => {
    if (viewMode === 'list') void loadList();
  }, [viewMode, loadList]);

  const activeStatusPredicate = useMemo(
    () => STATUS_FILTERS.find((f) => f.key === statusFilter)?.match || (() => true),
    [statusFilter],
  );

  const visibleCategories = useMemo(() => {
    if (!shelf) return [];
    return shelf.categorias
      .filter((c) => !catFilter || c.id === catFilter)
      .slice(0, 6);
  }, [shelf, catFilter]);

  const selectedProduct = useMemo(
    () => shelf?.productos.find((p) => p.id === selectedId) || null,
    [shelf, selectedId],
  );

  const selectedCategory = useMemo(
    () => shelf?.categorias.find((c) => c.id === selectedProduct?.categoriaId) || null,
    [shelf, selectedProduct],
  );

  const soonCount = useMemo(
    () => (shelf?.productos || []).filter((p) => p.dias >= 0 && p.dias <= 5).length,
    [shelf],
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !confirmCheck) return;
    try {
      await apiFetch(`/api/inventory/${deleteTarget.id}`, {
        method: 'DELETE',
        body: { confirm: 'yes' },
      });
      setNotice(`Producto "${deleteTarget.name}" eliminado.`);
      setDeleteTarget(null);
      setConfirmCheck(false);
      setSelectedId(null);
      await loadShelf();
      if (viewMode === 'list') await loadList();
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar el producto.');
    }
  };

  return (
    <>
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

      {loading && <div className="glass-strong panel">Abriendo tu refrigeradora…</div>}

      {shelf && viewMode === 'fridge' && (
        <div className="fridge-layout">
          {/* Left sidebar: controls & filters */}
          <aside className="glass panel" aria-label="Controles y filtros de la refri">
            <p className="eyebrow">{user?.companyName}</p>
            <h1 className="h-modal" style={{ margin: '4px 0 8px' }}>
              Tu refri
            </h1>
            <p className="meta" style={{ marginBottom: 14 }}>
              <strong>{shelf.productos.length}</strong> productos ·{' '}
              <strong style={{ color: '#A32D2D' }}>{soonCount}</strong> por caducar
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
              <Link href="/inventory/new" className="btn btn-primary">
                + Agregar producto
              </Link>
              {user?.role === 'ADMIN' && (
                <>
                  <Link href="/recipes/new" className="btn btn-primary">
                    + Agregar recetas
                  </Link>
                  <Link href="/categories" className="btn btn-secondary">
                    Gestionar categorías
                  </Link>
                </>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setViewMode('list')}
              >
                Ver como lista paginada
              </button>
              <Link href="/dashboard" className="btn btn-ink">
                Cerrar refri
              </Link>
            </div>

            <div style={{ marginBottom: 14 }}>
              <p className="eyebrow" style={{ marginBottom: 8 }}>
                Filtrar por estado
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {STATUS_FILTERS.map((sf) => (
                  <button
                    key={sf.key || 'all'}
                    type="button"
                    className="chip"
                    aria-pressed={statusFilter === sf.key}
                    onClick={() => setStatusFilter(sf.key)}
                  >
                    {sf.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="eyebrow" style={{ marginBottom: 8 }}>
                Categorías (estantes)
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={catFilter === ''}
                  onClick={() => setCatFilter('')}
                >
                  Todas
                </button>
                {shelf.categorias.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="chip"
                    aria-pressed={catFilter === c.id}
                    onClick={() => setCatFilter(catFilter === c.id ? '' : c.id)}
                  >
                    <span className="color-dot" style={{ background: c.color || '#4A7FD6' }} />
                    {c.nombre}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Center: Open 3D Fridge + Interactive Glass Shelves */}
          <section className="shelf-cabinet" aria-label="Estantes interactivos de tu refri">
            <div style={{ height: 220, marginBottom: 14 }}>
              <Fridge3DCanvas
                doorsOpen
                warmLight
                shelfCount={Math.max(4, visibleCategories.length)}
                interactive={false}
                ariaLabel="Refrigeradora abierta en 3D"
              />
            </div>

            {visibleCategories.length === 0 ? (
              <div className="glass panel" style={{ textAlign: 'center' }}>
                <p className="meta">
                  Aún no tienes categorías. Crea una para organizar los estantes de tu refri.
                </p>
                {user?.role === 'ADMIN' && (
                  <Link href="/categories" className="btn btn-primary" style={{ marginTop: 12 }}>
                    Crear primera categoría
                  </Link>
                )}
              </div>
            ) : (
              visibleCategories.map((cat) => {
                const prods = shelf.productos.filter(
                  (p) => p.categoriaId === cat.id && activeStatusPredicate(p),
                );
                return (
                  <div key={cat.id} className="shelf-row" role="group" aria-label={cat.nombre}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8,
                      }}
                    >
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(255,255,255,0.9)',
                          borderColor: 'rgba(20,20,20,0.1)',
                        }}
                      >
                        <span className="color-dot" style={{ background: cat.color || '#4A7FD6' }} />
                        {cat.nombre} ({prods.length})
                      </span>
                      <Link href="/inventory/new" className="link" style={{ fontSize: 12 }}>
                        + Añadir
                      </Link>
                    </div>

                    {prods.length === 0 ? (
                      <p className="meta" style={{ fontSize: 12, padding: '6px 4px' }}>
                        No hay productos en este estante con el filtro actual.
                      </p>
                    ) : (
                      <div className="shelf-strip">
                        {prods.map((p, idx) => (
                          <button
                            key={p.id}
                            type="button"
                            className={`prod-card${selectedId === p.id ? ' selected' : ''}`}
                            onClick={() => setSelectedId(p.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowRight' && idx + 1 < prods.length) {
                                setSelectedId(prods[idx + 1].id);
                              } else if (e.key === 'ArrowLeft' && idx > 0) {
                                setSelectedId(prods[idx - 1].id);
                              }
                            }}
                          >
                            <ProductPhoto
                              name={p.nombre}
                              imageUrl={p.imagen}
                              categoryColor={cat.color}
                              size={62}
                            />
                            <strong
                              style={{
                                fontSize: 12,
                                lineHeight: 1.2,
                                maxWidth: '100%',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {p.nombre}
                            </strong>
                            <span className={`badge badge-${p.estado}`} style={{ fontSize: 10 }}>
                              {p.dias < 0 ? 'Caducado' : p.dias === 0 ? 'Hoy' : `${p.dias}d`}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {/* Right: Detail glass panel */}
          <aside className="glass-strong panel" aria-label="Detalle del producto" aria-live="polite">
            {!selectedProduct ? (
              <p className="meta">Selecciona un producto de los estantes para ver su ficha.</p>
            ) : (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                  <ProductPhoto
                    name={selectedProduct.nombre}
                    imageUrl={selectedProduct.imagen}
                    categoryColor={selectedCategory?.color}
                    size={68}
                  />
                  <div>
                    <p className="eyebrow">{selectedCategory?.nombre || 'Producto'}</p>
                    <h2 className="h-card">{selectedProduct.nombre}</h2>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  <span className={`badge badge-${selectedProduct.estado}`}>
                    {selectedProduct.etiquetaEstado}
                  </span>
                  {selectedProduct.bajo && <span className="badge badge-low">Stock bajo</span>}
                </div>

                <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
                  <div>
                    <dt className="meta">Cantidad</dt>
                    <dd style={{ fontWeight: 700 }}>
                      {selectedProduct.cantidad} {selectedProduct.unidad}
                    </dd>
                  </div>
                  <div>
                    <dt className="meta">Stock mínimo</dt>
                    <dd style={{ fontWeight: 700 }}>
                      {selectedProduct.stockMin} {selectedProduct.unidad}
                    </dd>
                  </div>
                  <div>
                    <dt className="meta">Ingreso</dt>
                    <dd style={{ fontWeight: 600 }}>{selectedProduct.ingreso}</dd>
                  </div>
                  <div>
                    <dt className="meta">Caducidad</dt>
                    <dd style={{ fontWeight: 600 }}>{selectedProduct.caducidad}</dd>
                  </div>
                </dl>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 18 }}>
                  <Link href={`/inventory/${selectedProduct.id}/edit`} className="btn btn-primary">
                    Editar producto
                  </Link>
                  <Link href={`/inventory/${selectedProduct.id}`} className="btn btn-secondary">
                    Ver ficha completa
                  </Link>
                  {shelf.puedeEliminar && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => {
                        setDeleteTarget({ id: selectedProduct.id, name: selectedProduct.nombre });
                        setConfirmCheck(false);
                      }}
                    >
                      Eliminar producto
                    </button>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Paginated searchable list view */}
      {shelf && viewMode === 'list' && (
        <section className="glass-strong panel" aria-labelledby="list-title">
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
              <p className="eyebrow">Vista tabular paginada</p>
              <h1 id="list-title" className="h-modal">
                Lista de productos
              </h1>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Link href="/inventory/new" className="btn btn-primary btn-pill">
                + Añadir Producto
              </Link>
              <button
                type="button"
                className="btn btn-secondary btn-pill"
                onClick={() => setViewMode('fridge')}
              >
                Volver a la refri
              </button>
            </div>
          </header>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              void loadList();
            }}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12,
              marginBottom: 16,
              alignItems: 'end',
            }}
          >
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="search-q">Buscar por nombre o categoría</label>
              <input
                id="search-q"
                value={searchQ}
                maxLength={80}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Ej. Leche, Vegetales…"
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="filter-cat">Categoría</label>
              <select
                id="filter-cat"
                value={catFilter}
                onChange={(e) => {
                  setCatFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todas</option>
                {shelf.categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="filter-st">Estado</label>
              <select
                id="filter-st"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                {STATUS_FILTERS.map((sf) => (
                  <option key={sf.key || 'all'} value={sf.key}>
                    {sf.label}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-ink">
                Buscar
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSearchQ('');
                  setCatFilter('');
                  setStatusFilter('');
                  setPage(1);
                }}
              >
                Limpiar
              </button>
            </div>
          </form>

          {!listData || listData.items.length === 0 ? (
            <p className="meta">No hay productos que coincidan con estos filtros.</p>
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Categoría</th>
                      <th>Caducidad</th>
                      <th>Cantidad</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listData.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <Link href={`/inventory/${item.id}`} className="link">
                            {item.name}
                          </Link>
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
                          <div style={{ display: 'flex', gap: 12 }}>
                            <Link href={`/inventory/${item.id}/edit`} className="link">
                              Editar
                            </Link>
                            {user?.role === 'ADMIN' && (
                              <button
                                type="button"
                                className="link-danger"
                                onClick={() => {
                                  setDeleteTarget({ id: item.id, name: item.name });
                                  setConfirmCheck(false);
                                }}
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  marginTop: 14,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span className="meta">
                  Página {listData.pagination.page} de {listData.pagination.pages} (
                  {listData.pagination.total} registros)
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    ← Anterior
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={page >= listData.pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* Explicit Delete Confirmation Modal (ADMIN) */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="del-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(20,20,20,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div className="glass-strong panel" style={{ maxWidth: 440, width: '100%' }}>
            <h2 id="del-title" className="h-modal">
              Eliminar producto
            </h2>
            <p className="meta" style={{ margin: '10px 0 14px' }}>
              ¿Seguro que deseas eliminar <strong>{deleteTarget.name}</strong>? Esta acción no se
              puede deshacer.
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
              <input
                type="checkbox"
                checked={confirmCheck}
                onChange={(e) => setConfirmCheck(e.target.checked)}
              />
              <span style={{ fontSize: 14 }}>Confirmo que deseo eliminar este registro.</span>
            </label>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!confirmCheck}
                onClick={() => void handleConfirmDelete()}
              >
                Eliminar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function InventoryPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="glass-strong panel">Cargando refri…</div>}>
        <InventoryInner />
      </Suspense>
    </AppShell>
  );
}
