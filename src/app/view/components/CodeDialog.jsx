import { Button, Modal, Typography } from 'antd';

export default function CodeDialog({ open, onClose, code }) {
  return (
    <Modal open={open} title="验证码已获取" onCancel={onClose} centered
      footer={<Button type="primary" onClick={onClose}>知道了</Button>}>
      <Typography.Title level={3} className="wrap-text" style={{ textAlign: 'center', margin: '16px 0' }}>
        {code}
      </Typography.Title>
    </Modal>
  );
}
