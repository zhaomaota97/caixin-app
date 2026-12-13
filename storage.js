import * as SecureStore from 'expo-secure-store';

// token 属于敏感数据，放系统钥匙串/Keystore（SecureStore），不放 AsyncStorage
export async function setSecure(key, value) {
  try {
    if (value === null || value === undefined) {
      await SecureStore.deleteItemAsync(key);
    } else {
      await SecureStore.setItemAsync(key, String(value));
    }
  } catch {
    // 个别机型 SecureStore 不可用时静默降级（下次启动会要求重新登录）
  }
}

export async function getSecure(key) {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}
