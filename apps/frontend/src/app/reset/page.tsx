'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { PasswordField } from '@/components/PasswordField';

function ResetFormInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') || '';
  const validFormat = /^[a-f0-9]{64}$/.test(token);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(
    validFormat ? null : 'El enlace no es válido o ha caducado.',
  );
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 12) {
      setError('La contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset', {
        method: 'POST',
        token: null,
        body: { token, password, confirmPassword },
      });
      setSuccess(res.message);
      setTimeout(() => router.push('/login'), 1500);
    } catch (err: any) {
      setError(err?.message || 'El enlace no es válido o ha caducado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {success && (
        <div role="status" className="alert alert-success">
          {success} Redirigiendo al inicio de sesión…
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}

      {validFormat && !success && (
        <form onSubmit={handleSubmit}>
          <PasswordField
            id="password"
            name="password"
            label="Nueva Contraseña"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="Mínimo 12 caracteres"
            minLength={12}
          />
          <PasswordField
            id="confirmPassword"
            name="confirmPassword"
            label="Confirmar Nueva Contraseña"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            placeholder="Repite la nueva contraseña"
            minLength={12}
          />
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Actualizando…' : 'Guardar nueva contraseña'}
          </button>
        </form>
      )}
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <div className="kitchen-backdrop" aria-hidden="true" />
      <main id="main-content" className="glass-strong panel" style={{ width: '100%', maxWidth: 440, zIndex: 2 }}>
        <p className="eyebrow">Seguridad</p>
        <h1 className="h-modal" style={{ margin: '8px 0 6px' }}>
          Restablecer contraseña
        </h1>
        <p className="meta" style={{ marginBottom: 20 }}>
          Al confirmar, se cerrarán tus sesiones activas anteriores.
        </p>
        <Suspense fallback={<p className="meta">Validando enlace…</p>}>
          <ResetFormInner />
        </Suspense>
        <p style={{ marginTop: 18, textAlign: 'center' }}>
          <Link href="/login" className="link">
            ← Volver a iniciar sesión
          </Link>
        </p>
      </main>
    </div>
  );
}
