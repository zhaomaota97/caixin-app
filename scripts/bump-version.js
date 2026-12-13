// 构建前把 versionCode 提升为 CI 的 run number（versionName 保持 app.json 里的 version）
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'app.json');
const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
const app = JSON.parse(raw);
const runNumber = Number(process.env.GITHUB_RUN_NUMBER || 0);

if (runNumber > 0) {
  app.expo.android = app.expo.android || {};
  app.expo.android.versionCode = runNumber;
  fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
  console.log(`versionCode -> ${runNumber} (versionName ${app.expo.version})`);
} else {
  console.log('未设置 GITHUB_RUN_NUMBER，保持现有 versionCode');
}
