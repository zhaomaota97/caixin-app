import { useCallback, useState } from 'react';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import {
  AUTH_SCOPES,
  API_RESOURCE,
  DISCOVERY,
  LOGTO_CLIENT_ID,
  REDIRECT_URI,
} from './config';
import { saveTokens, clearTokens, loadTokens, refreshTokens } from './api';

WebBrowser.maybeCompleteAuthSession();

/** 解析自定义 scheme 回调里的查询参数（RN 的 URL 对自定义 scheme 支持有限，手写更稳） */
function parseQuery(url) {
  const qIndex = url.indexOf('?');
  const out = {};
  if (qIndex === -1) return out;
  const hash = url.indexOf('#', qIndex);
  const qs = url.slice(qIndex + 1, hash === -1 ? undefined : hash);
  for (const pair of qs.split('&')) {
    if (!pair) continue;
    const [k, v = ''] = pair.split('=');
    out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return out;
}

export const CALLBACK_PREFIX = REDIRECT_URI; // com.zhouyu.kancaixin:/callback

/**
 * Logto 登录（Authorization Code + PKCE）。
 *
 * 与常见 SDK 做法的区别：**不用系统浏览器**。
 * `useAuthRequest` 只用来生成 PKCE 参数和授权 URL（request.url / request.state /
 * request.codeVerifier），真正的登录页用 App 内的 WebView 加载 Logto 官方页面，
 * 拦截自定义 scheme 回调拿 code，再在原生侧换 token。
 *
 * 好处：登录界面就是 Logto 的页面本身（不是复刻），且全程不离开 App。
 * 代价：密码经过 WebView（第一方 App 常见做法）。
 */
export function useLogtoSession() {
  const [request, , promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: LOGTO_CLIENT_ID,
      scopes: AUTH_SCOPES,
      redirectUri: REDIRECT_URI,
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
      extraParams: { resource: API_RESOURCE },
    },
    DISCOVERY,
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  /** 用授权码换 token（原生侧完成，token 存 SecureStore） */
  const exchangeCode = useCallback(
    async (code) => {
      if (!request) throw new Error('登录参数尚未就绪');
      setBusy(true);
      setError(null);
      try {
        const body = new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: LOGTO_CLIENT_ID,
          code,
          redirect_uri: REDIRECT_URI,
          code_verifier: request.codeVerifier || '',
          resource: API_RESOURCE,
        });
        const res = await fetch(DISCOVERY.tokenEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error_description || json.error || '换取令牌失败');
        await saveTokens({
          accessToken: json.access_token,
          refreshToken: json.refresh_token,
          expiresAt: Date.now() + (json.expires_in || 3600) * 1000,
        });
        setDone(true);
      } catch (e) {
        setError(e.message || '登录失败');
      } finally {
        setBusy(false);
      }
    },
    [request],
  );

  /** WebView 拦截到 com.zhouyu.kancaixin:/callback?... 时调用 */
  const finishWithRedirect = useCallback(
    async (url) => {
      const q = parseQuery(url);
      if (q.error) {
        setError(q.error_description || q.error || '登录被拒绝');
        return;
      }
      if (!q.code) return;
      if (request?.state && q.state && q.state !== request.state) {
        setError('登录状态校验失败，请重试');
        return;
      }
      await exchangeCode(q.code);
    },
    [request, exchangeCode],
  );

  /** 兜底：WebView 不可用时退回系统浏览器（同一套 PKCE 参数） */
  const signInWithBrowser = useCallback(async () => {
    setError(null);
    const res = await promptAsync({ showInRecents: false, createTask: false });
    if (res?.type === 'success' && res.params?.code) {
      await exchangeCode(res.params.code);
    } else if (res?.type === 'error') {
      setError(res.error?.message || '登录被拒绝');
    }
  }, [promptAsync, exchangeCode]);

  return {
    authUrl: request?.url,
    ready: !!request,
    busy,
    error,
    done,
    finishWithRedirect,
    signInWithBrowser,
    clearError: () => setError(null),
  };
}

/** 启动时恢复会话：有 refresh token 就刷新一次 access token */
export async function restoreSession() {
  const { accessToken, refreshToken, expiresAt } = await loadTokens();
  if (accessToken && Date.now() < expiresAt - 60_000) return true;
  if (!refreshToken) return false;
  const fresh = await refreshTokens();
  return !!fresh;
}

export async function signOut() {
  const { refreshToken } = await loadTokens();
  if (refreshToken) {
    try {
      await fetch(DISCOVERY.revocationEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          token: refreshToken,
          client_id: LOGTO_CLIENT_ID,
          token_type_hint: 'refresh_token',
        }).toString(),
      });
    } catch {
      // 撤销失败也继续本地清理
    }
  }
  await clearTokens();
}

// ── 原生登录（走我们的后端 → Logto Experience API，不跳浏览器、不嵌 WebView）──

const AUTH_API = 'https://caixin.focus.beer/api/auth';

async function postJson(path, payload) {
  const res = await fetch(`${AUTH_API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.detail || json.error || `请求失败: ${res.status}`);
  return json;
}

function persist(tokens) {
  return saveTokens({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + (tokens.expires_in || 3600) * 1000,
  });
}

/** 账号密码登录 */
export async function loginWithPassword(identifier, password, identifierType = 'username') {
  const tokens = await postJson('/password/login', { identifier, password, identifierType });
  await persist(tokens);
  return tokens;
}

/** 发送短信验证码 */
export async function sendSmsCode(phone) {
  return postJson('/sms/send', { phone });
}

/** 校验短信验证码并登录 */
export async function verifySmsCode(flowId, code) {
  const tokens = await postJson('/sms/verify', { flowId, code });
  await persist(tokens);
  return tokens;
}