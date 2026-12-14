/**
 * 启动冒烟测试：在 Node 里把 App 渲染一遍，捕捉「白屏」背后的真实异常。
 * 运行：npx jest --config jest.config.js 2>&1 | tail -60
 */
import React from 'react';
import renderer from 'react-test-renderer';

describe('startup', () => {
  test('App 能渲染（不抛异常）', async () => {
    jest.mock('expo-updates', () => ({
      isEnabled: true,
      runtimeVersion: '1.0.0',
      updateId: null,
      isEmbeddedLaunch: true,
      checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })),
      fetchUpdateAsync: jest.fn(async () => ({})),
      reloadAsync: jest.fn(async () => {}),
    }));

    let App;
    try {
      // eslint-disable-next-line global-require
      App = require('../App').default;
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('MODULE_LOAD_ERROR:', e?.message, '\n', e?.stack);
      throw e;
    }

    let tree;
    try {
      tree = renderer.create(<App />);
      await new Promise((r) => setTimeout(r, 300));
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('RENDER_ERROR:', e?.message, '\n', e?.stack);
      throw e;
    }
    expect(tree.toJSON()).toBeTruthy();
  });
});
