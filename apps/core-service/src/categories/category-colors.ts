export const CATEGORY_PALETTE = [
  { hex: '#4A7FD6', name: 'Azul' },
  { hex: '#2F9E5B', name: 'Verde' },
  { hex: '#D2513F', name: 'Rojo' },
  { hex: '#E09B2D', name: 'Ámbar' },
  { hex: '#8A6FC7', name: 'Violeta' },
  { hex: '#2BA3A3', name: 'Turquesa' },
];

export const CATEGORY_COLORS = CATEGORY_PALETTE.map((c) => c.hex);

export const defaultCategoryColor = (index: number): string =>
  CATEGORY_COLORS[Math.abs(index) % CATEGORY_COLORS.length];
