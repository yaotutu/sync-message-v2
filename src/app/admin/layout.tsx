import type { ReactNode } from 'react';
import AccountAccess from '@/components/AccountAccess';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AccountAccess area="admin">{children}</AccountAccess>;
}
