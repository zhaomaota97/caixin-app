/**
 * 鍚姩鍐掔儫娴嬭瘯锛氬湪 Node 閲屾妸 App 娓叉煋涓€閬嶏紝鎹曡幏銆岀櫧灞忋€嶈儗鍚庣殑鐪熷疄寮傚父銆? * 杩愯锛歯px jest --config jest.config.js 2>&1 | tail -60
 */
import React from 'react';
import renderer from 'react-test-renderer';

describe('startup', () => {
  test('App 鑳芥覆鏌擄紙涓嶆姏寮傚父锛?, async () => {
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
