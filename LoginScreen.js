import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Updates from 'expo-updates';
import { useTheme } from './ThemeContext';
import { useLogtoSession, CALLBACK_PREFIX } from './auth';

/**
 * Logto 登录页的品牌替换脚本（只作用于 App 内的 WebView）。
 */
const BRAND_JS = `
(function () {
  try {
    var LOGO = 'https://focus.beer/app/caixin/logo.png';
    document.title = '看财新';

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
        els[i].style.setProperty('display', 'none', 'important');
      }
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

// 探针：把 WebView 内部的真实状态回传，用来定位「加载完成但白屏」
const PROBE_JS = `
(function () {
  function report() {
    try {
      var b = document.body || {};
      var txt = (b.innerText || '').replace(/\\s+/g, ' ').slice(0, 50);
      window.ReactNativeWebView.postMessage(JSON.stringify({
        href: location.href.slice(0, 80),
        title: document.title,
        len: (b.innerText || '').length,
        kids: (b.children || []).length,
        txt: txt,
        ready: document.readyState,
        vh: window.innerHeight,
        vw: window.innerWidth,
        dpr: window.devicePixelRatio,
      }));
    } catch (e) {
      window.ReactNativeWebView.postMessage('probe-error:' + e.message);
    }
  }
  setTimeout(report, 900);
  setTimeout(report, 2600);
})();
true;
`;

const INJECTED = `${BRAND_JS}\n${PROBE_JS}`;

export default function LoginScreen({ onLoggedIn }) {
  const { theme } = useTheme();
  const { authUrl, ready, busy, error, done, finishWithRedirect, signInWithBrowser, clearError } =
    useLogtoSession();

  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const handledRef = useRef(false);

  const dbg = (patch) => {
    globalThis.__DBG = { ...(globalThis.__DBG || {}), ...patch };
  };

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
    if (handleCallback(req.url)) return false;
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

  dbg({
    ready: String(ready),
    authUrl: authUrl ? authUrl.slice(0, 100) : 'no',
    busy: String(busy),
    pageLoading: String(pageLoading),
    err: error || pageError || null,
  });

  return (
    <View style={[s.root, { backgroundColor: theme.bg }]}>
      {ready && authUrl && !error ? (
        <WebView
          key={reloadKey}
          source={{ uri: authUrl }}
          onShouldStartLoadWithRequest={onShouldStart}
          onNavigationStateChange={onNavChange}
          onLoadStart={() => {
            setPageLoading(true);
            dbg({ ev: 'start' });
          }}
          onLoadEnd={() => {
            setPageLoading(false);
            dbg({ ev: 'end' });
          }}
          onLoadProgress={({ nativeEvent }) =>
            dbg({ prog: String(Math.round((nativeEvent?.progress || 0) * 100)) })
          }
          onMessage={(e) => dbg({ wv: String(e?.nativeEvent?.data || '').slice(0, 130) })}
          onRenderProcessGone={() => dbg({ wv: 'RENDER_PROCESS_GONE' })}
          onError={(e) => {
            const failedUrl = e?.nativeEvent?.url;
            if (failedUrl && handleCallback(failedUrl)) return;
            setPageLoading(false);
            dbg({ ev: 'error:' + String(e?.nativeEvent?.description || '').slice(0, 40) });
            setPageError(e?.nativeEvent?.description || '登录页加载失败');
          }}
          onHttpError={(e) => {
            setPageLoading(false);
            dbg({ ev: 'http' + e?.nativeEvent?.statusCode });
            setPageError(`登录页返回 ${e?.nativeEvent?.statusCode}`);
          }}
          originWhitelist={['*']}
          injectedJavaScript={INJECTED}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          setSupportMultipleWindows={false}
          style={{ flex: 1, backgroundColor: theme.bg }}
        />
      ) : null}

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

      {/* 兜底入口：WebView 白屏时，用户可以直接走系统浏览器登录 */}
      {!overlayVisible && !error && !pageError ? (
        <TouchableOpacity onPress={signInWithBrowser} style={s.fallback}>
          <Text style={[s.fallbackText, { color: theme.subText }]}>页面显示不出来？点这里用浏览器登录</Text>
        </TouchableOpacity>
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
  fallback: { position: 'absolute', bottom: 28, left: 0, right: 0, alignItems: 'center', padding: 12 },
  fallbackText: { fontSize: 12.5, textDecorationLine: 'underline', opacity: 0.7 },
});
