import React, { useEffect, useState, useCallback, createContext } from 'react';
import { StatusBar, Platform, ToastAndroid, Alert, View, ActivityIndicator, StyleSheet } from 'react-native';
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
    async function onFetchUpdateAsync() {
      try {
        const update = await Updates.checkForUpdateAsync();

        if (update.isAvailable) {
          await Updates.fetchUpdateAsync();
          if (Platform.OS === 'android') {
            ToastAndroid.show('新版本已下载完毕，下次启动即可生效', ToastAndroid.LONG);
          } else {
            Alert.alert('更新提醒', '新版本已下载完毕，下次启动即可体验最新内容！');
          }
        }
      } catch (error) {
        // 在开发模式下或无网络时忽略错误
        console.log(`Error fetching latest Expo update: ${error}`);
      }
    }

    // 仅在非开发模式（生产包）中触发更新检查
    if (!__DEV__) {
      onFetchUpdateAsync();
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
