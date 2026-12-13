import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

/**
 * 临时调试条：OTA 推下去后，无论界面渲染成什么样，它都会显示在最上层，
 * 用来判断 JS 是否在跑、卡在哪个状态。定位完成后删掉。
 */
export default function DebugPill() {
  const [text, setText] = useState('waiting'); 

  useEffect(() => {
    const tick = () => {
      const d = globalThis.__DBG || {};
      setText(
        [
          `phase=${d.phase ?? '-'}`,
          `restore=${d.restore ?? '-'}`,
          `ready=${d.ready ?? '-'}`,
          `url=${d.authUrl ?? '-'}`,
          `busy=${d.busy ?? '-'}`,
          `loading=${d.pageLoading ?? '-'}`,
          d.err ? `ERR=${String(d.err).slice(0, 80)}` : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    };
    tick();
    const id = setInterval(tick, 600);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={s.wrap} pointerEvents="none">
      <Text style={s.txt} numberOfLines={3}>
        DBG {text}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 99999,
    elevation: 99999,
    backgroundColor: '#ffe066',
    paddingTop: 36,
    paddingBottom: 6,
    paddingHorizontal: 8,
  },
  txt: { color: '#111', fontSize: 10.5, fontFamily: 'monospace' },
});
