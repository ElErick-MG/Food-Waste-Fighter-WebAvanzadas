'use client';

import React from 'react';
import { AppShell } from '@/components/AppShell';
import { InventoryForm } from '@/components/InventoryForm';

export default function NewInventoryItemPage() {
  return (
    <AppShell>
      <InventoryForm />
    </AppShell>
  );
}
