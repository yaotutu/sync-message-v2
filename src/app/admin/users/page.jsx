'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Flex, Input, Switch, Table, Tag } from 'antd';
import ConfirmDialog from '@/components/ConfirmDialog';
import { isAccountActive, formatExpiryDate } from '@/lib/utils/account';
import { userApi } from '@/lib/utils/api-client';
import { copyToClipboard } from '@/lib/utils/clipboard';

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingExpiry, setEditingExpiry] = useState('');
  const [expiryInput, setExpiryInput] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  // 直接读取公共环境变量
  const showExpirationColumns = process.env.NEXT_PUBLIC_USER_EXPIRATION_ENABLED === 'true';

  useEffect(() => {
    loadUsers();
  }, []);

  // 加载用户列表
  const loadUsers = async () => {
    setLoading(true);
    setError('');

    try {
      const data = await userApi.get('/api/admin/users');

      if (data.success) {
        setUsers(data.data || []);
      } else {
        setError(data.message || '加载用户失败');
      }
    } catch (err) {
      console.error('加载用户错误:', err);
      setError('加载用户失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  // 添加用户
  const addUser = async () => {
    if (!newUsername.trim() || !newPassword.trim()) {
      setError('用户名和密码不能为空');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await userApi.post('/api/admin/users', {
        username: newUsername.trim(),
        password: newPassword.trim(),
        canManageTemplates: false, // 新用户默认没有模板管理权限
      });

      if (data.success) {
        setNewUsername('');
        setNewPassword('');
        loadUsers();
      } else {
        setError(data.message || '添加用户失败');
      }
    } catch (err) {
      console.error('添加用户错误:', err);
      setError('添加用户失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  // 删除用户
  const handleDeleteClick = (username) => {
    setUserToDelete(username);
    setDeleteDialogOpen(true);
  };

  const deleteUser = async () => {
    if (!userToDelete) {
      setDeleteDialogOpen(false);
      return;
    }

    // 确保关闭对话框后再执行删除操作
    setDeleteDialogOpen(false);
    await new Promise(resolve => setTimeout(resolve, 0)); // 确保状态更新完成

    setLoading(true);
    setError('');

    try {
      const data = await userApi.delete(`/api/admin/users/${userToDelete}`);

      if (data.success) {
        loadUsers();
      } else {
        setError(data.message || '删除用户失败');
      }
    } catch (err) {
      console.error('删除用户错误:', err);
      setError('删除用户失败，请检查网络连接');
    } finally {
      setLoading(false);
      setUserToDelete(null);
    }
  };

  const toggleTemplatePermission = async (username, currentValue) => {
    setLoading(true);
    setError('');

    try {
      const data = await userApi.patch(`/api/admin/users/${username}`, {
        canManageTemplates: !currentValue,
      });

      if (data.success) {
        loadUsers();
      } else {
        setError(data.message || '更新模板权限失败');
      }
    } catch (err) {
      console.error('更新模板权限错误:', err);
      setError('更新模板权限失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  const setPaidStatus = async (username, isPaid) => {
    setLoading(true);
    setError('');

    try {
      const result = await userApi.patch(`/api/admin/users/${encodeURIComponent(username)}`, { isPaid });
      if (result.success) await loadUsers();
      else setError(result.message || '更新付费状态失败');
    } catch {
      setError('更新付费状态失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  const saveExpiry = useCallback(
    async (username) => {
      if (expiryInput && !/^\d{8}$/.test(expiryInput)) {
        setError('有效期格式应为YYYYMMDD');
        return;
      }

      setLoading(true);
      setError('');

      try {
        const data = await userApi.patch(`/api/admin/users/${username}`, {
          expiryDate: expiryInput || null,
        });

        if (data.success) {
          setEditingExpiry('');
          setExpiryInput('');
          loadUsers();
        } else {
          setError(data.message || '更新有效期失败');
        }
      } catch (err) {
        console.error('更新有效期错误:', err);
        setError('更新有效期失败，请检查网络连接');
      } finally {
        setLoading(false);
      }
    },
    [expiryInput],
  );

  // 复制Webhook密钥
  const copyWebhookKey = async (webhookKey) => {
    const prevError = error;
    await copyToClipboard(
      webhookKey,
      () => setError('Webhook密钥已复制到剪贴板'),
      () => setError('复制失败，请手动复制'),
    );
    // 2秒后恢复原来的错误信息
    setTimeout(() => {
      setError(prevError);
    }, 2000);
  };

  function permissionColumn(title, field, toggle) {
    return {
      title,
      key: field,
      render: (_, user) => (
        <Switch checked={!!user[field]} checkedChildren="已启用" unCheckedChildren="已禁用"
          aria-label={user[field] ? '已启用' : '已禁用'}
          onChange={() => toggle(user.username, user[field])} disabled={loading} />
      ),
    };
  }

  const columns = [
    { title: '用户名', dataIndex: 'username' },
    {
      title: 'Webhook 密钥',
      dataIndex: 'webhookKey',
      render: (key) => (
        <Flex align="center" gap="small" wrap>
          <code className="wrap-text">{key}</code>
          <Button size="small" onClick={() => copyWebhookKey(key)}>复制</Button>
        </Flex>
      ),
    },
    permissionColumn('模板管理', 'canManageTemplates', toggleTemplatePermission),
    {
      title: '账号权益',
      key: 'isPaid',
      render: (_, user) => user.isAdmin ? '超级管理员' : (
        <Switch aria-label="付费账号" checked={user.isPaid} checkedChildren="付费" unCheckedChildren="免费"
          disabled={loading} onChange={(checked) => setPaidStatus(user.username, checked)} />
      ),
    },
    ...(showExpirationColumns ? [
      {
        title: '账号状态',
        key: 'active',
        render: (_, user) => {
          const active = isAccountActive(user.expiryDate);
          return <Tag color={active ? 'success' : 'error'}>{active ? '有效' : '无效'}</Tag>;
        },
      },
      {
        title: '有效期',
        key: 'expiry',
        render: (_, user) => editingExpiry === user.username ? (
          <Flex gap="small" wrap>
            <Input aria-label="有效期" value={expiryInput} placeholder="YYYYMMDD" onChange={(event) => setExpiryInput(event.target.value)} />
            <Button size="small" type="primary" onClick={() => saveExpiry(user.username)}>保存</Button>
            <Button size="small" onClick={() => { setEditingExpiry(''); setExpiryInput(''); }}>取消</Button>
          </Flex>
        ) : (
          <Flex align="center" gap="small" wrap>
            <span>{formatExpiryDate(user.expiryDate)}</span>
            <Button size="small" onClick={() => { setEditingExpiry(user.username); setExpiryInput(user.expiryDate || ''); }}>编辑</Button>
          </Flex>
        ),
      },
    ] : []),
    { title: '创建时间', dataIndex: 'createdAt', render: (value) => new Date(value).toLocaleString() },
    { title: '操作', key: 'actions', render: (_, user) => <Button size="small" danger onClick={() => handleDeleteClick(user.username)}>删除</Button> },
  ];

  return (
    <section className="page page-stack">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <h1 className="page-heading">用户管理</h1>
        <Flex gap="small"><Button onClick={() => router.push('/admin')}>返回</Button><Button onClick={loadUsers} disabled={loading}>刷新</Button></Flex>
      </Flex>
      {error && <Alert showIcon type={error.includes('已复制') ? 'success' : 'error'} title={error} />}
      <Card title="添加新用户">
        <form className="page-stack" onSubmit={(event) => { event.preventDefault(); void addUser(); }}>
          <div className="nav-grid">
            <label className="field">用户名<Input value={newUsername} onChange={(event) => setNewUsername(event.target.value)} disabled={loading} /></label>
            <label className="field">密码<Input.Password value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={loading} /></label>
          </div>
          <div><Button type="primary" htmlType="submit" disabled={loading}>添加用户</Button></div>
        </form>
      </Card>
      <Card title="用户列表">
        <Table rowKey="id" columns={columns} dataSource={users} loading={loading} pagination={false}
          scroll={{ x: 760 }} locale={{ emptyText: '暂无用户，请添加用户' }} />
      </Card>
      <ConfirmDialog open={deleteDialogOpen} title="确认删除" content={`确定要删除用户 ${userToDelete} 吗？`}
        onConfirm={deleteUser} onCancel={() => setDeleteDialogOpen(false)} />
    </section>
  );
}
