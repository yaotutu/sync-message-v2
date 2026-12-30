import { Card, Empty } from 'antd';

export default function EmptyState() {
  return <div className="page page-narrow"><Card><Empty description="暂无消息" /></Card></div>;
}
