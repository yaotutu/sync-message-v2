'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Flex, Input, Skeleton, Typography } from 'antd';
import { ApiResponseError, getUserAuth, userApi } from '@/lib/utils/api-client';
import { loadAccountProfile } from '@/lib/utils/account-profile';
import { logout } from '@/lib/utils/auth';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionStatus, setSessionStatus] = useState('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      if (!getUserAuth()) {
        logout();
        setSessionStatus('signed-out');
        return;
      }

      try {
        const account = await loadAccountProfile();
        if (active) router.replace(account.isAdmin ? '/admin' : '/user');
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiResponseError && error.status === 401) {
          logout();
          setSessionStatus('signed-out');
        } else {
          setSessionStatus('failed');
        }
      }
    }

    void restoreSession();
    return () => { active = false; };
  }, [router, attempt]);

  const handleLogin = async () => {
    if (!username || !password) {
      setError('请输入用户名和密码');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await userApi.post('/api/user/login', { username, password });

      if (data.success) {
        localStorage.setItem('user_auth', JSON.stringify({ username, password }));
        router.replace(data.data.isAdmin ? '/admin' : '/user');
      } else {
        setError(data.message || '登录失败');
      }
    } catch (err) {
      console.error('登录错误:', err);
      setError('登录失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="login-page">
      <Card className="login-card">
        <Flex vertical gap="middle">
          <Typography.Title level={2} style={{ margin: 0 }}>消息同步管理系统</Typography.Title>
          {sessionStatus === 'checking' && <Skeleton active paragraph={{ rows: 3 }} />}
          {sessionStatus === 'failed' && (
            <>
              <Alert showIcon type="error" title="无法检查登录状态" />
              <Flex gap="small">
                <Button type="primary" onClick={() => {
                  setSessionStatus('checking');
                  setAttempt((value) => value + 1);
                }}>重试</Button>
                <Button onClick={() => {
                  logout();
                  setSessionStatus('signed-out');
                }}>切换账号</Button>
              </Flex>
            </>
          )}
          {sessionStatus === 'signed-out' && (
            <form className="page-stack" onSubmit={(event) => { event.preventDefault(); void handleLogin(); }}>
              {error && <Alert showIcon type="error" title={error} />}
              <label className="field">
                用户名
                <Input autoComplete="username" placeholder="请输入您的用户名" value={username} disabled={loading} onChange={(event) => setUsername(event.target.value)} />
              </label>
              <label className="field">
                密码
                <Input.Password autoComplete="current-password" placeholder="请输入您的密码" value={password} disabled={loading} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <Button type="primary" htmlType="submit" loading={loading} block>登录</Button>
            </form>
          )}
        </Flex>
      </Card>
    </section>
  );
}
