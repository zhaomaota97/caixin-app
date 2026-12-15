import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, StyleSheet, ScrollView, Alert, TextInput } from 'react-native';
import * as Updates from 'expo-updates';
import { useTheme } from './ThemeContext';
import { SOURCES } from './sources';
import { redeemCode } from './api';

const APP_VERSION = require('./app.json').expo.version;

/**
 * 左上角「看财新」点开后弹出的侧面板：
 *  - 切换信息源（看财新 / 财新新闻）
 *  - 退出登录
 */
export default function SourcePanel({ visible, current, onSelect, onClose, onLogout, account, me, onRedeemed }) {
  const { theme } = useTheme();
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemInput, setRedeemInput] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);

  const doRedeem = async () => {
    if (!redeemInput.trim() || redeemBusy) return;
    setRedeemBusy(true);
    try {
      const res = await redeemCode(redeemInput.trim());
      const until = res?.validUntil ? String(res.validUntil).slice(0, 10) : '';
      setRedeemInput('');
      setRedeemOpen(false);
      onRedeemed && (await onRedeemed());
      Alert.alert('兑换成功', until ? `有效期至 ${until}` : '已开通');
    } catch (e) {
      Alert.alert('兑换失败', String(e?.message || e));
    } finally {
      setRedeemBusy(false);
    }
  };

  const otaLabel = (() => {
    try {
      if (!Updates.isEnabled) return 'OTA 未启用';
      if (Updates.isEmbeddedLaunch) return '内置包';
      return `OTA ${(Updates.updateId || '').slice(0, 8)}`;
    } catch {
      return 'OTA 状态未知';
    }
  })();

  const checkUpdate = async () => {
    try {
      if (!Updates.isEnabled) {
        Alert.alert('更新', '这个版本没有启用 OTA（需要装一次新版 APK）');
        return;
      }
      const res = await Updates.checkForUpdateAsync();
      if (!res.isAvailable) {
        Alert.alert('更新', '已经是最新版本');
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert('更新', '新版本已下载，下次冷启动（划掉重开）生效');
      } catch (e) {
        // 把 expo-updates 的原生日志一并带出来，方便定位「Failed to check for update」这类错误
        let detail = '';
        try {
          const logs = await Updates.readLogEntriesAsync(60 * 60 * 1000);
          detail = (logs || [])
            .slice(-5)
            .map((l) => `${l.level || 'info'}: ${l.message || ''}`)
            .join('\n');
        } catch {
          detail = '';
        }
        Alert.alert(
          '更新失败',
          String(e?.message || e).slice(0, 400) + (detail ? `\n\n${detail}` : ''),
        );
      }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.root}>
        {/* 点遮罩关闭 */}
        <Pressable style={s.backdrop} onPress={onClose} />

        <View style={[s.panel, { backgroundColor: theme.bg, borderRightColor: theme.border }]}>
          <View style={[s.header, { borderBottomColor: theme.border }]}>
            <View style={[s.mark, { backgroundColor: theme.brand }]}>
              <Text style={s.markText}>财</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.brand, { color: theme.text }]}>看财新</Text>
              {account ? (
                <Text style={[s.account, { color: theme.subText }]} numberOfLines={1}>
                  {account}
                </Text>
              ) : null}
            </View>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 8 }}>
            <Text style={[s.sectionTitle, { color: theme.subText }]}>信息源</Text>
            {SOURCES.map((item) => {
              const active = item.key === current;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[s.row, active && { backgroundColor: theme.cardBg }]}
                  onPress={() => onSelect(item.key)}
                  activeOpacity={0.7}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[s.rowTitle, { color: active ? theme.brand : theme.text }]}>
                      {item.name}
                    </Text>
                    <Text style={[s.rowHint, { color: theme.subText }]} numberOfLines={1}>
                      {item.hint}
                    </Text>
                  </View>
                  {active ? <Text style={[s.check, { color: theme.brand }]}>✓</Text> : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={[s.footer, { borderTopColor: theme.border }]}>
            <TouchableOpacity onPress={checkUpdate} activeOpacity={0.7} style={{ paddingVertical: 10 }}>
              <Text style={[s.footerAction, { color: theme.text }]}>检查更新</Text>
            </TouchableOpacity>
            <Text style={[s.version, { color: theme.mutedText }]} numberOfLines={1}>
              v{APP_VERSION} · {otaLabel}
            </Text>
            {me && me.role !== 'admin' ? (
              <Text style={[s.version, { color: theme.mutedText }]} numberOfLines={1}>
                {me.permanent || !me.validUntil
                  ? '长期有效'
                  : `有效期至 ${String(me.validUntil).slice(0, 10)}`}
              </Text>
            ) : null}

            <TouchableOpacity
              onPress={() => setRedeemOpen((v) => !v)}
              activeOpacity={0.7}
              style={{ paddingVertical: 8 }}
            >
              <Text style={[s.version, { color: theme.mutedText, textDecorationLine: 'underline' }]}>
                兑换激活码
              </Text>
            </TouchableOpacity>
            {redeemOpen ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <TextInput
                  style={[s.redeemInput, { color: theme.text, borderColor: theme.border }]}
                  value={redeemInput}
                  onChangeText={setRedeemInput}
                  placeholder="激活码"
                  placeholderTextColor={theme.mutedText}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  onPress={doRedeem}
                  disabled={redeemBusy || !redeemInput.trim()}
                  style={[s.redeemBtn, { backgroundColor: theme.brand, opacity: redeemBusy || !redeemInput.trim() ? 0.5 : 1 }]}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>兑换</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <TouchableOpacity onPress={onLogout} activeOpacity={0.7} style={{ paddingVertical: 10, marginTop: 4 }}>
              <Text style={[s.logoutText, { color: theme.brand }]}>退出登录</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },
  panel: {
    width: 292,
    height: '100%',
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingTop: 44,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  mark: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  markText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  brand: { fontSize: 17, fontWeight: '800' },
  account: { fontSize: 12, marginTop: 2 },
  sectionTitle: { fontSize: 11.5, fontWeight: '700', letterSpacing: 1, paddingHorizontal: 18, marginTop: 14, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 10,
    marginHorizontal: 8,
  },
  rowTitle: { fontSize: 15.5, fontWeight: '700' },
  rowHint: { fontSize: 11.5, marginTop: 2 },
  check: { fontSize: 16, fontWeight: '800', marginLeft: 8 },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerAction: { fontSize: 14.5, fontWeight: '700' },
  redeemInput: { flex: 1, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderRadius: 8, fontSize: 13, letterSpacing: 1 },
  redeemBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
  version: { fontSize: 11.5, marginTop: 2 },
  logoutText: { fontSize: 15, fontWeight: '700' },
});
