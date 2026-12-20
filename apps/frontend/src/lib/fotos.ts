const FOTOS: Record<string, string> = {
  leche: 'leche',
  yogur: 'yogur',
  lechuga: 'lechuga',
  espinaca: 'lechuga',
  tomate: 'tomate',
  carne: 'carne',
  res: 'carne',
  pescado: 'pescado',
  salmon: 'pescado',
  pollo: 'pollo',
  pechuga: 'pollo',
};

const normalizar = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function fotoLocal(nombre: string): string {
  const n = normalizar(nombre);
  const clave = Object.keys(FOTOS).find((k) => new RegExp(`(^|[^a-z])${k}`).test(n));
  return clave ? `/fwf/img/productos/${FOTOS[clave]}.jpg` : '';
}

export const CATEGORY_PALETTE = [
  { hex: '#4A7FD6', name: 'Azul' },
  { hex: '#2F9E5B', name: 'Verde' },
  { hex: '#D2513F', name: 'Rojo' },
  { hex: '#E09B2D', name: 'Ámbar' },
  { hex: '#8A6FC7', name: 'Violeta' },
  { hex: '#2BA3A3', name: 'Turquesa' },
];

export const ALLOWED_UNITS = ['kg', 'g', 'l', 'ml', 'unidad'] as const;

export function initials(name: string): string {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();
}
