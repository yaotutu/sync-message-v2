import { Alert } from 'antd';

export default function ErrorState({ error, isExpired, expiryDays }) {
  return (
    <div className="page page-narrow">
      <Alert showIcon type={isExpired ? 'warning' : 'error'}
        title={isExpired ? '卡密已过期' : error}
        description={isExpired && <>此卡密链接已超过有效期。{expiryDays ? `有效期：${expiryDays} 天` : ''}</>} />
    </div>
  );
}
