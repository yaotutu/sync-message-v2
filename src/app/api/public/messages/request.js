export const missingCardMessage = '卡密链接不存在或已失效，请联系发卡方重新获取';

export function parseCardLookup(request) {
  const { searchParams } = new URL(request.url);
  let lookup;
  try {
    lookup = Object.fromEntries(
      ['cardKey', 'appName', 'phone'].map((key) => [key, decodeURIComponent(searchParams.get(key) || '')]),
    );
  } catch {
    return { error: '卡密链接参数格式错误' };
  }
  if (!lookup.cardKey || !lookup.appName || !lookup.phone) {
    return { error: '缺少必要参数 (cardKey, appName, phone)' };
  }
  return { lookup };
}
