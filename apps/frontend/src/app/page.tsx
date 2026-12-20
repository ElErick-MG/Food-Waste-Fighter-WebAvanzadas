'use client';

import React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

// Code-splitting optimization for Lighthouse: Three.js loads asynchronously on client
const Fridge3DCanvas = dynamic(() => import('@/components/Fridge3DCanvas'), {
  ssr: false,
  loading: () => (
    <div className="glass panel" style={{ textAlign: 'center', width: 280 }}>
      <p className="meta">Cargando refrigerador 3D…</p>
    </div>
  ),
});

export default function LandingPage() {
  const { user } = useAuth();
  const router = useRouter();

  const handleOpenFridge = () => {
    router.push(user ? '/dashboard' : '/login');
  };

  return (
    <main id="main-content" className="landing-root">
      <div className="grain-overlay" aria-hidden="true" />

      <section className="landing-copy" aria-labelledby="hero-title">
        <span className="eyebrow">Food Waste Fighter · Business Edition</span>
        <h1 id="hero-title" className="landing-title">
          Salva tu comida antes de que caduque.
        </h1>
        <p className="meta" style={{ fontSize: 16, marginBottom: 28 }}>
          Controla tu inventario con precisión de tres decimales, recibe alertas de caducidad en
          tiempo real, aprovecha recetas sugeridas y coordina a todo tu equipo de cocina desde un
          solo lugar.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
          {user ? (
            <Link href="/dashboard" className="btn btn-primary btn-lg btn-pill">
              Ir a mi resumen →
            </Link>
          ) : (
            <>
              <Link href="/register" className="btn btn-primary btn-lg btn-pill">
                Comenzar gratis
              </Link>
              <Link href="/login" className="btn btn-secondary btn-lg btn-pill">
                Iniciar sesión
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="link"
          onClick={handleOpenFridge}
          style={{ fontSize: 15 }}
        >
          Toca la refri para entrar →
        </button>
      </section>

      <section className="landing-stage" aria-label="Vista previa interactiva del refrigerador">
        <Fridge3DCanvas
          doorsOpen={false}
          warmLight={false}
          onActivate={handleOpenFridge}
          ariaLabel="Toca la refri 3D para abrir tu inventario"
        />
        <p className="meta" style={{ marginTop: 8 }}>
          Pasa el cursor o haz clic sobre la refrigeradora 3D
        </p>
      </section>
    </main>
  );
}
