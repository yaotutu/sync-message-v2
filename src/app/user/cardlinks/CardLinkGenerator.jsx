import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, Checkbox, Flex, Input, Select, Typography } from 'antd';
import { userApi } from '@/lib/utils/api-client';
import { copyToClipboard } from '@/lib/utils/clipboard';

const loopOptions = [
  { value: 'sequence', label: '顺序循环' },
  { value: 'group', label: '分组循环' },
];

function isValidPhone(phone) {
  return /^1\d{10}$/.test(phone);
}

export default function CardLinkGenerator({
  type, templates, templateError, emailOptions, tags, isLoading,
  onManageTags, onGenerating, onGenerated, showAlertDialog,
}) {
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [phones, setPhones] = useState(['']);
  const [emails, setEmails] = useState([]);
  const [groupCountInput, setGroupCountInput] = useState('1');
  const [expiryDays, setExpiryDays] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [loopMode, setLoopMode] = useState('sequence');
  const [error, setError] = useState('');
  const accountLabel = type === 'email' ? '邮箱' : '手机号';

  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('cached_phones'));
      if (Array.isArray(cached) && cached.length && cached.every((phone) => typeof phone === 'string')) {
        setPhones(cached);
      }
    } catch {
      // Ignore a malformed or unavailable local cache.
    }
  }, []);

  function savePhones(nextPhones) {
    setPhones(nextPhones);
    try {
      localStorage.setItem('cached_phones', JSON.stringify(nextPhones.filter((phone) => phone.trim())));
    } catch {
      // The form still works when storage is unavailable.
    }
  }

  function addPhoneInput() {
    setPhones([...phones, '']);
  }

  function removePhoneInput(index) {
    if (phones.length > 1) savePhones(phones.filter((_, position) => position !== index));
  }

  function updatePhone(index, value) {
    savePhones(phones.map((phone, position) => position === index ? value : phone));
  }

  function updateGroupCount() {
    const count = parseInt(groupCountInput, 10);
    if (Number.isNaN(count) || count < 1) setGroupCountInput('1');
  }

  async function generateCards() {
    if (!selectedTemplate) {
      setError('请选择应用模板');
      return;
    }

    let accounts = emails;
    if (type !== 'email') {
      const suppliedPhones = phones.filter((phone) => phone.trim());
      if (suppliedPhones.some((phone) => !isValidPhone(phone))) {
        setError('请检查输入的手机号格式');
        return;
      }
      if (!suppliedPhones.length) {
        setError('请至少输入一个有效手机号');
        return;
      }
      accounts = suppliedPhones;
    }

    const template = templates.find(({ id }) => id === selectedTemplate);
    if (!template?.name) {
      setError('无法获取所选模板的名称');
      return;
    }

    const groupCount = Math.max(1, parseInt(groupCountInput, 10) || 1);
    const repeatedAccounts = loopMode === 'group'
      ? accounts.flatMap((account) => Array(groupCount).fill(account))
      : Array(groupCount).fill(accounts).flat();

    onGenerating(true);
    setError('');
    try {
      const results = await Promise.all(repeatedAccounts.map((account) =>
        userApi.post('/api/user/cardlinks', {
          appName: template.name,
          phone: account,
          templateId: selectedTemplate,
          expiryDays: expiryDays.trim() || undefined,
          tags: selectedTags,
          type,
        }),
      ));
      const failure = results.find((result) => !result.success);
      if (failure) {
        setError(`创建卡链接部分失败: ${failure.message}`);
        return;
      }

      const copied = await copyToClipboard(results.map((result) => result.data.url).join('\n'));
      if (copied) {
        showAlertDialog('成功', `已成功生成 ${results.length} 个链接并复制到剪贴板！`, 'success');
      } else {
        showAlertDialog('提示', '链接生成成功，但复制到剪贴板失败，请手动复制。', 'warning');
      }
      setSelectedTemplate('');
      await onGenerated();
    } catch {
      setError('生成卡密链接失败，请检查网络连接');
    } finally {
      onGenerating(false);
    }
  }

  return (
    <Card title="生成设置">
      <div className="page-stack">
        <div className="field">
          <label htmlFor="card-template">选择应用模板</label>
          <Select id="card-template" placeholder={templates.length ? '请选择应用' : '暂无可用模板'}
            options={templates.map(({ id, name, description }) => ({
              value: id,
              label: description ? `${name} - ${description}` : name,
            }))}
            value={selectedTemplate || undefined} onChange={setSelectedTemplate}
            disabled={!templates.length} virtual={templates.length > 100} />
        </div>
        {type === 'email' ? (
          <div className="field">
            <Typography.Text strong>邮箱列表</Typography.Text>
            {emailOptions.length ? (
              <Checkbox.Group value={emails} onChange={setEmails} options={emailOptions} />
            ) : <Link href="/user/emails">请先绑定邮箱</Link>}
          </div>
        ) : (
          <div className="field">
            <Typography.Text strong>手机号列表</Typography.Text>
            {phones.map((phone, index) => (
              <Flex key={index} gap="small">
                <Input value={phone} onChange={(event) => updatePhone(index, event.target.value)}
                  status={phone && !isValidPhone(phone) ? 'error' : undefined}
                  aria-label={`手机号 ${index + 1}`} placeholder="请输入手机号（11位数字，以1开头）" />
                <Button danger onClick={() => removePhoneInput(index)} disabled={phones.length === 1 || isLoading}>移除</Button>
              </Flex>
            ))}
            <div><Button onClick={addPhoneInput} disabled={isLoading}>添加手机号</Button></div>
            <Typography.Text type="secondary">有效手机号数量：{phones.filter(isValidPhone).length}</Typography.Text>
          </div>
        )}
        <div className="nav-grid">
          <div className="field">
            <label htmlFor="loop-mode">循环模式</label>
            <Select id="loop-mode" value={loopMode} options={loopOptions} onChange={setLoopMode} virtual={false} />
            <Typography.Text type="secondary">顺序循环 ABCABC，分组循环 AABBCC</Typography.Text>
          </div>
          <label className="field">
            生成组数
            <Input type="number" min={1} value={groupCountInput} onChange={(event) => setGroupCountInput(event.target.value)}
              onBlur={updateGroupCount} disabled={isLoading} />
            <Typography.Text type="secondary">组数 × {accountLabel}数量 = 链接数</Typography.Text>
          </label>
          <label className="field">
            过期天数
            <Input type="number" min={1} value={expiryDays} placeholder="过期天数"
              onChange={(event) => setExpiryDays(event.target.value)} disabled={isLoading} />
          </label>
        </div>
        <div className="field">
          <label htmlFor="card-tags">选择标签</label>
          <Select id="card-tags" mode="multiple" value={selectedTags} onChange={setSelectedTags} options={tags} placeholder="选择标签" />
          <div><Button onClick={onManageTags}>管理标签</Button></div>
        </div>
        {(error || templateError) && <Alert type="error" showIcon title={error || templateError} />}
        <div>
          <Button type="primary" onClick={generateCards} aria-label="生成卡密链接" aria-busy={isLoading}
            disabled={!templates.length} loading={isLoading}>生成卡密链接</Button>
        </div>
      </div>
    </Card>
  );
}
