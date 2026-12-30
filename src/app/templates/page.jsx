'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Empty, Flex, Input, Popconfirm, Select, Skeleton, Switch, Tag, Typography } from 'antd';
import { userApi } from '@/lib/utils/api-client';

const ruleModes = [
  { value: 'simple_include', label: '必须包含文本' },
  { value: 'simple_exclude', label: '不能包含文本' },
  { value: 'regex', label: '正则表达式匹配' },
];

const ruleLabels = {
  simple_include: '必须包含',
  simple_exclude: '不能包含',
  regex: '正则匹配',
  regex_exclude: '正则排除',
};

export default function TemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [currentTemplate, setCurrentTemplate] = useState(null);

  // 表单状态
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    isPublic: false
  });
  const [rules, setRules] = useState([]);

  useEffect(() => {
    loadTemplates();
  }, []);

  // 加载模板列表
  const loadTemplates = async () => {
    setLoading(true);
    setError('');

    try {
      const data = await userApi.get('/api/templates');

      if (data.success) {
        setTemplates(data.data || []);
      } else {
        setError(data.message || '加载模板失败');
      }
    } catch (err) {
      console.error('加载模板错误:', err);
      setError('加载模板失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  // 保存模板
  const saveTemplate = async () => {
    if (!formData.name.trim()) {
      setError('模板名称不能为空');
      return;
    }

    setLoading(true);
    setError('');

    try {
      let url = '/api/templates';
      let method = 'POST';
      let body = {
        ...formData,
        rules: rules
      };

      if (isEditing && currentTemplate) {
        url = '/api/templates';
        method = 'PATCH';
        body.id = currentTemplate.id;
      }

      const data =
        method === 'POST'
          ? await userApi.post(url, body)
          : await userApi.patch(url, body);

      if (data.success) {
        closeForm();
        loadTemplates();
      } else {
        setError(data.message || '保存模板失败');
      }
    } catch (err) {
      console.error('保存模板错误:', err);
      setError('保存模板失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  // 删除模板
  const deleteTemplate = async (templateId) => {
    setLoading(true);
    setError('');

    try {
      const data = await userApi.delete(`/api/templates?id=${templateId}`);

      if (data.success) {
        loadTemplates();
      } else {
        setError(data.message || '删除模板失败');
      }
    } catch (err) {
      console.error('删除模板错误:', err);
      setError('删除模板失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  };

  // 添加规则输入
  const addRuleInput = () => {
    setRules([...rules, { mode: 'simple_include', pattern: '', description: '' }]);
  };

  // 移除规则输入
  const removeRuleInput = (index) => {
    setRules(rules.filter((_, i) => i !== index));
  };

  // 更新规则
  const updateRule = (index, field, value) => {
    const updatedRules = [...rules];
    updatedRules[index] = {
      ...updatedRules[index],
      [field]: value,
    };
    setRules(updatedRules);
  };

  // 更新规则模式
  const updateRuleMode = (index, value) => {
    const updatedRules = [...rules];
    updatedRules[index] = {
      ...updatedRules[index],
      mode: value,
    };
    setRules(updatedRules);
  };

  // 开始编辑模板
  const startEditing = (template) => {
    setCurrentTemplate(template);
    setFormData({
      name: template.name,
      description: template.description,
      isPublic: template.isPublic
    });
    setRules(template.rules || []);
    setIsEditing(true);
    setIsFormOpen(true);
  };

  // 开始创建新模板
  const startCreating = () => {
    setCurrentTemplate(null);
    setFormData({
      name: '',
      description: '',
      isPublic: false
    });
    setRules([]);
    setIsEditing(false);
    setIsFormOpen(true);
  };

  // 关闭表单
  const closeForm = () => {
    setIsFormOpen(false);
    setCurrentTemplate(null);
    setFormData({
      name: '',
      description: '',
      isPublic: false
    });
    setRules([]);
    setIsEditing(false);
    setError('');
  };

  return (
    <section className="page page-stack">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <h1 className="page-heading">模板管理</h1>
        <Flex gap="small" wrap>
          <Button onClick={() => router.push('/')}>返回</Button>
          {!isFormOpen && <Button type="primary" onClick={startCreating} disabled={loading}>创建模板</Button>}
        </Flex>
      </Flex>
      {error && <Alert type="error" showIcon title={error} />}
      {isFormOpen ? (
        <Card title={isEditing ? '编辑模板' : '创建模板'}>
          <div className="page-stack">
            <label className="field">
              模板名称
              <Input value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} placeholder="输入模板名称" />
            </label>
            <label className="field">
              模板描述
              <Input.TextArea rows={3} value={formData.description} onChange={(event) => setFormData({ ...formData, description: event.target.value })} placeholder="输入模板描述" />
            </label>
            <Flex align="center" gap="small">
              <Switch aria-label="公开模板" checked={formData.isPublic} onChange={(isPublic) => setFormData({ ...formData, isPublic })} />
              公开模板
            </Flex>
            <Flex align="center" justify="space-between">
              <Typography.Text strong>匹配规则</Typography.Text>
              <Button onClick={addRuleInput}>添加规则</Button>
            </Flex>
            {!rules.length && <Typography.Text type="secondary">暂无规则</Typography.Text>}
            {rules.map((rule, index) => (
              <Card key={rule.id || index} size="small" title={`规则 ${index + 1}`}
                extra={<Button size="small" danger onClick={() => removeRuleInput(index)}>删除</Button>}>
                <div className="page-stack">
                  <div className="field">
                    <label htmlFor={`rule-mode-${index}`}>规则模式</label>
                    <Select id={`rule-mode-${index}`} value={rule.mode} options={ruleModes} onChange={(value) => updateRuleMode(index, value)} />
                  </div>
                  <label className="field">
                    匹配内容
                    <Input value={rule.pattern} onChange={(event) => updateRule(index, 'pattern', event.target.value)}
                      placeholder={rule.mode === 'regex' ? '输入正则表达式' : '输入匹配文本'} />
                  </label>
                  <label className="field">
                    规则描述
                    <Input value={rule.description} onChange={(event) => updateRule(index, 'description', event.target.value)} placeholder="输入规则描述" />
                  </label>
                </div>
              </Card>
            ))}
            <Flex justify="end" gap="small">
              <Button onClick={closeForm}>取消</Button>
              <Button type="primary" onClick={saveTemplate} loading={loading}>保存</Button>
            </Flex>
          </div>
        </Card>
      ) : loading ? (
        <Card><Skeleton active /></Card>
      ) : templates.length ? (
        <div className="nav-grid">
          {templates.map((template) => (
            <Card key={template.id} size="small" title={<h2 style={{ margin: 0, fontSize: 'inherit' }}>{template.name}</h2>}>
              <div className="page-stack">
                {template.isPublic && <div><Tag>公开模板</Tag></div>}
                <Typography.Text type="secondary">{template.description || '无描述'}</Typography.Text>
                {template.rules.length ? (
                  <ul>
                    {template.rules.map((rule) => (
                      <li key={rule.id} className="wrap-text">
                        <span>{ruleLabels[rule.mode] || '未知'}: {rule.pattern}</span>
                        {rule.description && <div><Typography.Text type="secondary">{rule.description}</Typography.Text></div>}
                      </li>
                    ))}
                  </ul>
                ) : <Typography.Text type="secondary">暂无规则</Typography.Text>}
                <Flex gap="small" wrap>
                  <Button size="small" onClick={() => startEditing(template)}>编辑</Button>
                  <Popconfirm title="删除模板" description="此操作不可恢复。" onConfirm={() => deleteTemplate(template.id)} okText="删除">
                    <Button size="small" danger>删除</Button>
                  </Popconfirm>
                </Flex>
              </div>
            </Card>
          ))}
        </div>
      ) : <Card><Empty description="暂无模板" /></Card>}
    </section>
  );
}
