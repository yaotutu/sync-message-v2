import { useCallback, useEffect, useRef, useState } from 'react';
import { userApi } from '@/lib/utils/api-client';

const initialPagination = { totalPages: 0, page: 1, pageSize: 10, total: 0 };

export default function useCardLinkList(type, showConfirmDialog, showAlertDialog) {
  const [cardLinks, setCardLinks] = useState([]);
  const [pagination, setPagination] = useState(initialPagination);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('unused');
  const [tagFilter, setTagFilter] = useState('');
  const [templateFilter, setTemplateFilter] = useState('');
  const [queryLoading, setQueryLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState('');
  const lastRequest = useRef(0);

  const fetchPage = useCallback(async ({ page = 1, pageSize = initialPagination.pageSize, status = 'unused', search, tag, templateId } = {}) => {
    const request = ++lastRequest.current;
    setQueryLoading(true);
    setError('');

    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), _t: String(Date.now()) });
    if (status !== 'all') params.set('status', status);
    if (search?.trim()) params.set('search', search.trim());
    if (tag?.trim()) params.set('tag', tag.trim());
    if (templateId?.trim()) params.set('templateId', templateId.trim());
    if (type.trim()) params.set('type', type.trim());

    try {
      const result = await userApi.get(`/api/user/cardlinks?${params}`);
      if (request !== lastRequest.current) return;
      if (result.success) {
        setCardLinks(result.data || []);
        if (result.pagination) setPagination(result.pagination);
      } else {
        setError(result.message || '加载卡密链接失败');
      }
    } catch {
      if (request === lastRequest.current) setError('加载卡密链接失败，请检查网络连接');
    } finally {
      if (request === lastRequest.current) setQueryLoading(false);
    }
  }, [type]);

  useEffect(() => {
    void fetchPage();
    return () => { lastRequest.current += 1; };
  }, [fetchPage]);

  function load(overrides) {
    return fetchPage({
      pageSize: pagination.pageSize,
      status: statusFilter,
      search: searchQuery,
      tag: tagFilter,
      templateId: templateFilter,
      ...overrides,
    });
  }

  async function handleSearch(event) {
    event.preventDefault();
    setIsSearching(true);
    try {
      await load();
    } finally {
      setIsSearching(false);
    }
  }

  function handleStatusFilterChange(status) {
    if (status === statusFilter) return;
    setStatusFilter(status);
    void load({ status });
  }

  function handleTagFilterChange(tag) {
    if (tag === tagFilter) return;
    setTagFilter(tag);
    void load({ tag });
  }

  function handleTemplateFilterChange(templateId) {
    if (templateId === templateFilter) return;
    setTemplateFilter(templateId);
    void load({ templateId });
  }

  function requestDeletion({ message, endpoint, body, resultMessage, errorMessage }) {
    showConfirmDialog('确认删除', message, async () => {
      setDeleting(true);
      try {
        const result = await userApi.post(endpoint, body);
        if (result.success) {
          showAlertDialog('成功', resultMessage(result), 'success');
          await load();
        } else {
          setError(result.message || errorMessage);
        }
      } catch {
        setError(`${errorMessage}，请检查网络连接`);
      } finally {
        setDeleting(false);
      }
    });
  }

  function deleteCardLink(key) {
    requestDeletion({
      message: '确定要删除这个卡密链接吗？删除后无法恢复。',
      endpoint: '/api/user/cardlinks/delete',
      body: { keys: [key] },
      resultMessage: (result) => result.message || '成功删除 1 个卡密链接',
      errorMessage: '删除卡密链接失败',
    });
  }

  function deleteAllUnusedLinks() {
    requestDeletion({
      message: '确定要删除所有未使用的卡密链接吗？此操作不可恢复！',
      endpoint: '/api/user/cardlinks/delete-unused',
      body: {},
      resultMessage: (result) => `成功删除 ${result.data?.deletedCount || 0} 个未使用卡密链接`,
      errorMessage: '删除未使用卡密链接失败',
    });
  }

  return {
    cardLinks, pagination, searchQuery, setSearchQuery, statusFilter, tagFilter, templateFilter,
    loading: queryLoading || deleting, isSearching, error, load, handleSearch,
    handleStatusFilterChange, handleTagFilterChange, handleTemplateFilterChange,
    deleteCardLink, deleteAllUnusedLinks,
  };
}
