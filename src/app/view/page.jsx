'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Alert, Button } from 'antd';
import Footer from '@/components/Footer';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { cardMessageQuery, extractVerificationCode, fetchMessageData } from './utils/messageUtils';
import {
    HeaderCard,
    HelpInfoCard,
    MessageContent,
    CodeDialog,
    LoadingState,
    ErrorState,
    EmptyState
} from './components';

function ViewPageContent() {
    const searchParams = useSearchParams();
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [data, setData] = useState(null);
    const [copyStatus, setCopyStatus] = useState({ phone: '', code: '' });
    const [codeDialogOpen, setCodeDialogOpen] = useState(false);
    const [lastCode, setLastCode] = useState(null);
    const [reconnecting, setReconnecting] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const cardKey = searchParams.get('cardKey');
    const appName = searchParams.get('appName');
    const phone = searchParams.get('phone');
    const query = cardKey && appName ? cardMessageQuery({ cardKey, appName, phone }) : null;

    useEffect(() => {
        const abort = new AbortController();
        let events;
        const terminal = (result) => !result.success || result.message || result.receiveClosed || result.isExpired;

        function showResult(result) {
            if (result.success) setData(result);
            else setError(result.error || '加载失败');
        }

        async function load() {
            if (!query) {
                setError('无效的链接参数');
                setIsLoading(false);
                return;
            }

            setIsLoading(true);
            setError('');
            setData(null);
            setReconnecting(false);
            try {
                const result = await fetchMessageData(query, abort.signal);
                if (abort.signal.aborted) return;
                showResult(result);
                if (terminal(result)) return;

                events = new EventSource(`/api/public/messages/stream?${query}`);
                events.onmessage = ({ data }) => {
                    if (abort.signal.aborted) return;
                    const update = JSON.parse(data);
                    setReconnecting(false);
                    showResult(update);
                    if (terminal(update)) events.close();
                };
                events.onerror = () => {
                    if (!abort.signal.aborted) setReconnecting(true);
                };
            } catch {
                if (!abort.signal.aborted) setError('加载失败，请检查网络连接');
            } finally {
                if (!abort.signal.aborted) setIsLoading(false);
            }
        }

        void load();
        return () => {
            abort.abort();
            events?.close();
        };
    }, [query, attempt]);

    // 检测验证码获取到后弹窗
    useEffect(() => {
        if (data && data.message) {
            const code = extractVerificationCode(data.message) || data.message;
            if (code && code !== lastCode) {
                setLastCode(code);
                setCodeDialogOpen(true);
            }
        }
    }, [data, lastCode]);

    const handleCopy = async (text, type) => {
        await copyToClipboard(
            text,
            () => {
                setCopyStatus(prev => ({
                    ...prev,
                    [type]: '复制成功!'
                }));
                setTimeout(() => {
                    setCopyStatus(prev => ({
                        ...prev,
                        [type]: ''
                    }));
                }, 2000);
            },
            () => {
                setCopyStatus(prev => ({
                    ...prev,
                    [type]: '复制失败'
                }));
            }
        );
    };

    // 渲染不同状态
    if (isLoading) {
        return <LoadingState />;
    }

    if (error || (data && data.isExpired)) {
        return (
            <ErrorState
                error={error}
                isExpired={data?.isExpired}
                expiryDays={data?.expiryDays}
            />
        );
    }

    if (!data) {
        return <EmptyState />;
    }

    const { message, firstUsedAt } = data;
    const codeLoading = !message && !data.receiveClosed;

    // 提取验证码
    const verificationCode = message ? extractVerificationCode(message) : null;
    const displayContent = verificationCode || message || '未找到验证码';

    return (
        <section className="page page-narrow page-stack">
            <HeaderCard appName={appName} firstUsedAt={firstUsedAt} expiryDays={data.expiryDays}
                isExpired={data.isExpired} rawMessage={data.rawMessage} receiveUntil={data.receiveUntil} />
            {reconnecting && <Alert type="warning" showIcon title="连接中断，正在尝试重连"
                action={<Button onClick={() => setAttempt((value) => value + 1)}>立即重连</Button>} />}
            {data.receiveClosed && !message ? (
                <Alert type="info" showIcon title="接收已截止" />
            ) : (
                <MessageContent phone={phone} displayContent={displayContent} verificationCode={verificationCode}
                    copyStatus={copyStatus} onCopy={handleCopy} codeLoading={codeLoading} />
            )}
            {!data.receiveClosed && <HelpInfoCard />}
            <Footer cardKey={cardKey} />
            <CodeDialog open={codeDialogOpen} onClose={() => setCodeDialogOpen(false)} code={lastCode} />
        </section>
    );
}

export default function ViewPage() {
    return (
        <Suspense fallback={<LoadingState />}>
            <ViewPageContent />
        </Suspense>
    );
}
