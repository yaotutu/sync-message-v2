'use client';

import Link from 'next/link';
import { Card, Typography } from 'antd';

export default function NavigationCard({ href, title, description, disabled = false }) {
  const card = (
    <Card className="nav-card" size="small" title={title} hoverable={!disabled}>
      <Typography.Text type="secondary">{description}</Typography.Text>
    </Card>
  );

  return disabled ? <div aria-disabled="true">{card}</div> : <Link href={href}>{card}</Link>;
}
