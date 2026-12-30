'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Flex, Skeleton } from 'antd';
import { userApi } from '@/lib/utils/api-client';
import CardLinkDialogs from './CardLinkDialogs';
import CardLinkGenerator from './CardLinkGenerator';
import CardLinkList from './CardLinkList';
import useCardLinkList from './useCardLinkList';

export default function CardLinksPage() {
  return (
    <Suspense fallback={<div className="page"><Skeleton active /></div>}>
      <CardLinksRoute />
    </Suspense>
  );
}

function CardLinksRoute() {
  const type = useSearchParams().get('type') || 'sms';
  return <CardLinksContent key={type} type={type} />;
}

function CardLinksContent({ type }) {
  const [templates, setTemplates] = useState([]);
  const [templateError, setTemplateError] = useState('');
  const [emailOptions, setEmailOptions] = useState([]);
  const [userTags, setUserTags] = useState([]);
  const [managingTags, setManagingTags] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [notice, setNotice] = useState(null);

  const showConfirmDialog = (title, message, onConfirm) => setConfirmation({ title, message, onConfirm });
  const showAlertDialog = (title, message, severity) => setNotice({ title, message, severity });
  const list = useCardLinkList(type, showConfirmDialog, showAlertDialog);
  const tags = userTags.map((tag) => ({ value: tag, label: tag }));

  useEffect(() => {
    let active = true;

    userApi.get('/api/templates').then((result) => {
      if (!active) return;
      if (result.success) {
        const available = result.data || [];
        setTemplates(available);
        if (!available.length) setTemplateError('暂无应用模版，请回到上级页面创建模版或者联系管理员创建模版');
      } else {
        setTemplateError(result.message || '加载模板失败');
      }
    }).catch(() => {
      if (active) setTemplateError('加载模板失败，请检查网络连接');
    });

    userApi.get('/api/user/profile').then((result) => {
      if (active && result.success) {
        setEmailOptions(result.data.emails || []);
        setUserTags(result.data.cardLinkTags || []);
      }
    }).catch(() => {
      if (active) console.error('加载邮箱列表和用户标签失败');
    });

    return () => { active = false; };
  }, []);

  return (
    <section className="page page-stack">
      <Flex align="center" justify="space-between" gap="small" wrap>
        <h1 className="page-heading">{type === 'email' ? '邮箱卡密链接生成' : '手机卡密链接生成'}</h1>
        <Link href="/user">返回用户中心</Link>
      </Flex>
      <CardLinkGenerator type={type} templates={templates} templateError={templateError}
        emailOptions={emailOptions} tags={tags} isLoading={generating || list.loading}
        onManageTags={() => setManagingTags(true)} onGenerating={setGenerating}
        onGenerated={list.load} showAlertDialog={showAlertDialog} />
      <CardLinkList type={type} list={list} templates={templates} tags={tags} generating={generating}
        showAlertDialog={showAlertDialog} />
      <CardLinkDialogs confirmation={confirmation} onCloseConfirmation={() => setConfirmation(null)}
        notice={notice} onCloseNotice={() => setNotice(null)}
        managingTags={managingTags} onCloseTags={() => setManagingTags(false)} onTagsChange={setUserTags} />
    </section>
  );
}
