'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Empty, Flex, Input, Modal, Tag } from 'antd';
import { userApi } from '@/lib/utils/api-client';

export default function TagManagerDialog({ open, onClose, onTagsChange }) {
    const [tags, setTags] = useState([]);
    const [newTag, setNewTag] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // 加载用户标签
    useEffect(() => {
        if (open) {
            loadUserTags();
        }
    }, [open]);

    const loadUserTags = async () => {
        try {
            const data = await userApi.get('/api/user/profile');
            if (data.success) {
                setTags(data.data.cardLinkTags || []);
            }
        } catch {
            setError('加载标签失败');
        }
    };

    // 添加新标签
    const addNewTag = async () => {
        if (!newTag.trim()) {
            setError('标签不能为空');
            return;
        }

        if (newTag.length > 50) {
            setError('标签长度不能超过50个字符');
            return;
        }

        if (tags.includes(newTag.trim())) {
            setError('标签已存在');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const updatedTags = [...tags, newTag.trim()];
            const data = await userApi.patch('/api/user/profile', {
                cardLinkTags: updatedTags
            });

            if (data.success) {
                setTags(updatedTags);
                setNewTag('');
                onTagsChange(updatedTags);
            } else {
                setError(data.message || '添加标签失败');
            }
        } catch {
            setError('添加标签失败，请检查网络连接');
        } finally {
            setLoading(false);
        }
    };

    // 删除标签
    const removeTag = async (tagToRemove) => {
        setLoading(true);
        setError('');

        try {
            const updatedTags = tags.filter(tag => tag !== tagToRemove);
            const data = await userApi.patch('/api/user/profile', {
                cardLinkTags: updatedTags
            });

            if (data.success) {
                setTags(updatedTags);
                onTagsChange(updatedTags);
            } else {
                setError(data.message || '删除标签失败');
            }
        } catch {
            setError('删除标签失败，请检查网络连接');
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        setNewTag('');
        setError('');
        onClose();
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter') {
            addNewTag();
        }
    };

    return (
        <Modal open={open} title="标签管理" onCancel={handleClose}
            footer={<Button onClick={handleClose} disabled={loading}>关闭</Button>}>
            <div className="page-stack">
                {error && <Alert showIcon type="error" title={error} closable={{ onClose: () => setError('') }} />}
                <label className="field">
                    添加新标签
                    <Input value={newTag} onChange={(event) => setNewTag(event.target.value)}
                        onPressEnter={handleKeyPress} placeholder="输入新标签名称" disabled={loading} />
                </label>
                <div><Button type="primary" onClick={addNewTag} disabled={!newTag.trim() || loading}>添加</Button></div>
                {tags.length ? (
                    <Flex gap="small" wrap>
                        {tags.map((tag) => (
                            <Tag key={tag} closable={!loading} onClose={(event) => {
                                event.preventDefault();
                                void removeTag(tag);
                            }}>{tag}</Tag>
                        ))}
                    </Flex>
                ) : <Empty description="暂无标签，请添加新标签" />}
            </div>
        </Modal>
    );
}
