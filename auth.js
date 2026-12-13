import { useEffect, useState, useCallback } from 'react';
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

/**
 * Logto 登录（Authorization Code + PKCE）。
 * 用系统浏览器/自定义 Tab 打开登录页，回来后用 code 换 token。
 */
export function useLogtoSession() {
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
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
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!response) return;
    if (response.type === 'dismiss' || response.type === 'cancel') {
      // 用户从 Custom Tab 返回但没完成登录
      setDismissed(true);
      setBusy(false);
      return;
    }
    if (response.type === 'error') {
      setError(response.error?.message || '登录被拒绝');
      setBusy(false);
      return;
    }
    if (response.type !== 'success' || !request) return;

    let cancelled = false;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const body = new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: LOGTO_CLIENT_ID,
          code: response.params.code,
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
        if (!res.ok) {
          throw new Error(json.error_description || json.error || '换取令牌失败');
        }
        await saveTokens({
          accessToken: json.access_token,
          refreshToken: json.refresh_token,
          expiresAt: Date.now() + (json.expires_in || 3600) * 1000,
        });
        if (!cancelled) setDone(true);
      } catch (e) {
        if (!cancelled) setError(e.message || '登录失败');
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [response, request]);

  const signIn = useCallback(async () => {
    setError(null);
    setDismissed(false);
    setDone(false);
    // showInRecents/createTask=false：Android 上不在多任务里留一个"浏览器标签"，
    // 视觉上更像 App 内弹出的一层登录页
    await promptAsync({ showInRecents: false, createTask: false });
  }, [promptAsync]);

  return { signIn, ready: !!request, busy, error, done, dismissed };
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
