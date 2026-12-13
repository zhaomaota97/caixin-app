// 全局配置：自建服务地址与 Logto 客户端参数
export const API_BASE = 'https://caixin.focus.beer';
export const API_RESOURCE = 'https://caixin.focus.beer/api';

export const LOGTO_ORIGIN = 'https://auth.focus.beer';
// Logto 应用 caixin-android（Native，PKCE，无 secret）
export const LOGTO_CLIENT_ID = 'hqyjv5fzn8xsfmnljpysx';
// 必须与 Logto 应用里登记的回调完全一致（注意是单斜杠）
export const REDIRECT_URI = 'com.zhouyu.kancaixin:/callback';
export const POST_LOGOUT_URI = 'com.zhouyu.kancaixin:/';

export const AUTH_SCOPES = ['openid', 'offline_access', 'profile', 'read'];

export const DISCOVERY = {
  authorizationEndpoint: `${LOGTO_ORIGIN}/oidc/auth`,
  tokenEndpoint: `${LOGTO_ORIGIN}/oidc/token`,
  revocationEndpoint: `${LOGTO_ORIGIN}/oidc/token/revocation`,
  endSessionEndpoint: `${LOGTO_ORIGIN}/oidc/session/end`,
};
