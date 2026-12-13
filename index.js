import { registerRootComponent } from 'expo';
import { Alert, LogBox } from 'react-native';

import App from './App';
import ErrorBoundary from './ErrorBoundary';

// 正式包里看不到红屏，把致命 JS 异常弹出来（用户截图即可定位）
// ErrorUtils 是 RN 的全局错误钩子，不存在时静默跳过
try {
  const EU = global.ErrorUtils;
  if (EU && typeof EU.setGlobalHandler === 'function') {
    const prev = EU.getGlobalHandler && EU.getGlobalHandler();
    EU.setGlobalHandler((error, isFatal) => {
      if (isFatal) {
        Alert.alert('启动错误', String(error?.message || error).slice(0, 500));
      }
      if (typeof prev === 'function') prev(error, isFatal);
    });
  }
} catch {
  // 忽略：不允许兜底自身导致启动失败
}

LogBox.ignoreLogs(['Require cycle']);

function Root() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

registerRootComponent(Root);
