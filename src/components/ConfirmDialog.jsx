'use client';

import { Modal } from 'antd';

export default function ConfirmDialog({
  open,
  title = '确认操作',
  content = '确定要执行此操作吗？',
  onConfirm,
  onCancel,
  confirmText = '确认',
  cancelText = '取消',
  confirmColor = 'error',
}) {
  return (
    <Modal
      open={open}
      title={title}
      onOk={onConfirm}
      onCancel={onCancel}
      okText={confirmText}
      cancelText={cancelText}
      okButtonProps={{ danger: confirmColor === 'error' }}
    >
      <div className="wrap-text">{content}</div>
    </Modal>
  );
}
