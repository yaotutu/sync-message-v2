import { getPlatformFooter } from '../db/footer.js';

/** Validate the same plain-text settings for platform and merchant editors. */
export function parseFooterSettings(body) {
  if (!body || typeof body.enabled !== 'boolean' || typeof body.content !== 'string' ||
      Object.keys(body).some((key) => key !== 'enabled' && key !== 'content')) {
    return { error: '请提供显示开关和底部内容' };
  }

  const content = body.content.trim();
  if (content.length > 500) return { error: '底部内容不能超过 500 个字符' };
  if (body.enabled && !content) return { error: '开启前请填写底部内容' };

  return { settings: { enabled: body.enabled, content } };
}

/** @param {{ isPaid: boolean, footerEnabled: boolean, footerContent: string }} owner */
export async function getVisibleFooter(owner) {
  const { enabled, content } = owner.isPaid
    ? { enabled: owner.footerEnabled, content: owner.footerContent }
    : await getPlatformFooter();

  return enabled && content.trim() ? content : null;
}
