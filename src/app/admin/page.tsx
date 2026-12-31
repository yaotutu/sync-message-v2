'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, Flex } from 'antd';
import { logout } from '@/lib/utils/auth';
import FooterSettings from '@/components/FooterSettings';
import CardReceptionSettings from '@/components/CardReceptionSettings';
import NavigationCard from '@/components/NavigationCard';

export default function AdminPage() {
  const router = useRouter();

  return (
    <section className="page page-stack">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <h1 className="page-heading">管理后台</h1>
        <Button onClick={() => { logout(); router.push('/'); }}>退出登录</Button>
      </Flex>
      <Card title="功能导航">
        <div className="nav-grid">
          <NavigationCard href="/admin/users" title="用户管理" description="创建用户、管理权限和账号设置" />
        </div>
      </Card>
      <FooterSettings scope="admin" />
      <CardReceptionSettings scope="admin" />
    </section>
  );
}
