'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';

export default function AccountPage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  return (
    <AppShell>
      <div className="glass-strong panel" style={{ maxWidth: 540, margin: '0 auto' }}>
        <p className="eyebrow">Perfil autenticado (JWT)</p>
        <h1 className="h-modal" style={{ margin: '6px 0 18px' }}>
          Mi cuenta
        </h1>

        {user && (
          <dl
            style={{
              display: 'grid',
              gap: 12,
              padding: 16,
              borderRadius: 16,
              background: 'rgba(255,255,255,0.82)',
              marginBottom: 20,
            }}
          >
            <div>
              <dt className="meta">Nombre</dt>
              <dd style={{ fontWeight: 700 }}>{user.name}</dd>
            </div>
            <div>
              <dt className="meta">Correo electrónico</dt>
              <dd style={{ fontWeight: 600 }}>{user.email}</dd>
            </div>
            <div>
              <dt className="meta">Empresa</dt>
              <dd style={{ fontWeight: 600 }}>{user.companyName}</dd>
            </div>
            <div>
              <dt className="meta">Rol</dt>
              <dd>
                <span className={`badge ${user.role === 'ADMIN' ? 'badge-admin' : 'badge-role'}`}>
                  {user.role === 'ADMIN' ? 'Administración (ADMIN)' : 'Empleado (EMPLOYEE)'}
                </span>
              </dd>
            </div>
          </dl>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {user?.role === 'ADMIN' && (
            <Link href="/team" className="btn btn-secondary">
              Gestionar equipo
            </Link>
          )}
          <Link href="/dashboard" className="btn btn-secondary">
            Volver al resumen
          </Link>
          <button
            type="button"
            className="btn btn-danger"
            onClick={async () => {
              await logout();
              router.push('/login');
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </AppShell>
  );
}
