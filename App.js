import React, { useEffect, useState, useCallback, createContext } from 'react';
import { StatusBar, View, ActivityIndicator, StyleSheet } from 'react-native';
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
        <DebugPill />
      </View>
    );
  }

  if (phase === 'login') {
    return (
      <View style={s.fill}>
        <LoginScreen onLoggedIn={() => setPhase('ready')} />
        <DebugPill />
      </View>
    );
  }

  return (
    <AuthContext.Provider value={{ onUnauthorized }}>
      <View style={s.fill}>
        <AppNavigator />
        <DebugPill />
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
});
