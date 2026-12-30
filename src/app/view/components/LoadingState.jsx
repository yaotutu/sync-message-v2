import { Card, Skeleton } from 'antd';

export default function LoadingState() {
  return <div className="page page-narrow"><Card aria-label="正在加载卡密"><Skeleton active /></Card></div>;
}
