'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Card, Flex, Input, Skeleton, Switch } from 'antd';
import { userApi } from '@/lib/utils/api-client';

type Settings = { enabled: boolean; content: string };
type SettingsResponse = { success: true; data: Settings } | { success: false; message?: string };

export default function FooterSettings({ scope }: { scope: 'admin' | 'user' }) {
  const endpoint = `/api/${scope}/footer-settings`;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    userApi.get<SettingsResponse>(endpoint).then((response) => {
      if (!active) return;
      if (response.success) setSettings(response.data);
      else setError(response.message || '加载底部设置失败');
    }).catch(() => {
      if (active) setError('加载底部设置失败，请检查网络连接');
    });

    return () => { active = false; };
  }, [endpoint]);

  function update(nextSettings: Settings) {
    setSettings(nextSettings);
    setSuccess(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!settings || saving) return;

    setSaving(true);
    setError('');
    setSuccess(false);
    try {
      const response = await userApi.patch<SettingsResponse>(endpoint, settings);
      if (response.success) {
        setSettings(response.data);
        setSuccess(true);
      } else {
        setError(response.message || '保存底部设置失败');
      }
    } catch {
      setError('保存底部设置失败，请检查网络连接');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={scope === 'admin' ? '平台底部广告' : '买家页底部'}>
      <div className="page-stack">
        {error && <Alert showIcon type="error" title={error} />}
        {success && <Alert showIcon type="success" title="底部设置已保存" />}
        {settings ? (
          <form className="page-stack" onSubmit={save}>
            <Flex align="center" gap="small">
              <Switch aria-label="显示底部" checked={settings.enabled} disabled={saving}
                onChange={(enabled) => update({ ...settings, enabled })} />
              <span>显示底部</span>
            </Flex>
            <label className="field">
              底部内容
              <Input.TextArea rows={3} maxLength={500} value={settings.content} disabled={saving}
                onChange={(event) => update({ ...settings, content: event.target.value })} />
            </label>
            <div><Button type="primary" htmlType="submit" loading={saving}>保存底部设置</Button></div>
          </form>
        ) : !error && <Skeleton active paragraph={{ rows: 2 }} />}
      </div>
    </Card>
  );
}
