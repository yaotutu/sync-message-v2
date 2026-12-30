'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Descriptions, Flex, Modal, Spin } from 'antd';
import { userApi } from '@/lib/utils/api-client';
import { copyToClipboard } from '@/lib/utils/clipboard';

export default function ConfigDialog({ open, onClose }) {
    const [showSuccess, setShowSuccess] = useState(false);
    const [showError, setShowError] = useState(false);
    const [loading, setLoading] = useState(false);
    const [configData, setConfigData] = useState(null);
    const [error, setError] = useState('');

    // 获取Webhook Server地址
    const getWebhookServerUrl = () => {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
        return `${baseUrl}/api/webhook`;
    };

    // 获取APK下载地址
    const getApkDownloadUrl = () => {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
        return `${baseUrl}/sms-forwarder.apk`;
    };

    // 加载配置数据
    const loadConfigData = async () => {
        if (!open) return;

        setLoading(true);
        setError('');

        try {
            const response = await userApi.get('/api/user/config');

            if (response.success) {
                setConfigData(response.data);
            } else {
                setError(response.error || '获取配置信息失败');
            }
        } catch (err) {
            console.error('获取配置信息失败:', err);
            setError('获取配置信息失败，请检查网络连接');
        } finally {
            setLoading(false);
        }
    };

    // 当对话框打开时加载数据
    useEffect(() => {
        if (open) {
            loadConfigData();
        }
    }, [open]);

    // 复制配置文件
    const handleCopyConfig = async () => {
        if (!configData?.configJson) return;

        const success = await copyToClipboard(
            configData.configJson,
            () => setShowSuccess(true),
            () => setShowError(true)
        );
    };

    // 复制单个字段
    const handleCopyField = async (fieldValue) => {
        const success = await copyToClipboard(
            fieldValue,
            () => setShowSuccess(true),
            () => setShowError(true)
        );
    };

    // 复制Webhook Server地址
    const handleCopyWebhookUrl = async () => {
        const webhookUrl = getWebhookServerUrl();
        const success = await copyToClipboard(
            webhookUrl,
            () => setShowSuccess(true),
            () => setShowError(true)
        );
    };

    // 处理APK下载
    const handleDownloadApk = () => {
        const downloadUrl = getApkDownloadUrl();
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = 'sms-forwarder.apk';
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const copyableFields = [
        ['username', configData?.config?.username],
        ['webhookKey', configData?.config?.webhookKey],
        ['smsContent', '{{MSG}}'],
        ['sourceType', 'SMS'],
        ['smsReceivedAt', '{{RECEIVE_TIME}}'],
        ['timeFormat', 'iso'],
        ['senderPhone', '{{CARD_SLOT}}'],
    ];

    return (
        <Modal open={open} title="短信转发器配置" width={680} onCancel={onClose}
            footer={<Button onClick={onClose}>关闭</Button>}>
            <Spin spinning={loading}>
                <div className="page-stack">
                    {error && <Alert type="error" showIcon title={error} />}
                    {showSuccess && <Alert type="success" showIcon title="配置已复制到剪贴板" closable={{ onClose: () => setShowSuccess(false) }} />}
                    {showError && <Alert type="error" showIcon title="复制失败，请手动复制" closable={{ onClose: () => setShowError(false) }} />}
                    <Flex gap="small" wrap>
                        <Button onClick={handleDownloadApk}>下载 APK</Button>
                        <Button onClick={handleCopyWebhookUrl}>复制 Webhook 地址</Button>
                        <Button type="primary" onClick={handleCopyConfig} disabled={!configData?.configJson}>复制配置</Button>
                    </Flex>
                    <Descriptions column={1} size="small" items={[{
                        key: 'server', label: 'Webhook 地址', children: <span className="wrap-text">{getWebhookServerUrl()}</span>,
                    }]} />
                    {configData && (
                        <>
                            <pre className="code-block">{configData.configJson}</pre>
                            <Descriptions bordered size="small" column={1} items={copyableFields.map(([field, value]) => ({
                                key: field,
                                label: field,
                                children: (
                                    <Flex align="center" gap="small" wrap>
                                        <code className="wrap-text">{value}</code>
                                        <Button size="small" onClick={() => handleCopyField(value)} disabled={!value}>复制</Button>
                                    </Flex>
                                ),
                            }))} />
                        </>
                    )}
                </div>
            </Spin>
        </Modal>
    );
}
