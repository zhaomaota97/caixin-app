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
        if (!cancelled) setPhase(ok ? 'ready' : 'login');
      })
      .catch(() => {
        if (!cancelled) setPhase('login');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onUnauthorized = useCallback(() => setPhase('login'), []);

  if (phase === 'checking') {
    return (
      <View style={[s.boot, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.brand} />
      </View>
    );
  }

  if (phase === 'login') {
    return <LoginScreen onLoggedIn={() => setPhase('ready')} />;
  }

  return (
    <AuthContext.Provider value={{ onUnauthorized }}>
      <AppNavigator />
    </AuthContext.Provider>
  );
}

export default function App() {
  useEffect(() => {
    // OTA 全自动：启动时静默检查并下载，下次冷启动自动生效。
    // 不给用户任何「检查更新」入口，也不弹提示（升级对用户是不可见的）。
    async function fetchUpdateSilently() {
      try {
        if (!Updates.isEnabled) return;
        const update = await Updates.checkForUpdateAsync();
        if (update.isAvailable) {
          await Updates.fetchUpdateAsync();
          console.log('[ota] 新版本已下载，下次冷启动生效');
        }
      } catch (error) {
        // 无网络 / 服务端异常时静默失败，下次启动再试
        console.log(`[ota] 检查更新失败：${error}`);
      }
    }

    if (!__DEV__) {
      fetchUpdateSilently();
    }
  }, []);

  return (
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  );
}

const s = StyleSheet.create({
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
