import { Alert, Button, Card, Empty, Flex, Input, Pagination, Select, Spin, Tag, Typography } from 'antd';
import { copyToClipboard } from '@/lib/utils/clipboard';

const statusOptions = [
  { value: 'all', label: '全部' },
  { value: 'unused', label: '未使用' },
  { value: 'used', label: '已使用' },
];

export default function CardLinkList({ type, list, templates, tags, generating, showAlertDialog }) {
  const {
    cardLinks, error, pagination, searchQuery, setSearchQuery, statusFilter, tagFilter,
    templateFilter, loading, isSearching, load, handleSearch, handleStatusFilterChange,
    handleTagFilterChange, handleTemplateFilterChange, deleteCardLink, deleteAllUnusedLinks,
  } = list;
  const isLoading = loading || generating;
  const accountLabel = type === 'email' ? '邮箱' : '手机号';
  const templateOptions = templates.map(({ id, name }) => ({ value: id, label: name }));
  const refreshData = () => load();
  const changePage = (page) => load({ page });

  return (
    <Card title="已生成的卡密链接" extra={<Button onClick={refreshData} disabled={isLoading}>刷新</Button>}>
      <div className="page-stack">
        {error && <Alert type="error" showIcon title={error} />}
        <form onSubmit={handleSearch}>
          <Flex gap="small">
            <Input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="搜索链接、卡密或手机号" placeholder="搜索链接、卡密或手机号" />
            {searchQuery && <Button aria-label="清除搜索" onClick={() => setSearchQuery('')}>清除</Button>}
            <Button htmlType="submit" type="primary" loading={isSearching}>搜索</Button>
          </Flex>
        </form>
        <Flex align="center" gap="small" wrap>
          <div role="group" aria-label="使用状态">
            <Flex gap="small" wrap>
              {statusOptions.map(({ value, label }) => (
                <Button key={value} type={statusFilter === value ? 'primary' : 'default'}
                  aria-pressed={statusFilter === value} onClick={() => handleStatusFilterChange(value)}
                  disabled={isLoading}>{label}</Button>
              ))}
            </Flex>
          </div>
          {!!tags.length && <Select aria-label="按标签筛选" allowClear placeholder="选择标签" options={tags}
            value={tagFilter || undefined} onChange={(value) => handleTagFilterChange(value ?? '')} disabled={isLoading} style={{ minWidth: 128 }} />}
          {!!templateOptions.length && <Select aria-label="按模板筛选" allowClear placeholder="选择模板" options={templateOptions}
            value={templateFilter || undefined} onChange={(value) => handleTemplateFilterChange(value ?? '')} disabled={isLoading} style={{ minWidth: 150 }} />}
          <Button danger onClick={deleteAllUnusedLinks} disabled={isLoading}>批量删除未使用</Button>
        </Flex>
        <Spin spinning={isLoading}>
          <div className="page-stack">
            {cardLinks.length ? cardLinks.map((cardLink) => (
              <Card key={cardLink.cardKey} size="small" title={cardLink.appName}>
                <Flex justify="space-between" gap="middle" wrap>
                  <div className="wrap-text">
                    <div>卡密：{cardLink.cardKey}</div>
                    <div>{accountLabel}：{cardLink.phone || '未填写'}</div>
                    <div>创建时间：{new Date(Number(cardLink.createdAt)).toLocaleString()}</div>
                    <div>接收截止：{new Date(Number(cardLink.receiveUntil)).toLocaleString()}</div>
                    {cardLink.expiryDays && <div>过期天数：{cardLink.expiryDays} 天</div>}
                    {statusFilter !== 'unused' && cardLink.firstUsedAt && (
                      <div>首次使用：{new Date(Number(cardLink.firstUsedAt)).toLocaleString()}</div>
                    )}
                    {!!cardLink.tags?.length && <div>{cardLink.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>}
                    <Typography.Link href={cardLink.url} target="_blank" rel="noopener noreferrer">{cardLink.url}</Typography.Link>
                  </div>
                  <Flex gap="small" wrap>
                    <Button size="small" onClick={() => copyToClipboard(cardLink.url,
                      () => showAlertDialog('成功', '链接已复制到剪贴板！', 'success'),
                      () => showAlertDialog('错误', '复制失败，请手动复制', 'error'))}>复制链接</Button>
                    {!cardLink.firstUsedAt && <Button danger size="small" onClick={() => deleteCardLink(cardLink.cardKey)}
                      disabled={isLoading}>删除</Button>}
                  </Flex>
                </Flex>
              </Card>
            )) : <Empty description="暂无卡密链接" />}
          </div>
        </Spin>
        <Pagination current={pagination.page} total={pagination.total} pageSize={pagination.pageSize}
          hideOnSinglePage showSizeChanger={false} disabled={isLoading} onChange={changePage} />
      </div>
    </Card>
  );
}
