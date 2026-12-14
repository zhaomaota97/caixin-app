import * as SecureStore from 'expo-secure-store';

const PHONE_KEY = 'last_phone';
const USER_KEY = 'last_identifier';

/** 记住上次登录用过的手机号 / 账号，减少重复输入 */
export async function loadLastLogin() {
  try {
    const [phone, identifier] = await Promise.all([
      SecureStore.getItemAsync(PHONE_KEY),
      SecureStore.getItemAsync(USER_KEY),
    ]);
    return { phone: phone || '', identifier: identifier || '' };
  } catch {
    return { phone: '', identifier: '' };
  }
}

export async function saveLastPhone(phone) {
  try {
    if (phone) await SecureStore.setItemAsync(PHONE_KEY, String(phone));
  } catch {
    // 记住与否不影响登录，失败忽略
  }
}

export async function saveLastIdentifier(identifier) {
  try {
    if (identifier) await SecureStore.setItemAsync(USER_KEY, String(identifier));
  } catch {
    // 同上
  }
}
