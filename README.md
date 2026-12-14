# caixin-app —— 看财新 安卓客户端

Expo SDK 54 / React Native 0.81 原生 App。数据来自自建后端（`caixin-web`），账号用统一 Logto，
**发布链路完全自建**（不用 EAS、不用 Expo 云）。

- 下载页：<https://focus.beer/app/caixin/>（显示版本号 + 发布时间的那个页面）
- 稳定别名：<https://focus.beer/download/caixin-app.apk>
- 后端 API：<https://caixin.focus.beer>
- OTA：<https://updates.focus.beer>（bundle 走 `cdn.focus.beer/ota/caixin/…`）

## 架构

```
App ──登录──► caixin.focus.beer/api/auth/*  ──► Logto Experience API（后端代理）
                                              └─► 返回 Logto access/refresh token
    ──取数──► caixin.focus.beer/api/*（Bearer token）
    ──更新──► updates.focus.beer/manifest（后台静默下载，下次冷启动生效）
```

## 登录（2026-12 起：原生 UI，不用浏览器也不用 WebView）

登录页是**纯原生表单**，两个 tab，和 Web 端 Logto 支持的登录方式一致：

| 方式 | 流程 |
|---|---|
| 手机验证码 | 手机号 → `POST /api/auth/sms/send` 发码 → `POST /api/auth/sms/verify` 换 token |
| 账号密码 | 用户名/手机号 + 密码 → `POST /api/auth/password/login` |

后端（`caixin-web/server/logto_flow.py`）照 Logto 托管登录页的顺序调 Experience API：

```
/oidc/auth（拿交互会话 cookie）
  → PUT /api/experience
  → verification/password 或 verification-code
  → identification（提交 verificationId，缺这步 submit 会报 session.identifier_not_found）
  → submit → redirectTo
  → 跟随重定向链（可能经过 /consent，用 /api/interaction/consent 自动通过）
  → code → /oidc/token 换 token
```

关键点：

- 授权请求必须带 **`prompt=consent`**，否则 Logto 会静默剥掉 `offline_access` → 拿不到 refresh token → 一小时后就掉登录
- 手机号要规整成 **`86` + 11 位**（Logto 里 `primary_phone` 是这个格式）；带 `+` 会被 Zod 正则拒
- 登录取到的 access token 是**不透明 token**（43 字符），所以 API 侧：JWT 走 JWKS，不透明 token 走 Logto `/oidc/me` 校验（缓存 5 分钟）
- 登录页会记住上次用过的**手机号 / 账号**（SecureStore，`last_phone` / `last_identifier`），密码框有「显示 / 隐藏」切换

## 会话

- token 存 **SecureStore**（系统 Keystore）
- refresh token 有效期 30 天，access token 过期前 60 秒自动续期
- 续期也失败时：清本地会话 → 退回登录页 → 提示「登录已过期，请重新登录」
  （不会卡在"看着登录了但什么都请求不了"的状态）

## OTA（不阻塞启动）

```json
"updates": { "url": "https://updates.focus.beer", "enabled": true,
             "checkAutomatically": "ON_LOAD", "fallbackToCacheTimeout": 0 }
```

- 启动时**不等待**更新检查，直接渲染原生界面
- 有新版本就在后台下载，**下次冷启动**生效
- **不要再加 UpdateGate / reloadAsync**：之前那版会在启动时阻塞下载并重载，OTA 包一坏就是白屏
- CI 会校验导出的 bundle 是合法 Hermes 字节码（magic `c61fbc03`）且 > 500KB，不通过就构建失败

## 目录

| 文件 | 作用 |
|---|---|
| `App.js` | 登录态（checking/login/ready）+ 导航 |
| `LoginScreen.js` | 原生登录页（验证码 / 账号密码 双 tab，密码可见切换） |
| `auth.js` | 调用后端登录接口、token 存取、登出 |
| `lastLogin.js` | 记住上次手机号 / 账号（SecureStore） |
| `api.js` | token 管理（自动续期）+ 业务接口（issues / search / article） |
| `config.js` | 端点与 client_id 常量 |
| `screens/` | Home / Issue / Article 三屏（平板有独立版式） |

## 发布（推 `master` 自动执行）

`.github/workflows/release.yml`：

1. `npm ci` → `scripts/bump-version.js`
   - `versionName = 主.次.构建号`（如 `1.0.63`）
   - `versionCode = 构建号`
   - `runtimeVersion` 固定 `"1"`（和展示版本解耦，OTA 才不会因为改版本号失效）
2. `expo prebuild --platform android` 生成原生工程
3. 注入签名（keystore 来自 GitHub Secrets；备份在 `/srv/keys/caixin-android/`）
4. `./gradlew assembleRelease`（JDK 17，只编 arm64-v8a，带 Gradle 缓存）
5. 校验：大小 > 5MB、ZIP 可读、`apksigner verify`（官方验签）
6. 上传 APK：
   - 文件名 **`caixin-app-v<N>.apk`**（不可变，缓存/断点续传无法串味）
   - 先传 `.tmp` 再 `mv`（原子发布，下载者不会拿到半截文件）
   - `caixin-app.apk` 是指向最新版本的符号链接（兼容旧链接）
   - 写 `caixin-version.json`：`{versionName, versionCode, file, size, sha256, builtAt}`
7. `expo export` → 校验 Hermes 魔数 → 上传 OTA 到 `/srv/updates/caixin`

下载页读 `caixin-version.json` 渲染版本号和精确发布时间，按钮指向版本化文件。

## 本地开发

```bash
npm install --legacy-peer-deps
npx expo start          # 需要 Expo CLI
node scripts/bump-version.js && npx expo prebuild --platform android   # 只在要改原生配置时
```

## 已知约束

- **OTA 只能更新 JS 与资源**；新增原生模块 / 改权限 / 升 SDK 必须发新 APK
- 只打包 arm64-v8a（当前用户是较新机型）
- 签名密钥丢失 = 无法覆盖安装升级，务必备份 `/srv/keys/caixin-android/`
- 短信有阿里云频控（同号 1 分钟 1 条 / 1 小时 5 条 / 1 天 10 条左右），后端已把这类错误翻成中文
- OTA 未做代码签名（需求池 R-30）
