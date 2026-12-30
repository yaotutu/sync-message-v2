import type { ReactNode } from 'react';
import AccountAccess from '@/components/AccountAccess';

export default function TemplatesLayout({ children }: { children: ReactNode }) {
  return <AccountAccess area="templates">{children}</AccountAccess>;
}
