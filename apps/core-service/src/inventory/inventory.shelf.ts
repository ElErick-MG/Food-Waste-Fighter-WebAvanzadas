import { computeExpiration, dateInput } from '../expiration/expiration';
import type { UserRole } from '../auth/roles.decorator';

export const SHELF_LIMIT = 1000;

const STATUS_FILTER: Record<string, string> = {
  '': 'todos',
  soon: 'proximos',
  expired: 'caducados',
  critical: 'criticos',
  warning: 'advertencia',
  normal: 'normal',
  low: 'stock',
};

export function buildShelfData(params: {
  items: Array<{
    id: string;
    name: string;
    categoryId: string;
    quantity: any;
    unit: string;
    minimumStock: any;
    receivedDate: Date;
    expiresDate: Date;
    imageUrl: string | null;
  }>;
  categories: Array<{ id: string; name: string; color: string | null }>;
  today: Date;
  filters: { status?: string; categoryId?: string };
  role: UserRole;
}) {
  const { items, categories, today, filters, role } = params;
  return {
    hoy: dateInput(today),
    puedeEliminar: role === 'ADMIN',
    puedeCategorias: role === 'ADMIN',
    limite: items.length >= SHELF_LIMIT ? SHELF_LIMIT : null,
    filtro: {
      estado: STATUS_FILTER[filters.status || ''] ?? 'todos',
      categoria: filters.categoryId || null,
    },
    categorias: categories.map((c) => ({ id: c.id, nombre: c.name, color: c.color })),
    productos: items.map((item) => {
      const state = computeExpiration(item.expiresDate, today);
      const qtyNum = Number(item.quantity);
      const minNum = Number(item.minimumStock);
      return {
        id: item.id,
        nombre: item.name,
        categoriaId: item.categoryId,
        cantidad: String(item.quantity),
        unidad: item.unit,
        stockMin: String(item.minimumStock),
        bajo: qtyNum <= minNum,
        ingreso: dateInput(item.receivedDate),
        caducidad: dateInput(item.expiresDate),
        dias: state.days,
        estado: state.code,
        etiquetaEstado: state.label,
        imagen: item.imageUrl || null,
      };
    }),
  };
}
