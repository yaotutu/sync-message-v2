'use client';

import { useEffect, useState } from 'react';
import { Layout, Typography } from 'antd';

export default function Footer({ cardKey }) {
  const [resolved, setResolved] = useState(null);

  useEffect(() => {
    if (!cardKey) return;

    const controller = new AbortController();
    const query = new URLSearchParams({ cardKey });
    fetch(`/api/public/user-ads-setting?${query}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) {
          setResolved({ cardKey, content: result?.success ? result.data.footerContent : null });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResolved({ cardKey, content: null });
      });

    return () => controller.abort();
  }, [cardKey]);

  if (resolved?.cardKey !== cardKey || !resolved?.content) return null;

  return (
    <Layout.Footer style={{ textAlign: 'center', padding: '12px 16px' }}>
      <Typography.Text type="secondary" className="wrap-text">{resolved.content}</Typography.Text>
    </Layout.Footer>
  );
}
