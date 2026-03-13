import React from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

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
  return (
    <ThemeProvider>
      <AppNavigator />
    </ThemeProvider>
  );
}

