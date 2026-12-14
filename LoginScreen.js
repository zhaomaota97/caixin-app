import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useTheme } from './ThemeContext';
import { loginWithPassword, sendSmsCode, verifySmsCode } from './auth';
import { loadLastLogin, saveLastPhone, saveLastIdentifier } from './lastLogin';

/**
 * 原生登录页：手机验证码 / 账号密码 两种方式，与 Web 端 Logto 支持的登录方式一致。
 *
 * 不跳浏览器、不嵌 WebView：表单提交到 caixin.focus.beer 的 /api/auth/*，
 * 后端用 Logto Experience API 完成校验并把 Logto 签发的 token 返回给 App。
 */
export default function LoginScreen({ onLoggedIn }) {
  const { theme } = useTheme();
  const s = useMemo(() => makeStyles(theme), [theme]);

  const [mode, setMode] = useState('code'); // code | password
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [flowId, setFlowId] = useState(null);
  const [countdown, setCountdown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  // 回填上次用过的手机号 / 账号
  useEffect(() => {
    let alive = true;
    loadLastLogin().then((v) => {
      if (!alive) return;
      if (v.phone) setPhone(v.phone);
      if (v.identifier) setIdentifier(v.identifier);
    });
    return () => { alive = false; };
  }, []);

  const canSendCode = !sending && countdown === 0 && phone.trim().length >= 6;

  const startCountdown = () => {
    setCountdown(60);
    const timer = setInterval(() => {
      setCountdown((n) => {
        if (n <= 1) {
          clearInterval(timer);
          return 0;
        }
        return n - 1;
      });
    }, 1000);
  };

  const handleSendCode = async () => {
    if (!canSendCode) return;
    setSending(true);
    setError(null);
    try {
      const res = await sendSmsCode(phone.trim());
      setFlowId(res.flowId);
      saveLastPhone(phone.trim());
      startCountdown();
    } catch (e) {
      setError(e.message || '发送验证码失败');
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (busy) return;
    setError(null);

    if (mode === 'code') {
      if (!flowId) return setError('请先获取验证码');
      if (!code.trim()) return setError('请输入验证码');
    } else {
      if (!identifier.trim()) return setError('请输入账号');
      if (!password) return setError('请输入密码');
    }

    setBusy(true);
    try {
      let who = '';
      if (mode === 'code') {
        await verifySmsCode(flowId, code.trim());
        saveLastPhone(phone.trim());
        who = phone.trim();
      } else {
        await loginWithPassword(identifier.trim(), password);
        saveLastIdentifier(identifier.trim());
        who = identifier.trim();
      }
      if (onLoggedIn) onLoggedIn(who);
    } catch (e) {
      setError(e.message || '登录失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.brand}>
          <View style={s.mark}>
            <Text style={s.markText}>财</Text>
          </View>
          <Text style={s.title}>看财新</Text>
          <Text style={s.sub}>财新周刊 · 登录后阅读</Text>
        </View>

        <View style={s.tabs}>
          {[
            { key: 'code', label: '验证码登录' },
            { key: 'password', label: '账号密码' },
          ].map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[s.tab, mode === tab.key && s.tabActive]}
              onPress={() => {
                setMode(tab.key);
                setError(null);
              }}
              activeOpacity={0.8}
            >
              <Text style={[s.tabText, mode === tab.key && s.tabTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {mode === 'code' ? (
          <>
            <Text style={s.label}>手机号</Text>
            <TextInput
              style={s.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="请输入手机号"
              placeholderTextColor={theme.subText}
              keyboardType="phone-pad"
              maxLength={15}
              autoComplete="tel"
            />

            <Text style={s.label}>验证码</Text>
            <View style={s.codeRow}>
              <TextInput
                style={[s.input, s.codeInput]}
                value={code}
                onChangeText={setCode}
                placeholder="6 位验证码"
                placeholderTextColor={theme.subText}
                keyboardType="number-pad"
                maxLength={6}
              />
              <TouchableOpacity
                style={[s.codeBtn, !canSendCode && s.codeBtnDisabled]}
                onPress={handleSendCode}
                disabled={!canSendCode}
                activeOpacity={0.8}
              >
                {sending ? (
                  <ActivityIndicator color={theme.brand} size="small" />
                ) : (
                  <Text style={[s.codeBtnText, !canSendCode && s.codeBtnTextDisabled]}>
                    {countdown > 0 ? `${countdown}s` : '获取验证码'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <Text style={s.label}>账号</Text>
            <TextInput
              style={s.input}
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="用户名或手机号"
              placeholderTextColor={theme.subText}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="username"
            />

            <Text style={s.label}>密码</Text>
            <View style={s.pwdRow}>
              <TextInput
                style={[s.input, s.pwdInput]}
                value={password}
                onChangeText={setPassword}
                placeholder="请输入密码"
                placeholderTextColor={theme.subText}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                textContentType="password"
              />
              <TouchableOpacity
                onPress={() => setShowPassword((v) => !v)}
                style={s.eyeBtn}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Text style={[s.eyeText, { color: showPassword ? theme.text : theme.subText }]}>
                  {showPassword ? '隐藏' : '显示'}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {error ? <Text style={s.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[s.submit, busy && s.submitBusy]}
          onPress={submit}
          disabled={busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.submitText}>登录</Text>
          )}
        </TouchableOpacity>

        <Text style={s.tip}>与 focus.beer 其他应用共用同一个账号</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    scroll: { padding: 28, paddingTop: 64, flexGrow: 1, justifyContent: 'center' },
    brand: { alignItems: 'center', marginBottom: 28 },
    mark: {
      width: 68,
      height: 68,
      borderRadius: 20,
      backgroundColor: theme.brand,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    },
    markText: { color: '#fff', fontSize: 32, fontWeight: '800' },
    title: { fontSize: 24, fontWeight: '800', color: theme.text, letterSpacing: 1 },
    sub: { marginTop: 6, fontSize: 13, color: theme.subText },
    tabs: {
      flexDirection: 'row',
      backgroundColor: theme.cardBg,
      borderRadius: 14,
      padding: 4,
      marginBottom: 22,
    },
    tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
    tabActive: { backgroundColor: theme.brand },
    tabText: { fontSize: 14, fontWeight: '700', color: theme.subText },
    tabTextActive: { color: '#fff' },
    label: { fontSize: 12.5, fontWeight: '700', color: theme.subText, marginBottom: 8, marginTop: 12 },
    input: {
      backgroundColor: theme.cardBg,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 16,
      color: theme.text,
    },
    codeRow: { flexDirection: 'row', alignItems: 'center' },
    pwdRow: { flexDirection: 'row', alignItems: 'center' },
    pwdInput: { flex: 1 },
    eyeBtn: { paddingHorizontal: 10, paddingVertical: 8 },
    eyeText: { fontSize: 13, fontWeight: '700' },
    codeInput: { flex: 1, marginRight: 10 },
    codeBtn: {
      minWidth: 108,
      paddingVertical: 13,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: theme.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    codeBtnDisabled: { borderColor: theme.cardBg, backgroundColor: theme.cardBg },
    codeBtnText: { fontSize: 13.5, fontWeight: '800', color: theme.brand },
    codeBtnTextDisabled: { color: theme.subText },
    error: { marginTop: 14, fontSize: 13, color: '#c0392b', lineHeight: 19 },
    submit: {
      marginTop: 26,
      backgroundColor: theme.brand,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    submitBusy: { opacity: 0.7 },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
    tip: { marginTop: 18, textAlign: 'center', fontSize: 12, color: theme.subText },
  });
}
