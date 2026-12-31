import { Card, Descriptions } from 'antd';
import { formatTimestamp, calculateExpiryTime, calculateRemainingDays } from '@/lib/utils/type-conversion.js';

export default function HeaderCard({ appName, firstUsedAt, expiryDays, isExpired, rawMessage, receiveUntil }) {
  const items = [{ key: 'receiveUntil', label: '接收截止时间', children: formatTimestamp(receiveUntil) }];
  if (firstUsedAt) items.push({ key: 'used', label: '首次使用时间', children: formatTimestamp(firstUsedAt) });
  if (expiryDays) {
    items.push({ key: 'days', label: '有效期', children: `${expiryDays} 天` });
    if (firstUsedAt) {
      items.push({ key: 'expiry', label: '过期时间', children: formatTimestamp(calculateExpiryTime(firstUsedAt, expiryDays)) });
      if (!isExpired) items.push({ key: 'remaining', label: '剩余时间', children: `${calculateRemainingDays(firstUsedAt, expiryDays)} 天` });
    }
  }
  if (rawMessage?.systemReceivedAt) {
    items.push({ key: 'received', label: '验证码到达时间', children: formatTimestamp(rawMessage.systemReceivedAt) });
  }

  return (
    <Card title={<h1 className="page-heading wrap-text">{appName}</h1>}>
      <Descriptions column={1} size="small" items={items} />
    </Card>
  );
}
