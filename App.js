import React, { useEffect, useState, useCallback, createContext } from 'react';
import { StatusBar, View, ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';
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
                  <Text style={{ color: theme.headerText, fontSize: 11, marginLeft: 5, opacity: 0.85 }}>▼</Text>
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

function Root() {
  const { theme } = useTheme();
  // checking: 启动时恢复会话；login: 未登录；ready: 已登录
  const [phase, setPhase] = useState('checking');

  // 信息源（看财新 / 财新新闻），记在本地，下次打开还是上次选的
  const [source, setSource] = useState('weekly');
  const [panelOpen, setPanelOpen] = useState(false);
  const [account, setAccount] = useState('');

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
      </View>
    );
  }

  if (phase === 'login') {
    return (
      <View style={s.fill}>
        <LoginScreen onLoggedIn={(who) => { setAccount(who || ''); if (who) AsyncStorage.setItem('caixin_account', who).catch(() => {}); setPhase('ready'); }} />
      </View>
    );
  }

  return (
    <AuthContext.Provider value={{ onUnauthorized }}>
      <View style={s.fill}>
        <AppNavigator source={source} account={account} onOpenPanel={() => setPanelOpen(true)} />
        <SourcePanel
          visible={panelOpen}
          current={source}
          account={account}
          onSelect={selectSource}
          onClose={() => setPanelOpen(false)}
          onLogout={handleLogout}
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
});
