/**
 * 信息源枚举。
 *
 * `key` 会作为参数传给后端接口（weekly → /api/issues，news → /api/news），
 * 也用于把「当前信息源」记在本地（下次打开还是上次选的源）。
 */
export const SOURCES = [
  { key: 'weekly', name: '看财新', hint: '财新周刊 · 每期全文' },
  { key: 'news', name: '财新新闻', hint: '财新网 · 每日要闻' },
];

export function sourceName(key) {
  const found = SOURCES.find((s) => s.key === key);
  return found ? found.name : SOURCES[0].name;
}
