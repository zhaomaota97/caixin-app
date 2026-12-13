import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

/**
 * 临时调试条：把关键状态显示在最上层，定位白屏问题用。
 * 定位完成后删除（连同 App.js / LoginScreen.js 里的 __DBG 埋点）。
 */
export default function DebugPill() {
  const [lines, setLines] = useState([]);

  useEffect(() => {
    const tick = () => {
      const d = globalThis.__DBG || {};
      const out = [];
      out.push(`phase=${d.phase ?? '-'} ready=${d.ready ?? '-'} busy=${d.busy ?? '-'} load=${d.pageLoading ?? '-'}`);
      if (d.authUrl) out.push(`url=${String(d.authUrl).slice(0, 78)}`);
      if (d.ev) out.push(`ev=${d.ev} prog=${d.prog ?? '-'}`);
      if (d.wv) out.push(`wv=${String(d.wv).slice(0, 150)}`);
      if (d.err) out.push(`ERR=${String(d.err).slice(0, 80)}`);
      setLines(out);
    };
    tick();
    const id = setInterval(tick, 600);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={s.wrap} pointerEvents="none">
      {lines.map((t, i) => (
        <Text key={i} style={s.txt} numberOfLines={2}>
          {t}
        </Text>
      ))}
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
    paddingTop: 34,
    paddingBottom: 5,
    paddingHorizontal: 8,
  },
  txt: { color: '#111', fontSize: 10, fontFamily: 'monospace', lineHeight: 14 },
});
