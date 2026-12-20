'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { PasswordField } from '@/components/PasswordField';

export default function LoginPage() {
  const { user, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) router.replace('/dashboard');
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Completa tu correo y contraseña.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <div className="kitchen-backdrop" aria-hidden="true" />
      <main id="main-content" className="glass-strong panel" style={{ width: '100%', maxWidth: 440, zIndex: 2 }}>
        <p className="eyebrow">Food Waste Fighter</p>
        <h1 className="h-modal" style={{ margin: '8px 0 6px' }}>
          Iniciar Sesión
        </h1>
        <p className="meta" style={{ marginBottom: 20 }}>
          Accede al inventario y chat de tu negocio.
        </p>

        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Correo Electrónico</label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="persona@negocio.com"
            />
          </div>

          <PasswordField
            id="password"
            name="password"
            label="Contraseña"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            placeholder="Tu contraseña"
          />

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%', marginTop: 4 }}
            disabled={submitting}
          >
            {submitting ? 'Ingresando…' : 'Iniciar Sesión'}
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Link href="/forgot" className="link">
            ¿Olvidaste tu contraseña?
          </Link>
          <Link href="/register" className="link">
            Crear cuenta de negocio →
          </Link>
        </div>

        <p style={{ marginTop: 16, textAlign: 'center' }}>
          <Link href="/" className="meta">
            ← Volver a la portada
          </Link>
        </p>
      </main>
    </div>
  );
}
