import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Updates from 'expo-updates';
import { useTheme } from './ThemeContext';
import { useLogtoSession, CALLBACK_PREFIX } from './auth';

/**
 * Logto 登录页的品牌替换脚本。
 *
 * Logto 的登录页默认展示它自己的 wordmark（logto.io/logo.svg），
 * 我们在 App 的 WebView 里把它换成「看财新」的 logo，并改掉页面标题。
 * 只作用于 App 内的 WebView，不影响 focus.beer 官网自己的登录页。
 * 用 MutationObserver 兜住 SPA 内的路由切换（登录 ↔ 注册）。
 */
const BRAND_JS = `
(function () {
  try {
    var LOGO = 'https://focus.beer/app/caixin/logo.png';
    document.title = '看财新';

    // 隐藏 Logto 的 "Powered by" 页脚（类名 logto_signature 是它的稳定全局类）
    var CSS = '.logto_signature{display:none!important}';
    function addCss() {
      if (document.getElementById('focus-brand-css')) return;
      var st = document.createElement('style');
      st.id = 'focus-brand-css';
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    }

    function hideSignature() {
      var els = document.querySelectorAll('.logto_signature');
      for (var i = 0; i < els.length; i++) {
        // 必须用内联 !important：Logto 自己的样式表也带 !important
        els[i].style.setProperty('display', 'none', 'important');
      }
      // 兜底：类名变了就按文本找
      if (!els.length) {
        var nodes = document.querySelectorAll('div, a, span');
        for (var j = 0; j < nodes.length; j++) {
          var t = (nodes[j].textContent || '').trim();
          if (t.indexOf('Powered by') === 0 && t.length < 40) {
            nodes[j].style.setProperty('display', 'none', 'important');
          }
        }
      }
    }

    function fix() {
      addCss();
      hideSignature();
      var im = document.querySelector('img[alt="app logo"]');
      if (im && im.getAttribute('data-focus-brand') !== '1') {
        im.setAttribute('data-focus-brand', '1');
        im.src = LOGO;
        im.style.height = '40px';
        im.style.width = 'auto';
      }
    }

    fix();
    try {
      new MutationObserver(fix).observe(document.documentElement, {
        childList: true, subtree: true, attributes: true,
      });
    } catch (e) {}
    setTimeout(fix, 600);
    setTimeout(fix, 1800);
    setTimeout(fix, 3500);
  } catch (e) {}
})();
true;
`;

/**
 * 未登录时的界面 = **App 内直接加载 Logto 的登录页**（同一份页面，不是复刻）。
 *
 * - 不再有「先看到一个自己的登录卡片、点了再跳浏览器」这一步；
 * - WebView 拦截 com.zhouyu.kancaixin:/callback 拿 code，原生侧换 token；
 * - 加载期间盖一层品牌骨架屏，避免白屏闪烁；
 * - 兜底：WebView 打不开时可退回系统浏览器。
 */
export default function LoginScreen({ onLoggedIn }) {
  const { theme } = useTheme();
  const { authUrl, ready, busy, error, done, finishWithRedirect, signInWithBrowser, clearError } =
    useLogtoSession();

  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const handledRef = useRef(false);

  useEffect(() => {
    if (done && onLoggedIn) onLoggedIn();
  }, [done, onLoggedIn]);

  const handleCallback = (url) => {
    if (!url || !url.startsWith(CALLBACK_PREFIX)) return false;
    if (handledRef.current) return true;
    handledRef.current = true;
    finishWithRedirect(url);
    return true;
  };

  const onShouldStart = (req) => {
    if (handleCallback(req.url)) return false; // 拦截自定义 scheme，不真的跳走
    return true;
  };

  const onNavChange = (nav) => {
    if (nav?.url) handleCallback(nav.url);
  };

  const retry = () => {
    handledRef.current = false;
    setPageError(null);
    clearError();
    setPageLoading(true);
    setReloadKey((k) => k + 1);
  };

  const overlayVisible = !error && (busy || pageLoading);
  globalThis.__DBG = {
    ...(globalThis.__DBG || {}),
    ready: String(ready),
    authUrl: authUrl ? 'yes' : 'no',
    busy: String(busy),
    pageLoading: String(pageLoading),
    err: error || pageError || null,
  };

  return (
    <View style={[s.root, { backgroundColor: theme.bg }]}>
      {ready && authUrl && !error ? (
        <WebView
          key={reloadKey}
          source={{ uri: authUrl }}
          onShouldStartLoadWithRequest={onShouldStart}
          onNavigationStateChange={onNavChange}
          onLoadStart={() => setPageLoading(true)}
          onLoadEnd={() => setPageLoading(false)}
          onError={(e) => {
            // 某些 Android WebView 对自定义 scheme 不触发 shouldStartLoad，
            // 而是报 ERR_UNKNOWN_URL_SCHEME；这里兜住，当成回调处理
            const failedUrl = e?.nativeEvent?.url;
            if (failedUrl && handleCallback(failedUrl)) return;
            setPageLoading(false);
            setPageError(e?.nativeEvent?.description || '登录页加载失败');
          }}
          onHttpError={(e) => {
            setPageLoading(false);
            setPageError(`登录页返回 ${e?.nativeEvent?.statusCode}`);
          }}
          originWhitelist={['*']}
          injectedJavaScript={BRAND_JS}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          setSupportMultipleWindows={false}
          style={{ flex: 1, backgroundColor: theme.bg }}
        />
      ) : null}

      {/* 加载/换 token 期间盖住的骨架屏（有品牌感，不是白屏） */}
      {overlayVisible ? (
        <View style={[s.overlay, { backgroundColor: theme.bg }]} pointerEvents="none">
          <View style={[s.mark, { backgroundColor: theme.brand }]}>
            <Text style={s.markText}>财</Text>
          </View>
          <Text style={[s.overlayTitle, { color: theme.text }]}>看财新</Text>
          <Text style={[s.overlaySub, { color: theme.subText }]}>
            {busy ? '正在完成登录…' : '正在加载登录页…'}
          </Text>
          <ActivityIndicator color={theme.brand} style={{ marginTop: 18 }} />
        </View>
      ) : null}

      {/* 出错：重试 / 回退浏览器 */}
      {error || pageError ? (
        <View style={[s.overlay, { backgroundColor: theme.bg }]}>
          <View style={[s.mark, { backgroundColor: theme.brand, opacity: 0.9 }]}>
            <Text style={s.markText}>财</Text>
          </View>
          <Text style={[s.overlayTitle, { color: theme.text }]}>登录页没能打开</Text>
          <Text style={[s.err, { color: theme.subText }]}>{error || pageError}</Text>

          <TouchableOpacity style={[s.btn, { backgroundColor: theme.brand }]} onPress={retry}>
            <Text style={s.btnText}>重试</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={signInWithBrowser} style={s.linkBtn}>
            <Text style={[s.linkText, { color: theme.brand }]}>改用系统浏览器登录</Text>
          </TouchableOpacity>

          {/* 内部调试用：普通用户看不到，长按图标才显示版本信息 */}
          <TouchableOpacity
            style={s.markTap}
            onLongPress={() =>
              Alert.alert(
                '版本信息',
                `v${Updates.runtimeVersion || '1.0.0'}\n` +
                  `${Updates.updateId ? `OTA ${Updates.updateId}` : '内置包'}\n` +
                  `${Updates.isEmbeddedLaunch ? '运行的是安装包内置 JS' : '运行的是 OTA 下发的 JS'}`,
              )
            }
            activeOpacity={1}
          >
            <View style={[s.mark, { backgroundColor: theme.brand, opacity: 0.9 }]}>
              <Text style={s.markText}>财</Text>
            </View>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  mark: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { color: '#fff', fontSize: 30, fontWeight: '800' },
  overlayTitle: { fontSize: 22, fontWeight: '800', letterSpacing: 1 },
  overlaySub: { marginTop: 8, fontSize: 13.5, opacity: 0.65 },
  btn: {
    marginTop: 22,
    minWidth: 180,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 16,
  },
  btnText: { color: '#fff', fontSize: 15.5, fontWeight: '800', letterSpacing: 0.5 },
  linkBtn: { marginTop: 16, padding: 8 },
  linkText: { fontSize: 13.5, fontWeight: '700' },
  err: { marginTop: 10, fontSize: 13, textAlign: 'center', lineHeight: 20, opacity: 0.75 },
  markTap: { marginBottom: 18 },
});
