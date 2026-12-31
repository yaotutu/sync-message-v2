const timeUnitMs = {
  within_minutes: 60_000,
  within_hours: 3_600_000,
  within_days: 86_400_000,
};

function applyRule(messages, { mode, pattern, isActive }, now) {
  if (!isActive) return messages;

  try {
    switch (mode) {
      case 'simple_include':
        return messages.filter(({ smsContent }) => smsContent.includes(pattern));
      case 'simple_exclude':
        return messages.filter(({ smsContent }) => !smsContent.includes(pattern));
      case 'regex':
      case 'regex_include':
      case 'regex_exclude': {
        const regex = new RegExp(pattern, 'i');
        const include = mode !== 'regex_exclude';
        return messages.filter(({ smsContent }) => regex.test(smsContent) === include);
      }
      case 'within_minutes':
      case 'within_hours':
      case 'within_days': {
        const earliest = now() - parseInt(pattern) * timeUnitMs[mode];
        return messages.filter(({ systemReceivedAt }) => systemReceivedAt >= earliest);
      }
      case 'min_length': {
        const limit = parseInt(pattern);
        return messages.filter(({ smsContent }) => smsContent.length >= limit);
      }
      case 'max_length': {
        const limit = parseInt(pattern);
        return messages.filter(({ smsContent }) => smsContent.length <= limit);
      }
      case 'exact_length': {
        const length = parseInt(pattern);
        return messages.filter(({ smsContent }) => smsContent.length === length);
      }
      default:
        return messages;
    }
  } catch (error) {
    console.error(`[messageProcessor] 应用规则失败 (${mode}):`, error);
    return messages;
  }
}

export function processMessagesWithRules(messages, rules, now = Date.now) {
  try {
    if (rules.length === 0) return messages;

    const sortedRules = [...rules].sort((a, b) => a.orderNum - b.orderNum);
    let processedMessages = [...messages];
    for (const rule of sortedRules) {
      processedMessages = applyRule(processedMessages, rule, now);
      if (processedMessages.length === 0) break;
    }
    return processedMessages;
  } catch (error) {
    console.error('[messageProcessor] 规则管道处理失败:', error);
    return messages;
  }
}
