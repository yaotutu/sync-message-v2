'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ApiResponseError, getUserAuth } from '@/lib/utils/api-client';
import { loadAccountProfile, type AccountProfile } from '@/lib/utils/account-profile';
import { logout } from '@/lib/utils/auth';
import { Alert, Button, Skeleton } from 'antd';

const AccountProfileContext = createContext<AccountProfile | null>(null);

export function useAccountProfile() {
  const profile = useContext(AccountProfileContext);
  if (!profile) throw new Error('useAccountProfile requires AccountAccess');
  return profile;
}

export default function AccountAccess({ area, children }: {
  area: 'admin' | 'user' | 'templates';
  children: ReactNode;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    function redirectToLogin() {
      logout();
      router.replace('/');
    }

    async function checkAccess() {
      if (!getUserAuth()) {
        redirectToLogin();
        return;
      }

      try {
        const account = await loadAccountProfile();
        if (!active) return;

        if ((area === 'admin' && !account.isAdmin) ||
          (area === 'user' && account.isAdmin) ||
          (area === 'templates' && !account.canManageTemplates)) {
          router.replace(account.isAdmin ? '/admin' : '/user');
          return;
        }

        setProfile(account);
      } catch (error) {
        if (!active) return;

        if (error instanceof ApiResponseError && error.status === 401) {
          redirectToLogin();
        } else {
          setFailed(true);
        }
      }
    }

    void checkAccess();
    return () => { active = false; };
  }, [router, area, attempt]);

  if (profile) {
    return <AccountProfileContext.Provider value={profile}>{children}</AccountProfileContext.Provider>;
  }

  const checkLabel = area === 'templates' ? '模板管理权限' : '账号权限';

  return (
    <div className="page">
      {!failed ? (
        <div role="status" aria-label={`正在检查${checkLabel}`}>
          <Skeleton active />
        </div>
      ) : (
        <Alert
          type="error"
          showIcon
          title={`无法检查${checkLabel}`}
          action={(
            <Button onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}>
              重试
            </Button>
          )}
        />
      )}
    </div>
  );
}
