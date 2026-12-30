import { Button, Flex, Typography } from 'antd';

export default function PhoneSection({ phone, copyStatus, onCopy }) {
  return (
    <Flex vertical gap="small">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <Typography.Text strong>手机号 / 电子邮箱</Typography.Text>
        <Button onClick={() => onCopy(phone, 'phone')} disabled={!phone}>
          {copyStatus.phone || '复制账号'}
        </Button>
      </Flex>
      <Typography.Text code className="wrap-text">{phone || '未填写账号'}</Typography.Text>
    </Flex>
  );
}
