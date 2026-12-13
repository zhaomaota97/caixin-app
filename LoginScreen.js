import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Linking } from 'react-native';
import { useTheme } from './ThemeContext';
import { useLogtoSession } from './auth';

/**
 * 未登录时的落地页：必须先登录才能看到任何内容（后端 API 也会 401）。
 *
 * 体验优化（方案 A）：
 * - 进页面后**自动**拉起一次登录（省掉一次点击），登录页用系统 Custom Tab 打开；
 * - 用户中途返回（未完成登录）时给出提示，并可一键重新打开；
 * - Android 侧 showInRecents=false，避免在多任务里留下浏览器条目。
 */
export default function LoginScreen({ onLoggedIn }) {
  const { theme } = useTheme();
  const { signIn, busy, error, ready, done, dismissed } = useLogtoSession();

  useEffect(() => {
    if (done && onLoggedIn) onLoggedIn();
  }, [done, onLoggedIn]);

  // 只在首次挂载后自动打开一次；用户取消后不再自动弹（避免反复打扰）
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!ready || autoOpened.current) return;
    autoOpened.current = true;
    const timer = setTimeout(() => {
      signIn();
    }, 350);
    return () => clearTimeout(timer);
  }, [ready, signIn]);

  const buttonLabel = busy ? '正在打开登录页…' : dismissed ? '重新登录' : '登录 / 注册';

  return (
    <View style={[s.wrap, { backgroundColor: theme.bg }]}>
      <View style={[s.card, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
        <View style={[s.mark, { backgroundColor: theme.brand }]}>
          <Text style={s.markText}>财</Text>
        </View>
        <Text style={[s.title, { color: theme.text }]}>看财新</Text>
        <Text style={[s.sub, { color: theme.subText }]}>
          财新周刊 850+ 期、近 3 万篇报道{'\n'}登录后即可阅读全文
        </Text>

        <TouchableOpacity
          style={[s.btn, { backgroundColor: theme.brand }, (!ready || busy) && { opacity: 0.6 }]}
          onPress={signIn}
          disabled={!ready || busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.btnText}>{buttonLabel}</Text>
          )}
        </TouchableOpacity>

        {dismissed && !error ? (
          <Text style={[s.hint, { color: theme.subText }]}>
            登录未完成。点上面的按钮重新打开登录页。
          </Text>
        ) : null}

        {error ? <Text style={s.err}>{error}</Text> : null}

        <Text style={[s.hint, { color: theme.subText }]}>
          与 focus.beer 其他应用共用同一套账号，{'\n'}支持手机验证码登录。
        </Text>
        <TouchableOpacity onPress={() => Linking.openURL('https://focus.beer/')}>
          <Text style={[s.link, { color: theme.brand }]}>了解 focus.beer →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  mark: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  markText: { color: '#fff', fontSize: 30, fontWeight: '800' },
  title: { fontSize: 26, fontWeight: '800', marginBottom: 8 },
  sub: { fontSize: 13.5, lineHeight: 21, textAlign: 'center', marginBottom: 24 },
  btn: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  err: { color: '#d33', fontSize: 12.5, marginTop: 12, textAlign: 'center' },
  hint: { fontSize: 11.5, lineHeight: 18, textAlign: 'center', marginTop: 22 },
  link: { fontSize: 13, fontWeight: '600', marginTop: 10 },
});
