import { userApi } from './api-client';

export type AccountProfile = {
  username: string;
  webhookKey?: string;
  createdAt?: string | number;
  isAdmin: boolean;
  canManageTemplates: boolean;
  isPaid?: boolean;
};

export async function loadAccountProfile(): Promise<AccountProfile> {
  const { success, data } = await userApi.get<{ success: boolean; data?: AccountProfile }>(
    '/api/user/profile',
    { throwOnHttpError: true },
  );

  if (!success || typeof data?.isAdmin !== 'boolean' || typeof data.canManageTemplates !== 'boolean') {
    throw new Error('获取用户资料失败');
  }

  return data;
}
