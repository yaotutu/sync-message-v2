import { Button, Flex, Spin, Typography } from 'antd';

export default function CodeSection({ displayContent, verificationCode, copyStatus, onCopy, codeLoading }) {
  return (
    <Flex vertical gap="small">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <Typography.Text strong>{verificationCode ? '验证码' : '信息内容'}</Typography.Text>
        <Button type="primary" onClick={() => onCopy(displayContent, 'code')}
          disabled={!displayContent || codeLoading}>
          {copyStatus.code || (verificationCode ? '复制验证码' : '复制内容')}
        </Button>
      </Flex>
      {codeLoading ? (
        <Flex align="center" gap="small" role="status"><Spin size="small" />正在获取验证码，请稍候...</Flex>
      ) : (
        <Typography.Text code className="wrap-text">{displayContent}</Typography.Text>
      )}
    </Flex>
  );
}
