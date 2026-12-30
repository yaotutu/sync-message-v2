import 'antd/dist/reset.css';
import './globals.css';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { Layout } from 'antd';
import UiProvider from '@/components/UiProvider';

export const metadata = {
  title: '消息同步管理系统',
  description: '管理和同步消息的系统',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>
        <AntdRegistry>
          <UiProvider>
            <Layout style={{ minHeight: '100dvh' }}>
              <main className="site-main">{children}</main>
            </Layout>
          </UiProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
