'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim()) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot', {
        method: 'POST',
        token: null,
        body: { email: email.trim() },
      });
      setMessage(res.message);
    } catch (err: any) {
      setError(err?.message || 'No se pudo procesar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <div className="kitchen-backdrop" aria-hidden="true" />
      <main id="main-content" className="glass-strong panel" style={{ width: '100%', maxWidth: 440, zIndex: 2 }}>
        <p className="eyebrow">Recuperación de acceso</p>
        <h1 className="h-modal" style={{ margin: '8px 0 6px' }}>
          Recuperar contraseña
        </h1>
        <p className="meta" style={{ marginBottom: 20 }}>
          Generaremos un enlace seguro de un solo uso válido por 30 minutos.
        </p>

        {message && (
          <div role="status" className="alert alert-success">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="email">Correo Electrónico</label>
            <input
              id="email"
              name="email"
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="persona@negocio.com"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Enviando…' : 'Enviar enlace de recuperación'}
          </button>
        </form>

        <p style={{ marginTop: 18, textAlign: 'center' }}>
          <Link href="/login" className="link">
            ← Volver a iniciar sesión
          </Link>
        </p>
      </main>
    </div>
  );
}
