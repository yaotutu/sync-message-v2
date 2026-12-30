import { Card, Divider } from 'antd';
import PhoneSection from './PhoneSection';
import CodeSection from './CodeSection';

export default function MessageContent({ phone, displayContent, verificationCode, copyStatus, onCopy, codeLoading }) {
  return (
    <Card title="接收验证码">
      <PhoneSection phone={phone} copyStatus={copyStatus} onCopy={onCopy} />
      <Divider />
      <CodeSection displayContent={displayContent} verificationCode={verificationCode}
        copyStatus={copyStatus} onCopy={onCopy} codeLoading={codeLoading} />
    </Card>
  );
}
