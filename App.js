import React, { useEffect } from 'react';
import { StatusBar, Platform, ToastAndroid, Alert } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Updates from 'expo-updates';

import { ThemeProvider, useTheme } from './ThemeContext';
import HomeScreen from './screens/HomeScreen';
import IssueScreen from './screens/IssueScreen';
import ArticleScreen from './screens/ArticleScreen';

const Stack = createNativeStackNavigator();

function AppNavigator() {
  const { theme, themeId } = useTheme();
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
      <AppNavigator />
    </ThemeProvider>
  );
}

