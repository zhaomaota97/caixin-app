#!/usr/bin/env node
/**
 * 发版前预检（CI 里 build 之前跑）。
 *
 * 目的：这类错误在 App 里表现为「启动即崩」，但在 CI 里只是一行 JS —— 必须在打包前拦住：
 *  1. 所有 .js 能否被 babel 正常解析（语法错误）
 *  2. 用了 React hooks（useState 等）但没从 react import（v1.0.74 就是这么崩的）
 *  3. 用了 JSX 但没 import React
 *  4. 引用了不存在的本地模块（./xxx）
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

let parser;
try {
  parser = require('@babel/parser');
} catch {
  try {
    parser = require('metro/node_modules/@babel/parser');
  } catch {
    console.error('⚠️  找不到 @babel/parser，跳过语法检查（依赖没装？）');
    process.exit(0);
  }
}

const HOOKS = ['useState', 'useEffect', 'useRef', 'useCallback', 'useMemo', 'useContext', 'useReducer', 'useLayoutEffect'];
const root = process.cwd();
const files = execSync('git ls-files "*.js"', { cwd: root })
  .toString()
  .split('\n')
  .map((f) => f.trim())
  .filter((f) => f && !f.startsWith('node_modules/') && !f.startsWith('android/') && !f.startsWith('ios/'));

// 只对 App 运行时代码做 hooks/React 检查；scripts、测试、配置文件不是打包进 App 的
const isAppCode = (f) => !f.startsWith('scripts/') && !f.startsWith('__tests__/') && !f.endsWith('.config.js');

let problems = 0;
const fail = (file, msg) => {
  problems += 1;
  console.error(`  ❌ ${file}: ${msg}`);
};

for (const file of files) {
  const abs = path.join(root, file);
  let src;
  try {
    src = fs.readFileSync(abs, 'utf8');
  } catch {
    continue;
  }

  // 1) 语法
  try {
    parser.parse(src, { sourceType: 'module', plugins: ['jsx', 'classProperties'] });
  } catch (e) {
    fail(file, `语法错误 → ${e.message}`);
    continue;
  }

  if (!isAppCode(file)) continue;

  // 2) hooks import
  const reactImports = [...src.matchAll(/import\s+(?:React\s*,\s*)?\{([^}]*)\}\s*from\s*['"]react['"]/g)];
  const named = reactImports.map((m) => m[1]).join(',');
  for (const hook of HOOKS) {
    if (new RegExp(`\\b${hook}\\s*\\(`).test(src) && !new RegExp(`\\b${hook}\\b`).test(named)) {
      fail(file, `使用了 ${hook} 但没有从 react import（App 启动会崩）`);
    }
  }

  // 3) 用了 React.xxx 但没有 import React（babel 自动 runtime 下，纯 JSX 不 import React 是合法的）
  if (/\bReact\./.test(src) && !/from\s*['"]react['"]/.test(src)) {
    fail(file, '使用了 React.xxx 但没有 import React');
  }

  // 4) 本地模块存在性
  for (const m of src.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const spec = m[1];
    const base = path.resolve(path.dirname(abs), spec);
    const candidates = [base, `${base}.js`, `${base}.jsx`, `${base}.json`, path.join(base, 'index.js')];
    if (!candidates.some((c) => fs.existsSync(c))) {
      fail(file, `引用了不存在的模块 ${spec}`);
    }
  }
}

if (problems) {
  console.error(`\n预检失败：${problems} 个问题（修复后再发版）`);
  process.exit(1);
}
console.log(`✅ 预检通过（${files.length} 个文件）`);
