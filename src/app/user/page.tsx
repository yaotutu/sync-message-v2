'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { logout } from '@/lib/utils/auth';
import { useAccountProfile } from '@/components/AccountAccess';
import NavigationCard from '@/components/NavigationCard';
import FooterSettings from '@/components/FooterSettings';
import ConfigDialog from '@/components/ConfigDialog';
import { Button, Card, Descriptions, Flex, Typography } from 'antd';

export default function UserPage() {
  const router = useRouter();
  const user = useAccountProfile();
  const [configDialogOpen, setConfigDialogOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  const handleOpenConfig = () => {
    setConfigDialogOpen(true);
  };

  const handleCloseConfig = () => {
    setConfigDialogOpen(false);
  };

  return (
    <section className="page page-stack">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <h1 className="page-heading">用户中心</h1>
        <Button onClick={handleLogout}>退出登录</Button>
      </Flex>
      <Card title="账号信息">
        <Descriptions column={1} size="small" items={[
          { key: 'username', label: '用户名', children: user.username },
          ...(user.webhookKey ? [{ key: 'key', label: 'Webhook 密钥', children: <Typography.Text className="wrap-text">{user.webhookKey}</Typography.Text> }] : []),
          ...(user.createdAt ? [{ key: 'createdAt', label: '创建时间', children: new Date(Number(user.createdAt)).toLocaleString() }] : []),
          ...(user.canManageTemplates ? [{ key: 'permissions', label: '权限', children: '模板管理' }] : []),
        ]} />
      </Card>
      <Card title="功能导航">
        <div className="nav-grid">
          <NavigationCard href="/user/emails" title="邮箱绑定" description="管理接收验证码的邮箱" />
          <NavigationCard href="/user/cardlinks?type=sms" title="短信卡密链接管理" description="生成和管理短信取码链接" />
          <NavigationCard href="/user/cardlinks?type=email" title="邮件卡密链接管理" description="生成和管理邮件取码链接" />
          <NavigationCard href="/user/messages" title="我的消息" description="查看收到的短信和邮件" />
          <NavigationCard href="/templates" title="应用模版" description={user.canManageTemplates ? '配置消息匹配规则' : '请联系管理员开通该权限'} disabled={!user.canManageTemplates} />
        </div>
      </Card>
      <Card title="短信转发器配置" extra={<Button onClick={handleOpenConfig}>查看配置文件</Button>}>
        将配置导入客户端后，即可同步收到的短信。
      </Card>
      {user.isPaid && <FooterSettings scope="user" />}
      <ConfigDialog open={configDialogOpen} onClose={handleCloseConfig} />
    </section>
  );
}
