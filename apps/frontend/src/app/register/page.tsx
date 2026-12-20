'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { PasswordField } from '@/components/PasswordField';

export default function RegisterPage() {
  const { user, register } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) router.replace('/dashboard');
  }, [user, router]);

  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || companyName.trim().length < 2) {
      setError('Nombre y empresa deben tener al menos 2 caracteres.');
      return;
    }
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
      await register({
        name: name.trim(),
        companyName: companyName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'No se pudo crear la cuenta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-container" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <div className="kitchen-backdrop" aria-hidden="true" />
      <main id="main-content" className="glass-strong panel" style={{ width: '100%', maxWidth: 480, zIndex: 2 }}>
        <p className="eyebrow">Nuevo negocio</p>
        <h1 className="h-modal" style={{ margin: '8px 0 6px' }}>
          Registra tu cafetería o restaurante
        </h1>
        <p className="meta" style={{ marginBottom: 20 }}>
          Crearemos tu cuenta administradora, inventario inicial y sala de chat de equipo.
        </p>

        {error && (
          <div role="alert" className="alert alert-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="companyName">Nombre de la Empresa</label>
            <input
              id="companyName"
              name="companyName"
              required
              minLength={2}
              maxLength={120}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ej. Cafetería La Esquina"
            />
          </div>

          <div className="field">
            <label htmlFor="name">Tu Nombre Completo</label>
            <input
              id="name"
              name="name"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre y apellido"
            />
          </div>

          <div className="field">
            <label htmlFor="email">Correo Electrónico</label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@negocio.com"
            />
          </div>

          <PasswordField
            id="password"
            name="password"
            label="Contraseña"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="Mínimo 12 caracteres"
            minLength={12}
          />

          <PasswordField
            id="confirmPassword"
            name="confirmPassword"
            label="Confirmar Contraseña"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            placeholder="Repite la contraseña"
            minLength={12}
          />

          {mismatch && (
            <p role="alert" style={{ color: 'var(--peligro)', fontSize: 13, marginBottom: 12 }}>
              Las contraseñas no coinciden.
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Registrando…' : 'Crear cuenta gratis'}
          </button>
        </form>

        <p style={{ marginTop: 18, textAlign: 'center', fontSize: 14 }}>
          ¿Ya tienes cuenta?{' '}
          <Link href="/login" className="link">
            Inicia sesión
          </Link>
        </p>
      </main>
    </div>
  );
}
