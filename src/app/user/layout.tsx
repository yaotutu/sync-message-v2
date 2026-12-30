import type { ReactNode } from 'react';
import AccountAccess from '@/components/AccountAccess';

export default function UserLayout({ children }: { children: ReactNode }) {
  return <AccountAccess area="user">{children}</AccountAccess>;
}
