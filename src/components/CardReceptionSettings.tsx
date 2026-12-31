'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Card, InputNumber, Skeleton } from 'antd';
import { userApi } from '@/lib/utils/api-client';

type Settings = { defaultMinutes: number; userMinutes?: number | null };
type Response = { success: true; data: Settings } | { success: false; message?: string };

export default function CardReceptionSettings({ scope }: { scope: 'admin' | 'user' }) {
  const platform = scope === 'admin';
  const endpoint = `/api/${scope}/card-reception`;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    userApi.get<Response>(endpoint).then((response) => {
      if (!active) return;
      if (response.success) {
        setSettings(response.data);
        setMinutes(platform ? response.data.defaultMinutes : response.data.userMinutes ?? null);
      } else {
        setFeedback({ kind: 'error', text: response.message || '加载接收时长失败' });
      }
    }).catch(() => {
      if (active) setFeedback({ kind: 'error', text: '加载接收时长失败，请检查网络连接' });
    });
    return () => { active = false; };
  }, [endpoint, platform]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const value = platform ? { defaultMinutes: minutes } : { userMinutes: minutes };
      const response = await userApi.patch<Response>(endpoint, value);
      if (response.success) {
        setSettings(response.data);
        setFeedback({ kind: 'success', text: '接收时长已保存' });
      } else {
        setFeedback({ kind: 'error', text: response.message || '保存接收时长失败' });
      }
    } catch {
      setFeedback({ kind: 'error', text: '保存接收时长失败，请检查网络连接' });
    } finally {
      setSaving(false);
    }
  }

  const label = platform ? '系统默认接收时长（分钟）' : '自定义接收时长（分钟）';
  return (
    <Card title="卡密接收时长">
      <div className="page-stack">
        {feedback && <Alert type={feedback.kind} title={feedback.text} showIcon />}
        {settings ? (
          <form className="page-stack" onSubmit={save}>
            <label className="field">
              {label}
              <InputNumber aria-label={label} value={minutes} onChange={setMinutes}
                min={1} precision={0} disabled={saving}
                placeholder={platform ? undefined : String(settings.defaultMinutes)} />
            </label>
            <div>{platform ? '用于未设置自定义时长的用户新发的卡密。' : `留空使用系统默认值（${settings.defaultMinutes} 分钟）。修改只影响新发的卡密。`}</div>
            <div><Button type="primary" htmlType="submit" loading={saving} disabled={platform && minutes === null}>保存接收时长</Button></div>
          </form>
        ) : !feedback && <Skeleton active />}
      </div>
    </Card>
  );
}
