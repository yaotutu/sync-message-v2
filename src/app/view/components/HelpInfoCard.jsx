import { Card } from 'antd';

export default function HelpInfoCard() {
  return (
    <Card size="small" title="使用方法">
      <ol style={{ margin: 0, paddingInlineStart: '1.5rem' }}>
        <li>复制账号，在对应应用中选择验证码登录并请求验证码。</li>
        <li>返回本页等待验证码显示，复制后填回应用。</li>
      </ol>
    </Card>
  );
}
