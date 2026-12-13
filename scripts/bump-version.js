// 鏋勫缓鍓嶆妸 versionCode 鎻愬崌涓?CI 鐨?run number锛坴ersionName 淇濇寔 app.json 閲岀殑 version锛?const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'app.json');
const app = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const runNumber = Number(process.env.GITHUB_RUN_NUMBER || 0);

if (runNumber > 0) {
  app.expo.android = app.expo.android || {};
  app.expo.android.versionCode = runNumber;
  fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
  console.log(`versionCode -> ${runNumber} (versionName ${app.expo.version})`);
} else {
  console.log('鏈缃?GITHUB_RUN_NUMBER锛屼繚鎸佺幇鏈?versionCode');
}
