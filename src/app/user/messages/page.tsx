'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Alert, Button, Input, Table, Tag, type TableProps } from 'antd';
import { userApi } from '@/lib/utils/api-client';
import { copyToClipboard } from '@/lib/utils/clipboard';
import styles from './messages.module.css';

type Message = {
  id: number;
  smsContent: string;
  smsReceivedAt: string | number;
  sourceType: string;
  senderPhone: string | null;
  sourceApp: string | null;
};

const pageSize = 20;
const sourceOptions = [
  { value: 'all', label: '全部消息' },
  { value: 'sms', label: '短信' },
  { value: 'email', label: '邮件' },
] as const;

type Query = {
  page: number;
  search: string;
  source: (typeof sourceOptions)[number]['value'];
};

type MessagesResponse =
  | { success: true; data: Message[]; pagination: { total: number } }
  | { success: false; message?: string };

const emptyResult = { messages: [] as Message[], total: 0 };

function formatSender(sender: string | null) {
  if (!sender) return '未知设备';
  return sender.match(/^SIM\d+_(\d+)/)?.[1] ?? sender;
}

function formatTimestamp(timestamp: Message['smsReceivedAt']) {
  const date = new Date(Number(timestamp));
  if (!timestamp || Number.isNaN(date.getTime())) return '未知时间';

  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function MessagesPage() {
  const [query, setQuery] = useState<Query>({ page: 1, search: '', source: 'all' });
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState(emptyResult);
  const [error, setError] = useState('');
  const [copyNotice, setCopyNotice] = useState<{ id: number; success: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(query.page),
      pageSize: String(pageSize),
      _t: String(Date.now()),
    });
    if (query.search) params.set('search', query.search);
    if (query.source !== 'all') params.set('sourceType', query.source);

    userApi.get<MessagesResponse>(`/api/user/messages?${params}`)
      .then((response) => {
        if (!active) return;
        if (response.success) {
          setResult({ messages: response.data, total: response.pagination.total });
        } else {
          setResult(emptyResult);
          setError(response.message || '加载消息失败');
        }
      })
      .catch(() => {
        if (!active) return;
        setResult(emptyResult);
        setError('加载消息失败，请检查网络连接');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [query]);

  function load(nextQuery: Query) {
    setError('');
    setCopyNotice(null);
    setLoading(true);
    setQuery(nextQuery);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    load({ ...query, page: 1, search: draft });
  }

  async function copyMessage(message: Message) {
    const success = await copyToClipboard(message.smsContent);
    setCopyNotice({ id: message.id, success });
  }

  const columns: TableProps<Message>['columns'] = [
    {
      title: '消息内容',
      key: 'content',
      render: (_, item) => (
        <div>
          <div className={styles.content}>{item.smsContent || '无内容'}</div>
          {item.smsContent && (
            <Button type="link" size="small" onClick={() => void copyMessage(item)}>
              复制消息
            </Button>
          )}
          {copyNotice?.id === item.id && (
            <span role="status">{copyNotice.success ? '已复制' : '复制失败'}</span>
          )}
        </div>
      ),
    },
    {
      title: '来源',
      dataIndex: 'sourceType',
      width: 96,
      render: (source: string) => {
        switch (source?.toUpperCase()) {
          case 'SMS': return <Tag>短信</Tag>;
          case 'EMAIL': return <Tag>邮件</Tag>;
          default: return <Tag>{source || '未知'}</Tag>;
        }
      },
    },
    {
      title: '发件方',
      key: 'sender',
      width: 192,
      render: (_, item) => (
        <div className={styles.content}>
          {formatSender(item.senderPhone)}
          {item.sourceApp && <div>应用：{item.sourceApp}</div>}
        </div>
      ),
    },
    {
      title: '接收时间',
      key: 'receivedAt',
      width: 146,
      render: (_, item) => (
        <>
          <div>{formatTimestamp(item.smsReceivedAt)}</div>
          <small>ID：{item.id}</small>
        </>
      ),
    },
  ];

  return (
    <section className={styles.inbox}>
      <header className={styles.header}>
        <h1>我的消息</h1>
        <Link href="/user">返回用户中心</Link>
      </header>
      <form className={styles.search} onSubmit={search}>
        <Input
          aria-label="搜索消息内容"
          placeholder="搜索消息内容..."
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="primary" htmlType="submit">搜索</Button>
        {(draft || query.search) && (
          <Button onClick={() => {
            setDraft('');
            load({ ...query, page: 1, search: '' });
          }}>清除搜索</Button>
        )}
        <Button onClick={() => load({ ...query, page: 1 })}>刷新</Button>
      </form>
      <div className={styles.filters} role="group" aria-label="消息类型">
        {sourceOptions.map(({ value, label }) => (
          <Button
            key={value}
            type={query.source === value ? 'primary' : 'default'}
            aria-pressed={query.source === value}
            onClick={() => load({ ...query, page: 1, source: value })}
          >
            {label}
          </Button>
        ))}
      </div>
      {error && <Alert type="error" title={error} showIcon />}
      <Table<Message>
        rowKey="id"
        columns={columns}
        dataSource={result.messages}
        loading={loading}
        locale={{ emptyText: '暂无消息' }}
        scroll={{ x: 680 }}
        pagination={{
          current: query.page,
          pageSize,
          total: result.total,
          hideOnSinglePage: true,
          showSizeChanger: false,
          onChange: (page) => load({ ...query, page }),
        }}
      />
    </section>
  );
}
