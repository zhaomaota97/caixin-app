import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';

/**
 * 启动兜底：把 JS 异常直接显示在屏幕上（而不是白屏）。
 * 正式环境看不到红屏，用户截图就能把错误发出来。
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    this.setState({ info });
    // eslint-disable-next-line no-console
    console.error('[startup-crash]', error?.message, error?.stack, info?.componentStack);
  }

  render() {
    const { error, info } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={s.wrap}>
        <Text style={s.title}>启动失败</Text>
        <ScrollView style={s.box}>
          <Text style={s.msg} selectable>
            {String(error?.message || error)}
          </Text>
          <Text style={s.stack} selectable>
            {String(error?.stack || '').slice(0, 1200)}
          </Text>
          <Text style={s.stack} selectable>
            {String(info?.componentStack || '').slice(0, 800)}
          </Text>
        </ScrollView>
        <TouchableOpacity style={s.btn} onPress={() => this.setState({ error: null, info: null })}>
          <Text style={s.btnText}>重试</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff', padding: 20, paddingTop: 60 },
  title: { fontSize: 20, fontWeight: '800', color: '#b00020', marginBottom: 12 },
  box: { flex: 1, backgroundColor: '#f6f6f6', borderRadius: 10, padding: 12 },
  msg: { fontSize: 14, fontWeight: '700', color: '#111', marginBottom: 10 },
  stack: { fontSize: 11, color: '#444', marginBottom: 10, fontFamily: 'monospace' },
  btn: { marginTop: 16, backgroundColor: '#111', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
