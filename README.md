<p align="center">
  <img src="https://raw.githubusercontent.com/zhaomaota97/focus-infra/main/docs/assets/banner-caixin-app.png" alt="看财新 App" width="100%" />
</p>

# 看财新 · Android App 阅读器（caixin-app）

<p align="center"><img src="https://raw.githubusercontent.com/zhaomaota97/caixin-app/master/assets/icon.png" width="88" alt="看财新" /></p>

<p align="center">
  <b>Expo / React Native 原生阅读器：图文合集 + 资讯流 + 全文检索</b><br/>
  <sub>React Native 0.81 · Expo SDK 54 · expo-updates OTA · Logto OIDC · Hermes</sub>
</p>

<p align="center">
  <a href="https://github.com/zhaomaota97/caixin-app/actions/workflows/release.yml"><img alt="ci" src="https://github.com/zhaomaota97/caixin-app/actions/workflows/release.yml/badge.svg?branch=master" /></a>
  <a href="https://github.com/zhaomaota97/caixin-app/commits/master"><img alt="last commit" src="https://img.shields.io/github/last-commit/zhaomaota97/caixin-app?color=3da639" /></a>
  <img alt="stack" src="https://img.shields.io/badge/stack-React%20Native-1f3a5f" />
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3da639" />
  <img alt="deploy" src="https://img.shields.io/badge/deploy-Gradle%20%2B%20OTA-2496ed" />
  <a href="https://github.com/zhaomaota97/focus-infra/blob/main/docs/ECOSYSTEM.md"><img alt="ecosystem" src="https://img.shields.io/badge/eco-Focus%20Suite-6f42c1" /></a>
  <a href="https://github.com/zhaomaota97/caixin-app/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/zhaomaota97/caixin-app?style=social" /></a>
</p>

> **本仓库是 [Focus 生态](https://github.com/zhaomaota97/focus-infra/blob/main/docs/ECOSYSTEM.md) 的一部分**：
> 统一账号（focus-auth）· 统一部署（focus-infra）· 统一分发（OSS + CDN）· 统一 AI 能力（focus-llm）。
>
> 📚 生态总览 → [ECOSYSTEM.md](https://github.com/zhaomaota97/focus-infra/blob/main/docs/ECOSYSTEM.md)

---

## ✨ 特性

**阅读**：双信息源（`专题` `weekly` / `资讯` `news`，侧面板切换并本地记忆）；两列封面网格
（`expo-image` 磁盘缓存 + 淡入、「最新」角标）；期目录按栏目分组并显示篇数；正文用 WebView
可读性模板渲染，配色随主题生成；首图自动插入首段后、`data-src` 懒加载替换、`//` 协议补全、
骨架屏 shimmer、加载失败隐藏；文内查找高亮 + `当前 / 总数` + 上一处 / 下一处；
专题列表 / 期目录 / 正文三级 `AsyncStorage` 缓存，冷启动先出缓存再校正。

**检索**：全文检索 400ms 防抖，命中标题 / 副题 / 摘要 / 作者，关键词高亮、分页 20 条、
结果按 `article_id` 去重、查询 LRU 缓存 30 条、最近搜索 20 条；年份 tab `全部` + `2014…2026`，
**左右滑动**切换；资讯频道 tab 由接口下发（异常回落内置顺序），列表按「今天 / 昨天 / 12月14日」分组；
触底无限滚动、下拉刷新、切换瞬间作废飞行中的旧请求。

**账号与访问控制**：原生登录页（手机验证码 / 账号密码双 tab、密码可见切换、60s 倒计时、
自动回填上次账号）；token 存 **SecureStore**（Keystore），过期前 60 秒静默续期，401 先刷新再回登录页；
启动拉 `/api/me`，`canAccess` 为真才进主界面，未审批 / 已停用 / 到期进入拦截页；
激活码自助兑换；`X-Device-Id` / `X-Device-Name` 支撑同时在线设备限制，超限可一键「踢掉其它设备」。

**主题与适配**：四套主题（标准 / 深色 / 护眼 / 深蓝）集中在 `ThemeContext.js`；手机两列不变，
`≥600dp` 三列、`≥900dp` 四列，内容居中限宽（980 / 1180），正文与标题放大 1.05–1.1 倍；
状态栏与导航栏颜色随主题联动。

**更新与稳定性**：OTA 冷启动后**后台**下载，不阻塞首屏、不 reload，下次冷启动生效；
「OTA 诊断」面板打印 `runtimeVersion` / `updateId` / JS 直连 manifest 结果 / 原生日志；
`ErrorBoundary` + `ErrorUtils` 把致命 JS 异常变成可截图弹窗；CI 前跑 `scripts/preflight.js`
拦住「语法错误 / hooks 未 import / 本地模块缺失」这类启动即崩的问题。

---

## 🖼 界面预览

> 真实截图（从线上环境抓取，非示意稿）。

<p align="center">
  <img src="https://raw.githubusercontent.com/zhaomaota97/focus-infra/main/docs/assets/shots/shot-focus-website-download.png" alt="官方下载页（安装包入口）" width="100%" />
</p>
<p align="center"><sub>官方下载页（安装包入口）</sub></p>

---

## 🧭 生态位

整套系统长这样（本仓库用 **粗体** 标出）：

```mermaid
flowchart LR
    C["客户端<br/>App / Web"] --> T["Traefik<br/>focus-infra"]
    T --> S["<b>caixin-app<br/>本仓库（Android 阅读器）</b>"]
    T --> A["focus-auth<br/>统一账号"]
    T --> U["focus-updates<br/>OTA"]
    T --> L["focus-llm<br/>AI 网关"]
    S --> W["caixin-web<br/>阅读器 API + Web"]
    W --> D["focus-db<br/>PostgreSQL"]
    U --> O["OSS + CDN"]
    S -. 登录 / 刷新令牌 .-> A
    S -. 检查更新 / 下载 bundle .-> U
    S -. Bearer Token 取数 .-> W
```

| 仓库 | 职责 | 与本仓库的关系 |
|---|---|---|
| [focus-auth](https://github.com/zhaomaota97/focus-auth) | 统一账号（Logto + 短信桥） | **强依赖**：登录、令牌刷新、登出撤销全走它签发的 OIDC token |
| [focus-db](https://github.com/zhaomaota97/focus-db) | 共享 PostgreSQL | 无直接依赖：访问名单 / 设备 / 激活码由 API 层中转 |
| [focus-infra](https://github.com/zhaomaota97/focus-infra) | Traefik 边缘 + 可复用部署流水线 | 间接依赖：API 与下载页经它的 Traefik 对外；构建在 GitHub Actions |
| [focus-updates](https://github.com/zhaomaota97/focus-updates) | 自建 OTA 更新服务 | **强依赖**：manifest 与 jsbundle 由它下发，`launchAsset` 指向 CDN |
| [focus-llm](https://github.com/zhaomaota97/focus-llm) | 统一 LLM 网关 + 积分计费 | 无直接依赖（当前版本未接入 AI 能力） |
| [caixin-app](https://github.com/zhaomaota97/caixin-app) | 看财新 App 阅读器 | **本仓库** |
| [caixin-web](https://github.com/zhaomaota97/caixin-web) | 看财新 Web 阅读器 + API | **强依赖**：全部业务接口（含鉴权、访问控制、限流）由它提供 |
| [recall-api](https://github.com/zhaomaota97/recall-api) | Recall 后端 | 无直接依赖 |
| [recall-web](https://github.com/zhaomaota97/recall-web) | Recall 网页端 | 无直接依赖 |
| [recall-app](https://github.com/zhaomaota97/recall-app) | Recall App | 无直接依赖（同一套 Expo / OTA 分发经验的平行项目） |
| [voucherledger](https://github.com/zhaomaota97/voucherledger) | 账账包（代账工作台） | 无直接依赖 |
| [focus-website](https://github.com/zhaomaota97/focus-website) | 官网 / 导航 / 下载页 | 分发入口：APK 下载页挂在官网，安装包由 OSS + CDN 分发 |

> 完整架构图与四条主线（账号 / 部署 / 分发 / AI）见 [ECOSYSTEM.md](https://github.com/zhaomaota97/focus-infra/blob/main/docs/ECOSYSTEM.md)。

---

## 🏗 架构与数据流

```mermaid
flowchart TB
    subgraph UI["界面层"]
        Home["HomeScreen<br/>专题列表 + 年份 tab + 检索"]
        News["NewsScreen<br/>资讯频道 + 日期分组"]
        Issue["IssueScreen<br/>期目录"]
        Article["ArticleScreen<br/>WebView 正文 + 文内查找"]
        Panel["SourcePanel<br/>信息源 / 激活码 / OTA 诊断"]
    end
    subgraph Core["逻辑层"]
        App["App.js<br/>登录态机 + 访问拦截"]
        Auth["auth.js<br/>OIDC / restoreSession / signOut"]
        Api["api.js<br/>token 续期 + 业务接口"]
        Theme["ThemeContext<br/>四套主题"]
        Resp["responsive.js<br/>手机 / 平板布局"]
    end
    subgraph Store["存储层"]
        Secure["expo-secure-store<br/>token / 设备号"]
        Cache["AsyncStorage<br/>列表 / 目录 / 正文缓存"]
    end
    subgraph Net["外部"]
        API["caixin-web API"]
        LOGTO["focus-auth（Logto）"]
        OTA["focus-updates + CDN"]
    end
    UI --> Core
    App --> Auth
    App --> Api
    Home --> Api
    News --> Api
    Issue --> Api
    Article --> Api
    Api --> Secure
    Auth --> Secure
    UI --> Cache
    Api --> API
    Auth --> LOGTO
    App --> OTA
```

```mermaid
sequenceDiagram
    participant U as 用户
    participant A as App.js
    participant S as SecureStore
    participant W as caixin-web API
    participant O as focus-updates
    U->>A: 冷启动
    A->>O: 后台 checkForUpdateAsync（不阻塞）
    A->>S: 恢复 access / refresh token
    alt 会话有效或刷新成功
        A->>W: GET /api/me（Bearer + X-Device-Id）
        alt canAccess = true
            W-->>A: 白名单状态 / 有效期
            A-->>U: 渲染主界面（先出本地缓存）
            A->>W: 拉取列表 / 目录 / 正文
        else pending / 到期 / 设备超限
            W-->>A: 403 + 原因
            A-->>U: 访问拦截页（兑换激活码 / 踢设备）
        end
    else 无有效会话
        A-->>U: 原生登录页
    end
    O-->>A: 新 bundle 下载完成（下次冷启动生效）
```

---

## 🧰 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 54.0.6 / React Native 0.81.5 / React 19.1.0 |
| 导航 | `@react-navigation/native` 7 + `native-stack` 7 |
| 列表与图片 | `FlatList` / `SectionList`、`expo-image`（磁盘缓存 + 过渡动画） |
| 正文渲染 | `react-native-webview`（HTML 模板 + `injectJavaScript` 文内查找） |
| 存储 | `expo-secure-store`（Keystore）、`@react-native-async-storage/async-storage` |
| 认证 / 更新 | Logto OIDC（`expo-auth-session` PKCE + `expo-web-browser` 兜底）、`expo-updates` |
| 测试 | `jest` + `jest-expo` + `@testing-library/react-native` + `react-test-renderer` |

---

## 📁 目录结构

```text
caixin-app/
├── App.js                     # 根组件：OTA 检查、登录态机、访问拦截页、导航
├── index.js                   # registerRootComponent + 全局致命异常钩子 + ErrorBoundary
├── app.json                   # 应用名、包名、splash、runtimeVersion、updates
├── eas.json                   # EAS 本地/预览配置（发布主流程不用 EAS 云）
├── config.js                  # API / Logto 端点、client_id、回调 scheme、scope
├── api.js                     # token 存取与刷新、设备标识、业务接口（ApiError 带 status）
├── auth.js                    # Logto PKCE 兜底、restoreSession / signOut、原生登录接口
├── storage.js / lastLogin.js  # SecureStore 封装 / 记住上次手机号与账号
├── sources.js                 # 信息源枚举（weekly / news）
├── ThemeContext.js            # 四套主题配色表 + ThemeProvider
├── responsive.js              # 手机 / 平板列数、留白、限宽、字号缩放
├── LoginScreen.js             # 原生登录页（验证码 / 账号密码）
├── SourcePanel.js             # 信息源面板、激活码、检查更新、OTA 诊断、退出登录
├── ErrorBoundary.js           # 渲染期异常兜底（堆栈 + 重试）
├── DebugPill.js               # 临时调试条（定位白屏用，可移除）
├── screens/
│   ├── HomeScreen.js          # 专题列表：年份 tab、搜索、分页、下拉刷新、主题弹窗
│   ├── IssueScreen.js         # 期目录：封面 + 栏目分组
│   ├── ArticleScreen.js       # 正文：WebView 模板、首图、骨架屏、文内查找
│   ├── NewsScreen.js          # 资讯流：频道 tab、日期分组、搜索、分页
│   └── useSwipeTabs.js        # 左右滑动切换 tab 的 PanResponder 封装
├── __tests__/startup.test.js  # 启动冒烟测试：在 Node 里渲染一遍 App
├── scripts/
│   ├── preflight.js           # 发版前静态预检（语法 / hooks / React / 本地模块）
│   ├── bump-version.js        # 用 GITHUB_RUN_NUMBER 生成 versionName / versionCode
│   ├── publish_cdn.py         # 上传 APK 与 OTA 资源到 OSS（未配置时跳过）
│   └── logto-setup.py         # 初始化 Logto 应用 / 回调的一次性脚本
├── assets/                    # 图标、splash、favicon
└── .github/workflows/release.yml   # 推 master 构建 APK + 发布 OTA
```

---

## 🚀 快速开始

| 工具 | 版本 | 说明 |
|---|---|---|
| Node.js | 22.x（CI 实测） | Expo SDK 54 要求 Node ≥ 20 |
| npm | 随 Node | 安装需 `--legacy-peer-deps` |
| JDK | 17（Temurin） | 原生工程 / 打 APK 需要 |
| Android SDK | Build-Tools + Platform 35 | `expo prebuild` 后 Gradle 构建需要 |

```bash
git clone https://github.com/zhaomaota97/caixin-app.git && cd caixin-app
npm ci --legacy-peer-deps          # 或 npm install --legacy-peer-deps
npx expo start                     # 起 Metro；--android 直接装到已连接设备
```

> 没有原生目录时 `expo start` 走 Expo Go；要验证 OTA、自定义 scheme 回调、SecureStore 等原生能力，
> 先 `npx expo prebuild --platform android` 再 `npx expo run:android`。

```bash
npx jest --config jest.config.js   # 启动冒烟测试：渲染 App，暴露白屏背后的真实异常
node scripts/preflight.js          # 发版前静态预检（CI 里也会跑）
node scripts/bump-version.js                  # 本地不设 GITHUB_RUN_NUMBER 时保持版本号
npx expo prebuild --platform android --clean  # 重新生成 android/（该目录不入库）
```

---

## ⚙️ 配置与环境变量

**客户端常量（`config.js`，编译进包，改完需重新打包 / 发 OTA）**

| 常量 | 必填 | 说明 |
|---|---|---|
| `API_BASE` | ✅ | 业务接口基址，例如 `https://<your-api-host>` |
| `API_RESOURCE` | ✅ | Logto 的 API resource（audience），通常是 `<API_BASE>/api` |
| `LOGTO_ORIGIN` | ✅ | Logto 实例，例如 `https://<your-auth-host>` |
| `LOGTO_CLIENT_ID` | ✅ | Native 应用 ID（PKCE，无 secret） |
| `REDIRECT_URI` | ✅ | `com.zhouyu.kancaixin:/callback`，必须与 Logto 登记值完全一致（单斜杠） |
| `POST_LOGOUT_URI` | ✅ | `com.zhouyu.kancaixin:/` |
| `AUTH_SCOPES` | ✅ | `openid` `offline_access` `profile` `read` |

**`app.json` 关键字段**：`android.package = com.zhouyu.kancaixin`；`runtimeVersion = "1"`（与展示版本解耦，
原生能力不兼容才改 `"2"`）；`updates.url = https://<your-updates-host>`；`checkAutomatically = ON_LOAD`；
`fallbackToCacheTimeout = 0`（不等待下载，直接启动）。

**CI / 发布 Secrets**

| 名称 | 必填 | 说明 |
|---|---|---|
| `ANDROID_KEYSTORE_BASE64` | ✅ | 签名 keystore 的 base64（务必备份，丢失将无法覆盖升级） |
| `ANDROID_KEY_ALIAS` / `ANDROID_STORE_PASSWORD` / `ANDROID_KEY_PASSWORD` | ✅ | 签名别名与口令 |
| `DEPLOY_HOST` / `DEPLOY_USER` / `DEPLOY_SSH_KEY` | ✅ | 发布目标主机与 SSH 私钥 |
| `CDN_BASE` | ⬜ | APK / OTA 资源的 CDN 基址；未配置时回落到源站 |
| `OSS_ACCESS_KEY_ID` / `OSS_ACCESS_KEY_SECRET` / `OSS_BUCKET` / `OSS_ENDPOINT` / `OSS_PREFIX` | ⬜ | 对象存储发布；未配置自动跳过 |

> 仓库内不出现真实域名凭据、口令或密钥；敏感值只在 GitHub Secrets 与服务器环境文件中。

---

## 🔌 关键接口

统一带 `Authorization: Bearer <token>`；另附 `X-Device-Id` / `X-Device-Name` 用于设备并发统计。

| 方法 | 路径 | 说明 |
|---|---|---|
| `POST` | `/api/auth/password/login` | 账号密码登录，返回 access / refresh token |
| `POST` | `/api/auth/sms/send` / `/api/auth/sms/verify` | 发送验证码 / 校验并换 token |
| `GET` | `/api/me` | 白名单状态、角色、有效期、`canAccess` |
| `GET` `DELETE` | `/api/me/devices` | 在线设备；踢掉其它设备（保留当前） |
| `POST` | `/api/me/redeem` | 兑换激活码 `{ code }` |
| `GET` | `/api/issues?page=&page_size=&year=` | 专题列表（分页 12 条） |
| `GET` | `/api/issues/{cw_num}` | 单期信息（封面、期号、出版日期） |
| `GET` | `/api/issues/{cw_num}/articles` | 某期目录（栏目名 + 排序字段） |
| `GET` | `/api/articles/{article_id}` | 正文（标题 / 作者 / 摘要 / 首图 / 正文 HTML） |
| `GET` | `/api/news?page=&page_size=&channel=&q=` | 资讯流（分页 20 条） |
| `GET` | `/api/news/channels` | 资讯频道列表（条数 + 最新日期） |
| `GET` | `/api/news/{news_id}` | 单条资讯正文 |

| 状态码 | 含义 | 客户端行为 |
|---|---|---|
| `401` | 未登录 / token 失效 | 先自动刷新一次，仍失败则清会话回登录页 |
| `403` | 待审批、已停用、有效期结束、设备超限、无该应用权限 | 进入访问拦截页并展示原因；设备超限提供「踢掉其它设备」 |
| `429` | 触发限流（带 `Retry-After`） | 提示稍后重试，不自动重试风暴 |
| `400` / `404` | 参数错误 / 资源不存在（激活码无效、期号不存在等） | 直接展示后端 `detail` 文案 |

---

## 📦 构建与发布

推送 `master`（且改动不在 `**.md` / `docs/**` / `.github/**` 下）触发 `.github/workflows/release.yml`。
版本号由 `scripts/bump-version.js` 用 `GITHUB_RUN_NUMBER` 生成：`versionName = 主.次.构建号`、
`versionCode = 构建号`、`runtimeVersion` 固定 `"1"`（先剥 BOM 再 `JSON.parse`）。

```text
npm ci --legacy-peer-deps
  → node scripts/preflight.js
  → node scripts/bump-version.js
  → npx expo prebuild --platform android --clean --no-install
  → 注入签名（keystore ← ANDROID_KEYSTORE_BASE64；signingConfig debug → release）
  → ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a -x lint -x test
  → 校验 APK（> 5MB / 合法 ZIP / 含签名块 / apksigner verify）
  → 上传版本化 APK（.tmp → mv 原子替换）+ 软链 + caixin-version.json，旧包保留 3 个
  → npx expo export → 校验 Hermes magic（c61fbc03，> 500KB）→ 上传 OTA
  → 校验线上 manifest：逐个探测 launchAsset 与 assets 可下载
```

**OTA 约束**：启动时只后台下载，不等待、不 `reloadAsync`，新包在**下一次冷启动**生效；
OTA 只能更新 JS 与资源，新增原生模块 / 改权限 / 升 SDK 必须发新 APK；改 `runtimeVersion`
等于切断旧客户端的 OTA 通道。

---

## 🩺 常见问题 / 排障

<details>
<summary><b>1. <code>npm install</code> 报 ERESOLVE / peer dependency 冲突</b></summary>

Expo 生态部分包的 peer 声明偏窄，统一用 `npm ci --legacy-peer-deps`。
</details>
<details>
<summary><b>2. 构建脚本报 <code>Unexpected token \uFEFF</code></b></summary>

`app.json` 被带 BOM 的编辑器保存过。`bump-version.js` 已做 `replace(/^\uFEFF/, '')` 兜底，其它脚本没有；编辑器统一「UTF-8 无 BOM」。
</details>
<details>
<summary><b>3. CI 报「不是 Hermes 字节码」</b></summary>

导出的 `.hbc` 前 4 字节必须是 `c61fbc03` 且体积 > 500KB。出现别的 magic 通常意味着产物被当成普通 JS 导出；体积异常小多半是导出参数或入口配置错了。
</details>
<details>
<summary><b>4. OTA 发了但 App 没变化</b></summary>

① `runtimeVersion` 是否与 manifest 一致（固定 `"1"`）；② `launchAsset` / `assets` 是否真能下载（CI 最后一步逐个探测，曾出现 CDN 基址丢失导致几百字节占位文件 → 冷启动白屏）；③ 是否只是热启动 —— OTA 在下次冷启动生效；④ 侧面板「OTA 诊断」会打印原生状态、JS 直连 manifest 结果与最近日志。
</details>
<details>
<summary><b>5. 安装后一打开就白屏 / 闪退</b></summary>

`ErrorBoundary` 与 `ErrorUtils` 钩子会把致命 JS 异常变成可截图弹窗 + 堆栈；本地用 `npx jest --config jest.config.js` 复现；发版前 `node scripts/preflight.js` 能拦住「语法错误 / 用了 hooks 却没从 react import / 引用了不存在的本地模块」三类启动即崩。
</details>
<details>
<summary><b>6. 接口返回 403 / 429</b></summary>

`403`：账号仍 `pending`、已停用、有效期已过或设备超限 —— 拦截页显示原因，设备超限可直接「踢掉其它设备」；`429`：按 IP / 按账号限流（带 `Retry-After`），正常翻阅不会触发，请勿脚本压接口或伪造 UA。
</details>
<details>
<summary><b>7. 一直跳回登录页（401）</b></summary>

access token 过期前 60 秒自动续期，续期失败会主动清本地会话并回登录页（设计行为，避免「看着已登录、实际全部请求失败」）。频繁发生请检查 refresh token 是否被别处撤销（例如同账号在另一台设备退出）。
</details>
<details>
<summary><b>8. 深色 / 深蓝主题下打开正文闪白</b></summary>

正文由 WebView 渲染，白底来自 HTML 模板本身。模板里 `html` / `body` 的 `background` 已按主题注入；新增样式同样要走主题变量，不要写死 `#fff`。
</details>
<details>
<summary><b>9. 切换年份 / 频道时列表抖动或串页</b></summary>

列表 `key` 带 `layout.columns`，列数变化强制重建；每次切换自增 `fetchRequestIdRef`，旧请求返回即丢弃；平板布局参数由 `useMemo` 记忆化，避免每帧重建样式表。
</details>
<details>
<summary><b>10. 长列表越滚越卡 / OOM</b></summary>

封面网格已开 `removeClippedSubviews`、`windowSize={3}`，并刻意不用 Android `elevation`（大量列表项会产生离屏阴影缓冲）。新增列表请沿用这些参数。
</details>
<details>
<summary><b>11. 左右滑动换 tab 误触发</b></summary>

`useSwipeTabs` 判定：横向位移 > 18px 且大于纵向位移 1.6 倍才接管手势，释放时位移 ≥ 60px 才切换，因此上下滚动不会被误判。
</details>
<details>
<summary><b>12. 签名冲突 / 无法覆盖安装</b></summary>

签名 keystore 必须长期备份，换签名只能卸载重装（本地数据会丢）。CI 用 `apksigner verify` 验签；产物只编 `arm64-v8a`，极老的 32 位设备装不上属于预期。
</details>

---

## ⚖️ 许可与声明

- 本仓库**仅供学习与研究使用**，不提供商业使用许可或任何担保。
- 仓库内不包含任何凭据、密钥或数据；敏感配置均在部署侧通过 Secrets / 环境文件注入。
- 使用前请自行确认所在地法律法规与相关服务条款的要求，因使用产生的责任由使用者自行承担。
- 若本项目中的任何内容侵犯了你的权益，请通过仓库 Issue 联系，我们会尽快处理。

---

## 🔗 生态导航

<table>
  <tr>
    <td align="center" width="25%"><b>账号</b><br/><a href="https://github.com/zhaomaota97/focus-auth">focus-auth</a></td>
    <td align="center" width="25%"><b>数据</b><br/><a href="https://github.com/zhaomaota97/focus-db">focus-db</a></td>
    <td align="center" width="25%"><b>部署</b><br/><a href="https://github.com/zhaomaota97/focus-infra">focus-infra</a></td>
    <td align="center" width="25%"><b>OTA</b><br/><a href="https://github.com/zhaomaota97/focus-updates">focus-updates</a></td>
  </tr>
  <tr>
    <td align="center"><b>AI 网关</b><br/><a href="https://github.com/zhaomaota97/focus-llm">focus-llm</a></td>
    <td align="center"><b>阅读器 App</b><br/><a href="https://github.com/zhaomaota97/caixin-app">caixin-app</a></td>
    <td align="center"><b>阅读器 Web</b><br/><a href="https://github.com/zhaomaota97/caixin-web">caixin-web</a></td>
    <td align="center"><b>官网</b><br/><a href="https://github.com/zhaomaota97/focus-website">focus-website</a></td>
  </tr>
  <tr>
    <td align="center"><b>Recall API</b><br/><a href="https://github.com/zhaomaota97/recall-api">recall-api</a></td>
    <td align="center"><b>Recall Web</b><br/><a href="https://github.com/zhaomaota97/recall-web">recall-web</a></td>
    <td align="center"><b>Recall App</b><br/><a href="https://github.com/zhaomaota97/recall-app">recall-app</a></td>
    <td align="center"><b>账账包</b><br/><a href="https://github.com/zhaomaota97/voucherledger">voucherledger</a></td>
  </tr>
</table>

<p align="center"><sub>Focus Suite · 自托管 · 统一账号 · 统一部署</sub></p>
