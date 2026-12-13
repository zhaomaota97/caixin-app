# caixin-app —— 看财新 安卓客户端

Expo SDK 54 / React Native 0.81 原生 App。数据来自自建后端（`caixin-web` 的 API），账号用统一 Logto，**发布链路完全自建**（不用 EAS、不用 Expo 云）。

- 安装包：<https://focus.beer/download/caixin-app.apk>
- 下载页：<https://focus.beer/app/caixin/>
- 后端 API：<https://caixin.focus.beer>
- OTA 更新：<https://updates.focus.beer>

## 架构

```
App ──登录──► auth.focus.beer（Logto，PKCE，redirect com.zhouyu.kancaixin:/callback）
    ──取数──► caixin.focus.beer/api/*（Bearer access token）
    ──更新──► updates.focus.beer/manifest（expo-updates 协议 v1）
```

- Token 存 **SecureStore**（系统 Keystore），不落 AsyncStorage
- access token 过期前 60 s 自动用 refresh token 续期；401 时清 token 回登录页
- 未登录时任何内容都不可见（后端同样 401）
- 登录界面 = **App 内 WebView 直接加载 Logto 官方登录页**（同一份页面，不是复刻）；
  拦截 com.zhouyu.kancaixin:/callback 拿 code，原生侧 PKCE 换 token，全程不离开 App
- 兜底：WebView 打不开时可切「改用系统浏览器登录」
- **OTA 自动更新 + 明确告知**：pp.json 里 checkAutomatically: ON_LOAD；启动时 App.js 的 UpdateGate 再查一次，
  有新版本就全屏显示「正在更新」（带百分比）→ 下载完成 eloadAsync() 自动切到新版本，**用户无需操作**；
  **界面没有「检查更新」入口**（失败时静默用当前版本，下次启动重试）。
  排查时在登录页错误界面长按「财」图标可看版本 / OTA id
- 品牌：注入脚本把登录页上的 Logto wordmark 换成「看财新」logo（ocus.beer/app/caixin/logo.png），
  页面标题也改成「看财新」；底部 "Powered by Logto" 页脚也一并隐藏（用内联 `!important`，因为 Logto 自己的样式表同样带 `!important`）。**只影响 App 内 WebView，不影响 focus.beer 官网登录页**

## 目录

| 文件 | 作用 |
|---|---|
| `App.js` | 登录态闸门（checking/login/ready）+ 导航 |
| `LoginScreen.js` | 未登录落地页 |
| `auth.js` | Logto PKCE 登录、刷新、登出 |
| `api.js` | token 管理 + 业务接口（issues / search / article） |
| `config.js` | 端点与 client_id 常量 |
| `storage.js` | SecureStore 封装 |
| `screens/` | Home / Issue / Article 三屏 |

## 发布（推 `master` 自动执行）

`.github/workflows/release.yml`：

1. `npm ci` → `scripts/bump-version.js`（versionCode = run number）
2. `expo prebuild --platform android` 生成原生工程
3. 注入签名（keystore 来自 GitHub Secrets；备份在服务器 `/srv/keys/caixin-android/`）
4. `./gradlew assembleRelease`（JDK 17，**只编 arm64**，带 Gradle 缓存）
5. 产物：`caixin-app.apk` → 上传到 `/srv/stack/focus-website/download/`
6. `expo export` → 打包上传到 `/srv/updates/caixin`（OTA 生效）
7. 校验线上 `/manifest` 返回 200

首次构建约 13–16 分钟（2 核 runner），有缓存后更快。

## 本地开发

```bash
npm install --legacy-peer-deps
node node_modules/@expo/cli/build/bin/cli export --platform android --output-dir dist-check   # 仅验证打包
npx expo start                                                                               # 需要 Expo CLI
```

## 已知约束

- **OTA 只能更新 JS 与资源**；新增原生模块 / 改权限 / 升 SDK 必须发新 APK
- `runtimeVersion` 策略是 `appVersion`（当前 `1.0.0`）：改了原生能力且不兼容时，要升 `versionName`
- 只打包 arm64-v8a；如需 32 位设备要改 workflow 的 `-PreactNativeArchitectures`
- 签名密钥丢失 = 无法覆盖安装升级，务必备份 `/srv/keys/caixin-android/`
- OTA 未开代码签名（需求池 R-30）
