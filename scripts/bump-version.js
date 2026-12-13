// 构建前统一版本号：
//   versionName  = <主>.<次>.<构建号>   （例如 1.0.28，每次发版都会变）
//   versionCode  = 构建号
//   runtimeVersion 固定为 "1"，让 OTA 不随 versionName 变化而失效
//   （原生能力不兼容时，手动把 runtimeVersion 改成 "2"）
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'app.json');
const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
const app = JSON.parse(raw);
const runNumber = Number(process.env.GITHUB_RUN_NUMBER || 0);

if (runNumber > 0) {
  const current = String(app.expo.version || '1.0.0');
  const parts = current.split('.');
  const major = parts[0] || '1';
  const minor = parts[1] || '0';

  app.expo.version = `${major}.${minor}.${runNumber}`;
  app.expo.android = app.expo.android || {};
  app.expo.android.versionCode = runNumber;
  // OTA 的兼容边界与展示版本解耦：JS 更新永远可用
  app.expo.runtimeVersion = '1';

  fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
  console.log(
    `versionName -> ${app.expo.version} / versionCode -> ${runNumber} / runtimeVersion -> ${app.expo.runtimeVersion}`,
  );
} else {
  console.log('未设置 GITHUB_RUN_NUMBER，保持现有版本号');
}
