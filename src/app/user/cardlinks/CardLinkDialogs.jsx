import { Alert, Button, Modal } from 'antd';
import ConfirmDialog from '@/components/ConfirmDialog';
import TagManagerDialog from '@/components/TagManagerDialog';

export default function CardLinkDialogs({
  confirmation, onCloseConfirmation, notice, onCloseNotice, managingTags, onCloseTags, onTagsChange,
}) {
  function handleConfirm() {
    onCloseConfirmation();
    void confirmation?.onConfirm();
  }

  return (
    <>
      <ConfirmDialog open={!!confirmation} title={confirmation?.title} content={confirmation?.message}
        onConfirm={handleConfirm} onCancel={onCloseConfirmation} />
      <Modal open={!!notice} title={notice?.title} onCancel={onCloseNotice}
        footer={<Button type="primary" onClick={onCloseNotice}>确定</Button>}>
        {notice && <Alert showIcon type={notice.severity} title={<span className="wrap-text">{notice.message}</span>} />}
      </Modal>
      <TagManagerDialog open={managingTags} onClose={onCloseTags} onTagsChange={onTagsChange} />
    </>
  );
}
