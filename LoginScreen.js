import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Linking } from 'react-native';
import { useTheme } from './ThemeContext';
import { useLogtoSession } from './auth';

/**
 * 未登录时的落地页：必须先登录才能看到任何内容（后端 API 也会 401）。
 */
export default function LoginScreen({ onLoggedIn }) {
  const { theme } = useTheme();
  const { signIn, busy, error, ready, done } = useLogtoSession();

  useEffect(() => {
    if (done && onLoggedIn) onLoggedIn();
  }, [done, onLoggedIn]);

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
            <Text style={s.btnText}>登录 / 注册</Text>
          )}
        </TouchableOpacity>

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
