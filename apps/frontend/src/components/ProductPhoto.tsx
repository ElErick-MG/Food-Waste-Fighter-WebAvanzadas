'use client';

import React, { useState } from 'react';
import { fotoLocal } from '@/lib/fotos';

interface ProductPhotoProps {
  name: string;
  imageUrl?: string | null;
  categoryColor?: string | null;
  size?: number;
}

export function ProductPhoto({
  name,
  imageUrl,
  categoryColor,
  size = 56,
}: ProductPhotoProps) {
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  const localSrc = fotoLocal(name);
  const src =
    imageUrl && !failedPrimary
      ? imageUrl
      : localSrc && !failedFallback
        ? localSrc
        : '';

  const initial = (name.trim()[0] || '?').toUpperCase();

  if (!src) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          background: categoryColor || '#4A7FD6',
          color: '#fff',
          fontWeight: 700,
          fontSize: Math.round(size * 0.42),
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 'none',
        }}
      >
        {initial}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (imageUrl && !failedPrimary) setFailedPrimary(true);
        else setFailedFallback(true);
      }}
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        objectFit: 'cover',
        flex: 'none',
        background: categoryColor || '#EEEEEB',
      }}
    />
  );
}
