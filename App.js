import React, { useEffect, useState, useCallback, createContext } from 'react';
import { StatusBar, View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';

import { ThemeProvider, useTheme } from './ThemeContext';
import HomeScreen from './screens/HomeScreen';
import IssueScreen from './screens/IssueScreen';
import ArticleScreen from './screens/ArticleScreen';
import LoginScreen from './LoginScreen';
import { restoreSession } from './auth';
import DebugPill from './DebugPill';

const Stack = createNativeStackNavigator();

// 页面遇到 401 时可以调 onUnauthorized() 回到登录页
export const AuthContext = createContext({ onUnauthorized: () => {} });

function AppNavigator() {
  const { theme } = useTheme();
  return (
    <>
      <StatusBar backgroundColor={theme.headerBg} barStyle="light-content" />
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: theme.headerBg },
            headerTintColor: theme.headerText,
            headerTitleStyle: { fontWeight: '700', fontSize: 17 },
            headerBackTitleVisible: false,
            contentStyle: { backgroundColor: theme.bg },
          }}
        >
          <Stack.Screen name="Home" component={HomeScreen} options={{ title: '看财新' }} />
          <Stack.Screen name="Issue" component={IssueScreen} options={({ route }) => ({ title: route.params.title })} />
          <Stack.Screen name="Article" component={ArticleScreen} options={{ title: '正文' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}

function Root() {
  const { theme } = useTheme();
  // checking: 启动时恢复会话；login: 未登录；ready: 已登录
  const [phase, setPhase] = useState('checking');

  useEffect(() => {
    let cancelled = false;
    restoreSession()
      .then((ok) => {
        globalThis.__DBG = { ...(globalThis.__DBG || {}), restore: ok ? 'token' : 'none' };
        if (!cancelled) setPhase(ok ? 'ready' : 'login');
      })
      .catch(() => {
        globalThis.__DBG = { ...(globalThis.__DBG || {}), restore: 'error', err: 'restoreSession failed' };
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
      <>
        <LoginScreen onLoggedIn={() => setPhase('ready')} />
        <DebugPill />
      </>
    );
  }

  return (
    <AuthContext.Provider value={{ onUnauthorized }}>
      <AppNavigator />
      <DebugPill />
    </AuthContext.Provider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <UpdateGate>
        <Root />
      </UpdateGate>
    </ThemeProvider>
  );
}

/**
 * 启动时的自动更新闸门。
 *
 * 行为（用户视角）：
 *   打开 App → 如果服务端有新版本 → 全屏显示「正在更新…」（带百分比）
 *            → 下载完自动重载进入新版本，用户不用做任何操作
 *   没有更新 → 一闪而过，直接进 App
 *
 * 任何一步失败都不会卡住用户：直接进当前版本，下次启动再试。
 */
function UpdateGate({ children }) {
  const { isDownloading, downloadProgress } = Updates.useUpdates();
  const [phase, setPhase] = useState('checking'); // checking | updating | ready

  useEffect(() => {
    let alive = true;

    // 兜底：60 秒还没结束就别拦着用户了
    const hardStop = setTimeout(() => {
      if (alive) setPhase('ready');
    }, 60000);

    (async () => {
      if (__DEV__ || !Updates.isEnabled) {
        setPhase('ready');
        return;
      }
      try {
        const res = await Updates.checkForUpdateAsync();
        if (!alive) return;
        if (!res.isAvailable) {
          setPhase('ready');
          return;
        }
        // 有新版本：先让用户看到「正在更新」，再下载、重载
        setPhase('updating');
        await Updates.fetchUpdateAsync();
        if (!alive) return;
        await Updates.reloadAsync();
      } catch (e) {
        console.log('[ota] 更新失败，继续使用当前版本：', (e && e.message) || e);
        if (alive) setPhase('ready');
      } finally {
        clearTimeout(hardStop);
      }
    })();

    return () => {
      alive = false;
      clearTimeout(hardStop);
    };
  }, []);

  if (phase === 'ready') return children;

  return (
    <UpdateScreen
      updating={phase === 'updating'}
      progress={isDownloading && typeof downloadProgress === 'number' ? downloadProgress : null}
    />
  );
}

function UpdateScreen({ updating, progress }) {
  const { theme } = useTheme();
  const pct = progress == null ? null : Math.round(Math.min(Math.max(progress, 0), 1) * 100);

  return (
    <View style={[s.gate, { backgroundColor: theme.bg }]}>
      <StatusBar backgroundColor={theme.bg} barStyle={theme.id === 'dark' ? 'light-content' : 'dark-content'} />
      <View style={[s.gateMark, { backgroundColor: theme.brand }]}>
        <Text style={s.gateMarkText}>财</Text>
      </View>
      <Text style={[s.gateTitle, { color: theme.text }]}>
        {updating ? '正在更新' : '看财新'}
      </Text>
      {updating ? (
        <>
          <Text style={[s.gateSub, { color: theme.subText }]}>
            {pct == null ? '正在下载新版本…' : `正在下载新版本 ${pct}%`}
          </Text>
          <ActivityIndicator color={theme.brand} style={{ marginTop: 16 }} />
          <Text style={[s.gateHint, { color: theme.subText }]}>更新完成后会自动进入，无需操作</Text>
        </>
      ) : (
        <ActivityIndicator color={theme.brand} style={{ marginTop: 16 }} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  gateMark: {
    width: 72, height: 72, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  gateMarkText: { color: '#fff', fontSize: 34, fontWeight: '800' },
  gateTitle: { fontSize: 22, fontWeight: '800', letterSpacing: 1 },
  gateSub: { marginTop: 10, fontSize: 14, opacity: 0.7 },
  gateHint: { marginTop: 18, fontSize: 12, opacity: 0.5 },
});
