import { getSecure, setSecure } from './storage';
import { API_BASE, API_RESOURCE, DISCOVERY, LOGTO_CLIENT_ID } from './config';

const TOKEN_KEY = 'focus_access_token';
const REFRESH_KEY = 'focus_refresh_token';
const EXPIRES_KEY = 'focus_expires_at';

let cache = { accessToken: null, refreshToken: null, expiresAt: 0, loaded: false };

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function loadTokens() {
  if (cache.loaded) return cache;
  const [accessToken, refreshToken, expiresAt] = await Promise.all([
    getSecure(TOKEN_KEY),
    getSecure(REFRESH_KEY),
    getSecure(EXPIRES_KEY),
  ]);
  cache = {
    accessToken: accessToken || null,
    refreshToken: refreshToken || null,
    expiresAt: expiresAt ? Number(expiresAt) : 0,
    loaded: true,
  };
  return cache;
}

export async function saveTokens({ accessToken, refreshToken, expiresAt }) {
  cache = {
    accessToken: accessToken || null,
    refreshToken: refreshToken || null,
    expiresAt: expiresAt || 0,
    loaded: true,
  };
  await Promise.all([
    setSecure(TOKEN_KEY, accessToken || null),
    setSecure(REFRESH_KEY, refreshToken || null),
    setSecure(EXPIRES_KEY, expiresAt ? String(expiresAt) : null),
  ]);
}

export async function clearTokens() {
  cache = { accessToken: null, refreshToken: null, expiresAt: 0, loaded: true };
  await Promise.all([
    setSecure(TOKEN_KEY, null),
    setSecure(REFRESH_KEY, null),
    setSecure(EXPIRES_KEY, null),
  ]);
}

/** 用 refresh_token 换新的 access_token；失败返回 null */
export async function refreshTokens() {
  const { refreshToken } = await loadTokens();
  if (!refreshToken) return null;
  try {
    const res = await fetch(DISCOVERY.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: LOGTO_CLIENT_ID,
        refresh_token: refreshToken,
        resource: API_RESOURCE,
      }).toString(),
    });
    if (!res.ok) {
      await clearTokens();
      return null;
    }
    const json = await res.json();
    const next = {
      accessToken: json.access_token,
      refreshToken: json.refresh_token || refreshToken,
      expiresAt: Date.now() + (json.expires_in || 3600) * 1000,
    };
    await saveTokens(next);
    return next.accessToken;
  } catch {
    return null;
  }
}

// ── 设备标识（用于后端「同时在线设备数」限制，只作用于看财新）──
const DEVICE_KEY = 'caixin_device_id';

export async function getDeviceId() {
  let id = await getSecure(DEVICE_KEY);
  if (!id) {
    id = `and-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await setSecure(DEVICE_KEY, id);
  }
  return id;
}

async function deviceHeaders() {
  try {
    return { 'X-Device-Id': await getDeviceId(), 'X-Device-Name': 'Android' };
  } catch {
    return {};
  }
}
async function currentAccessToken() {
  const { accessToken, expiresAt } = await loadTokens();
  if (accessToken && Date.now() < expiresAt - 60_000) return accessToken;
  return refreshTokens();
}

/** 带 token 的 GET；401 时清 token 抛错，由 UI 引导重新登录 */
export async function apiGet(path) {
  const token = await currentAccessToken();
  if (!token) throw new ApiError('需要登录', 401);

  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    // token 可能刚好过期，重试一次刷新
    const fresh = await refreshTokens();
    if (fresh) {
      const retry = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${fresh}` },
      });
      if (retry.ok) return retry.json();
    }
    await clearTokens();
    throw new ApiError('未登录或登录已失效', 401);
  }

  if (!res.ok) throw new ApiError(`接口错误 ${res.status}`, res.status);
  return res.json();
}

// —— 业务接口 ——

export async function listIssues({ page = 0, pageSize = 18, year } = {}) {
  const qs = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (year && year !== '全部') qs.set('year', String(year));
  const data = await apiGet(`/api/issues?${qs.toString()}`);
  return data.items || [];
}

export async function searchArticles({ q, offset = 0, limit = 20 }) {
  const qs = new URLSearchParams({ q, offset: String(offset), limit: String(limit) });
  const data = await apiGet(`/api/search?${qs.toString()}`);
  return data.items || [];
}

export async function getIssue(cwNum) {
  return apiGet(`/api/issues/${encodeURIComponent(cwNum)}`);
}

export async function getIssueArticles(cwNum) {
  const data = await apiGet(`/api/issues/${encodeURIComponent(cwNum)}/articles`);
  return data.items || [];
}

export async function getArticle(articleId) {
  return apiGet(`/api/articles/${encodeURIComponent(articleId)}`);
}

// ── 财新新闻（第二个信息源）──
export async function listNews({ page = 0, pageSize = 20, channel = '', q = '' } = {}) {
  const qs = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (channel) qs.set('channel', channel);
  if (q) qs.set('q', q);
  return apiGet(`/api/news?${qs.toString()}`);
}

export async function listNewsChannels() {
  return apiGet('/api/news/channels');
}

export async function getNews(newsId) {
  return apiGet(`/api/news/${encodeURIComponent(newsId)}`);
}

// ── 账号状态（白名单 / 有效期 / 设备）──
export async function getMe() {
  return apiGet('/api/me');
}

export async function getMyDevices() {
  return apiGet('/api/me/devices');
}

export async function clearMyOtherDevices() {
  const token = await currentAccessToken();
  const dev = await deviceHeaders();
  const res = await fetch(`${API_BASE}/api/me/devices`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}`, ...dev },
  });
  if (!res.ok) throw new ApiError(`接口错误 ${res.status}`, res.status);
  return res.json();
}

// ── 激活码兑换（自己拿着码开通）──
export async function redeemCode(code) {
  const token = await currentAccessToken();
  if (!token) throw new ApiError('需要登录', 401);
  const dev = await deviceHeaders();
  const res = await fetch(`${API_BASE}/api/me/redeem`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...dev,
    },
    body: JSON.stringify({ code }),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) throw new ApiError(body?.detail || `兑换失败（${res.status}）`, res.status);
  return body;
}
