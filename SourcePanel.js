import React from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useTheme } from './ThemeContext';
import { SOURCES } from './sources';

/**
 * 左上角「看财新」点开后弹出的侧面板：
 *  - 切换信息源（看财新 / 财新新闻）
 *  - 退出登录
 */
export default function SourcePanel({ visible, current, onSelect, onClose, onLogout, account }) {
  const { theme } = useTheme();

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

          <TouchableOpacity
            style={[s.logout, { borderTopColor: theme.border }]}
            onPress={onLogout}
            activeOpacity={0.7}
          >
            <Text style={[s.logoutText, { color: theme.brand }]}>退出登录</Text>
          </TouchableOpacity>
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
  logout: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginBottom: 20,
  },
  logoutText: { fontSize: 15, fontWeight: '700' },
});
