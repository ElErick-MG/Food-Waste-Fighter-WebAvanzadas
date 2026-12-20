'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { PasswordField } from '@/components/PasswordField';
import { apiFetch } from '@/lib/api';
import { initials } from '@/lib/fotos';
import { useAuth } from '@/context/AuthContext';

export default function TeamPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState<Array<{ id: string; name: string; email: string; role: string }>>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ users: any[] }>('/api/users/team');
      setMembers(res.users);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar el equipo.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (password.length < 12) {
      setError('La contraseña inicial debe tener al menos 12 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/users/team', {
        method: 'POST',
        body: { name: name.trim(), email: email.trim(), password, confirmPassword },
      });
      setName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setNotice('Empleado incorporado correctamente.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'No se pudo añadir al empleado.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell requireAdmin>
      <div className="glass-strong panel" style={{ maxWidth: 920, margin: '0 auto' }}>
        <p className="eyebrow">{user?.companyName}</p>
        <h1 className="h-modal" style={{ margin: '6px 0 18px' }}>
          Equipo de {user?.companyName}
        </h1>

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

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 24,
            alignItems: 'start',
          }}
        >
          <section aria-labelledby="members-h">
            <h2 id="members-h" className="h-card" style={{ marginBottom: 12 }}>
              Personas del negocio ({members.length})
            </h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {members.map((m) => (
                <li
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 14,
                    background: 'rgba(255,255,255,0.85)',
                    border: '1px solid var(--borde)',
                  }}
                >
                  <span className="avatar" aria-hidden="true">
                    {initials(m.name)}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 14 }}>{m.name}</strong>
                    <span className="meta" style={{ fontSize: 12 }}>
                      {m.email}
                    </span>
                  </div>
                  <span className={`badge ${m.role === 'ADMIN' ? 'badge-admin' : 'badge-role'}`}>
                    {m.role === 'ADMIN' ? 'Administración' : 'Empleado'}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <form onSubmit={handleSubmit}>
            <h2 className="h-card" style={{ marginBottom: 12 }}>
              Añadir empleado
            </h2>
            <div className="field">
              <label htmlFor="emp-name">Nombre Completo</label>
              <input
                id="emp-name"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre y apellido"
              />
            </div>
            <div className="field">
              <label htmlFor="emp-email">Correo Electrónico</label>
              <input
                id="emp-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="persona@negocio.com"
              />
            </div>
            <PasswordField
              id="emp-pass"
              name="password"
              label="Contraseña inicial"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              placeholder="Mínimo 12 caracteres"
              minLength={12}
            />
            <PasswordField
              id="emp-confirm"
              name="confirmPassword"
              label="Confirmar Contraseña"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
              placeholder="Repite la contraseña"
              minLength={12}
            />
            <p className="meta" style={{ fontSize: 12, marginBottom: 14 }}>
              Compártela por un medio seguro. Entrará con el rol Empleado.
            </p>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Añadiendo…' : 'Añadir empleado'}
            </button>
          </form>
        </div>

        <p style={{ marginTop: 22 }}>
          <Link href="/dashboard" className="link">
            ← Volver al resumen
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
