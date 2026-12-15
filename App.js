import React, { useEffect, useState, useCallback, createContext } from 'react';
import { StatusBar, View, ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ThemeProvider, useTheme } from './ThemeContext';
import HomeScreen from './screens/HomeScreen';
import IssueScreen from './screens/IssueScreen';
import ArticleScreen from './screens/ArticleScreen';
import LoginScreen from './LoginScreen';
import NewsScreen from './screens/NewsScreen';
import SourcePanel from './SourcePanel';
import { SOURCES, sourceName } from './sources';
import { restoreSession, signOut } from './auth';
import { getMe, clearMyOtherDevices, redeemCode } from './api';

const Stack = createNativeStackNavigator();

// 页面遇到 401 时可以调 onUnauthorized() 回到登录页
export const AuthContext = createContext({ onUnauthorized: () => {} });

function AppNavigator({ source, account, onOpenPanel }) {
  const { theme } = useTheme();
  return (
    <>
      <StatusBar backgroundColor={theme.headerBg} barStyle="light-content" />
      <NavigationContainer>
        <Stack.Navigator
          key={source}
          screenOptions={{
            headerStyle: { backgroundColor: theme.headerBg },
            headerTintColor: theme.headerText,
            headerTitleStyle: { fontWeight: '700', fontSize: 17 },
            headerBackTitleVisible: false,
            contentStyle: { backgroundColor: theme.bg },
          }}
        >
          <Stack.Screen
            name="Home"
            component={source === 'news' ? NewsScreen : HomeScreen}
            options={{
              title: sourceName(source),
              headerLeft: () => (
                <TouchableOpacity
                  onPress={onOpenPanel}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 12 }}
                  activeOpacity={0.7}
                >
                  <Text style={{ color: theme.headerText, fontSize: 17, fontWeight: '700' }}>
                    {sourceName(source)}
                  </Text>
                </TouchableOpacity>
              ),
              // 标题已经在 headerLeft 显示，这里留空避免重复
              headerTitle: '',
            }}
          />
          <Stack.Screen
            name="Issue"
            component={IssueScreen}
            options={({ route }) => ({ title: route.params?.title })}
          />
          <Stack.Screen name="Article" component={ArticleScreen} options={{ title: '正文' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}

/** 白名单 / 有效期 / 设备数被拦时的界面（只作用于看财新） */
function AccessBlockedScreen({ message, onRetry, onKick, onLogout }) {
  const { theme } = useTheme();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [tip, setTip] = useState('');

  const submit = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    setTip('');
    try {
      const res = await redeemCode(code.trim());
      const until = res?.validUntil ? String(res.validUntil).slice(0, 10) : '';
      setTip(until ? `兑换成功，有效期至 ${until}` : '兑换成功');
      setCode('');
      await onRetry();
    } catch (e) {
      setTip(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[s.blocked, { backgroundColor: theme.bg }]}>
      <Text style={[s.blockedTitle, { color: theme.text }]}>暂时无法进入</Text>
      <Text style={[s.blockedMsg, { color: theme.subText }]}>{message}</Text>

      <View style={[s.redeemBox, { borderColor: theme.border }]}>
        <TextInput
          style={[s.redeemInput, { color: theme.text, borderColor: theme.border }]}
          value={code}
          onChangeText={setCode}
          placeholder="输入激活码"
          placeholderTextColor={theme.mutedText}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <TouchableOpacity
          style={[s.blockedBtn, { backgroundColor: theme.brand, marginTop: 0 }]}
          onPress={submit}
          disabled={busy || !code.trim()}
        >
          <Text style={s.blockedBtnText}>{busy ? '兑换中…' : '兑换'}</Text>
        </TouchableOpacity>
      </View>
      {tip ? <Text style={[s.redeemTip, { color: theme.subText }]}>{tip}</Text> : null}

      {onKick ? (
        <TouchableOpacity style={[s.blockedBtn, { backgroundColor: theme.brand }]} onPress={onKick}>
          <Text style={s.blockedBtnText}>踢掉其它设备</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity style={[s.blockedBtn, { backgroundColor: theme.brand }]} onPress={onRetry}>
        <Text style={s.blockedBtnText}>重试</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onLogout} style={{ marginTop: 18 }}>
        <Text style={[s.blockedLogout, { color: theme.mutedText }]}>退出登录</Text>
      </TouchableOpacity>
    </View>
  );
}

function Root() {
  const { theme } = useTheme();
  // checking: 启动时恢复会话；login: 未登录；ready: 已登录
  const [phase, setPhase] = useState('checking');

  // 信息源（看财新 / 财新新闻），记在本地，下次打开还是上次选的
  const [source, setSource] = useState('weekly');
  const [panelOpen, setPanelOpen] = useState(false);
  const [account, setAccount] = useState('');
  // 账号状态：checking（刚登录）/ ok / blocked（待审批、到期、设备超限）
  const [access, setAccess] = useState('checking');
  const [accessMsg, setAccessMsg] = useState('');
  const [accessKick, setAccessKick] = useState(false);
  const [me, setMe] = useState(null);

  const checkAccess = useCallback(async () => {
    setAccess('checking');
    setAccessMsg('');
    setAccessKick(false);
    try {
      const data = await getMe();
      setMe(data);
      if (data.canAccess) {
        setAccess('ok');
      } else {
        const msg =
          data.status === 'pending'
            ? '账号已登记，等待管理员开通访问权限。'
            : data.status === 'blocked'
            ? '账号已被停用，请联系管理员。'
            : '访问有效期已结束，请联系管理员续期。';
        setAccessMsg(msg);
        setAccess('blocked');
      }
    } catch (e) {
      // 401 = 没登录 / 会话失效：直接清本地会话回登录页，不能显示「激活码」界面
      if (e?.status === 401) {
        try {
          await signOut();
        } catch {}
        setMe(null);
        setAccess('ok');
        setPhase('login');
        setAccount('');
        return;
      }
      const msg = String(e?.message || e);
      setAccessMsg(msg);
      setAccessKick(/设备/.test(msg));
      setAccess('blocked');
    }
  }, []);

  const kickDevices = useCallback(async () => {
    try {
      await clearMyOtherDevices();
    } catch {
      // 失败也允许用户重试
    }
    await checkAccess();
  }, [checkAccess]);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem('caixin_source');
        if (saved && SOURCES.some((x) => x.key === saved)) setSource(saved);
        const who = await AsyncStorage.getItem('caixin_account');
        if (who) setAccount(who);
      } catch {
        // 读不到就用默认值
      }
    })();
  }, []);

  const selectSource = useCallback(async (key) => {
    setSource(key);
    setPanelOpen(false);
    try {
      await AsyncStorage.setItem('caixin_source', key);
    } catch {
      // 记不住不影响使用
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setPanelOpen(false);
    try {
      await signOut();
    } catch {
      // 撤销失败也要本地退出
    }
    setPhase('login');
    setSource('weekly');
  }, []);

  useEffect(() => {
    let cancelled = false;
    restoreSession()
      .then(async (ok) => {
        globalThis.__DBG = { ...(globalThis.__DBG || {}), restore: ok ? 'token' : 'none' };
        if (!cancelled) {
          setPhase(ok ? 'ready' : 'login');
          if (ok) await checkAccess();
        }
      })
      .catch(() => {
        globalThis.__DBG = { ...(globalThis.__DBG || {}), restore: 'error' };
        if (!cancelled) setPhase('login');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onUnauthorized = useCallback(() => setPhase('login'), []);
  globalThis.__DBG = { ...(globalThis.__DBG || {}), phase };

  if (phase === 'checking') {
    return (
      <View style={[s.boot, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.brand} />
      </View>
    );
  }

  if (phase === 'login') {
    return (
      <View style={s.fill}>
        <LoginScreen
          onLoggedIn={(who) => {
            setAccount(who || '');
            if (who) AsyncStorage.setItem('caixin_account', who).catch(() => {});
            setPhase('ready');
            checkAccess();
          }}
        />
      </View>
    );
  }

  if (access === 'checking') {
    return (
      <View style={s.boot}>
        <ActivityIndicator color={theme.brand} />
      </View>
    );
  }

  if (access !== 'ok') {
    return (
      <AccessBlockedScreen
        message={accessMsg}
        onRetry={checkAccess}
        onKick={accessKick ? kickDevices : null}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <AuthContext.Provider value={{ onUnauthorized }}>
      <View style={s.fill}>
        <AppNavigator source={source} account={account} me={me} onOpenPanel={() => setPanelOpen(true)} />
        <SourcePanel
          visible={panelOpen}
          current={source}
          account={account}
          me={me}
          onSelect={selectSource}
          onClose={() => setPanelOpen(false)}
          onLogout={handleLogout}
          onRedeemed={checkAccess}
        />
      </View>
    </AuthContext.Provider>
  );
}

export default function App() {
  useEffect(() => {
    // OTA：只后台下载，绝不阻塞启动、绝不 reload。
    // 下载好的包在「下一次冷启动」自动生效（expo-updates 的默认行为）。
    // 任何失败都静默忽略 —— 启动永远不被更新逻辑卡住。
    if (__DEV__) return;
    (async () => {
      try {
        if (!Updates.isEnabled) return;
        const res = await Updates.checkForUpdateAsync();
        if (res && res.isAvailable) {
          await Updates.fetchUpdateAsync();
          console.log('[ota] 新版本已下载，下次冷启动生效');
        }
      } catch (e) {
        console.log('[ota] 检查失败，忽略：', (e && e.message) || e);
      }
    })();
  }, []);

  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}

const s = StyleSheet.create({
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  blocked: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  blockedTitle: { fontSize: 20, fontWeight: '800', marginBottom: 12 },
  blockedMsg: { fontSize: 14.5, lineHeight: 22, textAlign: 'center', marginBottom: 24 },
  blockedBtn: {
    paddingHorizontal: 26,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 10,
    minWidth: 180,
    alignItems: 'center',
  },
  blockedBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  blockedLogout: { fontSize: 13 },
  redeemBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  redeemInput: {
    flex: 1,
    minWidth: 170,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 10,
    letterSpacing: 1,
  },
  redeemTip: { fontSize: 13, marginBottom: 10 },
});
