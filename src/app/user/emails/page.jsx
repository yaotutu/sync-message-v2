'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Empty, Flex, Input, Spin } from 'antd';
import ConfirmDialog from '@/components/ConfirmDialog';
import { userApi } from '@/lib/utils/api-client';
import { copyToClipboard } from '@/lib/utils/clipboard';

export default function EmailsPage() {
  const [emails, setEmails] = useState([]);
  const [newEmail, setNewEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmDialog, setConfirmDialog] = useState({ 
    open: false, 
    title: '', 
    message: '', 
    onConfirm: null 
  });

  const router = useRouter();

  // 加载邮箱列表
  const loadEmails = async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await userApi.get('/api/user/emails');
      if (response.success) {
        setEmails(response.data.emails);
      } else {
        setError(response.message || '加载邮箱列表失败');
      }
    } catch (err) {
      console.error('加载邮箱列表失败:', err);
      setError('加载邮箱列表失败，请检查网络连接');
    } finally {
      setIsLoading(false);
    }
  };

  // 添加邮箱
  const addEmail = async () => {
    if (!newEmail.trim()) {
      setError('请输入邮箱地址');
      return;
    }

    if (!newEmail.includes('@')) {
      setError('请输入有效的邮箱地址');
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const response = await userApi.post('/api/user/emails', {
        email: newEmail.trim()
      });
      if (response.success) {
        setNewEmail('');
        setSuccess('邮箱添加成功');
        await loadEmails();
      } else {
        setError(response.message || '添加邮箱失败');
      }
    } catch (err) {
      console.error('添加邮箱失败:', err);
      setError('添加邮箱失败，请检查网络连接');
    } finally {
      setIsLoading(false);
    }
  };

  // 删除邮箱
  const deleteEmail = (emailToDelete) => {
    setConfirmDialog({
      open: true,
      title: '确认删除',
      message: `确定要删除邮箱 ${emailToDelete} 吗？`,
      onConfirm: async () => {
        try {
          setIsLoading(true);
          const response = await userApi.delete('/api/user/emails', {
            email: emailToDelete
          }, {
            headers: {
              'Content-Type': 'application/json'
            }
          });
          if (response.success) {
            setSuccess('邮箱删除成功');
            await loadEmails();
          } else {
            setError(response.message || '删除邮箱失败');
          }
        } catch (err) {
          console.error('删除邮箱失败:', err);
          setError('删除邮箱失败，请检查网络连接');
        } finally {
          setIsLoading(false);
        }
      }
    });
  };

  // 复制所有邮箱
  const copyAllEmails = async () => {
    const success = await copyToClipboard(
      emails.join('\n'),
      () => setSuccess('已复制所有邮箱到剪贴板'),
      () => setError('复制失败，请手动复制')
    );
    if (!success) {
      setError('复制失败，请手动复制');
    }
  };

  // 初始化加载
  useEffect(() => {
    loadEmails();
  }, []);

  // 关闭对话框
  const closeConfirmDialog = () => {
    setConfirmDialog({ ...confirmDialog, open: false });
  };

  // 关闭成功提示
  const handleSuccessClose = () => {
    setSuccess('');
  };

  // 关闭错误提示
  const handleErrorClose = () => {
    setError('');
  };

  return (
    <section className="page page-narrow page-stack">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <h1 className="page-heading">邮箱绑定</h1>
        <Button onClick={() => router.push('/user')}>返回用户中心</Button>
      </Flex>
      {error && <Alert showIcon type="error" title={error} closable={{ onClose: handleErrorClose }} />}
      {success && <Alert showIcon type="success" title={success} closable={{ onClose: handleSuccessClose }} />}
      <Card title="添加邮箱">
        <form className="page-stack" onSubmit={(event) => { event.preventDefault(); void addEmail(); }}>
          <label className="field">
            新邮箱地址
            <Input value={newEmail} onChange={(event) => setNewEmail(event.target.value)} disabled={isLoading} />
          </label>
          <div><Button type="primary" htmlType="submit" disabled={isLoading}>添加</Button></div>
        </form>
      </Card>
      <Card title="已绑定邮箱" extra={
        <Flex gap="small" wrap>
          <Button onClick={loadEmails} disabled={isLoading}>刷新</Button>
          <Button onClick={copyAllEmails} disabled={isLoading || !emails.length}>复制全部</Button>
        </Flex>
      }>
        <Spin spinning={isLoading}>
          {emails.length ? (
            <div className="page-stack">
              {emails.map((email) => (
                <Flex key={email} align="center" justify="space-between" gap="small" wrap>
                  <span className="wrap-text">{email}</span>
                  <Button danger onClick={() => deleteEmail(email)} disabled={isLoading}>删除</Button>
                </Flex>
              ))}
            </div>
          ) : <Empty description="暂无绑定邮箱，请添加" />}
        </Spin>
      </Card>
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        content={confirmDialog.message}
        onConfirm={async () => { closeConfirmDialog(); await confirmDialog.onConfirm?.(); }}
        onCancel={closeConfirmDialog}
      />
    </section>
  );
}
