import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  TextInput,
  Modal,
  Pressable,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { listNews, listNewsChannels } from '../api';
import { useSwipeTabs } from './useSwipeTabs';
import { useTheme } from '../ThemeContext';
import { useResponsive, centeredContent } from '../responsive';

const PAGE_SIZE = 20;

// 频道顺序（与 crawler 的抓取顺序一致，避免按条数排出来忽上忽下）
const PREFERRED_ORDER = [
  '金融', '政经', '经济', '公司', '世界', '观点', '宏观',
  '科技', '地产', '汽车', '消费', '能源', '健康', '环科', '民生', '数字说',
];

// 接口暂时没返回频道时的兜底
const FALLBACK_CHANNELS = [
  '金融', '政经', '经济', '公司', '世界',
  '观点', '宏观', '科技', '地产', '汽车',
  '消费', '能源', '健康', '环科', '民生', '数字说',
];

const ALL = '全部';

function todayKeys() {
  const pad = (n) => String(n).padStart(2, '0');
  const key = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  const t = new Date();
  const y = new Date(t);
  y.setDate(y.getDate() - 1);
  return { today: key(t), yesterday: key(y) };
}

/** publish_date → 今天 / 昨天 / 12月14日 */
function groupLabel(publishDate) {
  if (!publishDate) return '更早';
  const { today, yesterday } = todayKeys();
  if (publishDate === today) return '今天';
  if (publishDate === yesterday) return '昨天';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(publishDate);
  if (!m) return publishDate;
  const sameYear = Number(m[1]) === new Date().getFullYear();
  return sameYear ? `${Number(m[2])}月${Number(m[3])}日` : `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}

/** 扁平列表 → 带日期分组头的行 */
function withHeaders(items, groupDates) {
  if (!groupDates) return items.map((item) => ({ type: 'item', item, key: `n_${item.id}` }));
  const out = [];
  let last = null;
  for (const item of items) {
    const label = groupLabel(item.publish_date);
    if (label !== last) {
      out.push({ type: 'header', label, key: `h_${label}` });
      last = label;
    }
    out.push({ type: 'item', item, key: `n_${item.id}` });
  }
  return out;
}

/** 搜索关键词高亮 */
const Highlight = React.memo(function Highlight({ text, keyword, style, highlightStyle, numberOfLines }) {
  if (!keyword || !text) return <Text style={style} numberOfLines={numberOfLines}>{text || ''}</Text>;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((part, i) =>
        part.toLowerCase() === keyword.toLowerCase() ? (
          <Text key={i} style={highlightStyle}>{part}</Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
});

const NewsRow = React.memo(({ item, onPress, s, theme, keyword }) => (
  <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={0.75}>
    <View style={s.rowMain}>
      <Highlight
        text={item.title}
        keyword={keyword}
        style={s.title}
        highlightStyle={s.highlight}
        numberOfLines={2}
      />
      {item.summary ? (
        <Highlight
          text={item.summary}
          keyword={keyword}
          style={s.summary}
          highlightStyle={s.highlight}
          numberOfLines={2}
        />
      ) : null}
      <View style={s.metaRow}>
        {item.source ? (
          <View style={[s.chip, { backgroundColor: theme.brandLight }]}>
            <Text style={[s.chipText, { color: theme.brand === theme.bg ? theme.headerText : theme.brand }]}>
              {item.source}
            </Text>
          </View>
        ) : null}
        {item.has_body === false ? (
          <View style={s.pendingChip}>
            <Text style={s.pendingChipText}>待补全文</Text>
          </View>
        ) : null}
        {item.author ? (
          <Text style={s.author} numberOfLines={1}>
            {item.author}
          </Text>
        ) : null}
      </View>
    </View>
    {item.cover_image ? (
      <ExpoImage
        source={{ uri: item.cover_image }}
        style={s.thumb}
        contentFit="cover"
        cachePolicy="disk"
        recyclingKey={item.cover_image}
        transition={180}
      />
    ) : null}
  </TouchableOpacity>
));

export default function NewsScreen({ navigation }) {
  const { theme, themeId, setThemeId, THEMES } = useTheme();
  const layout = useResponsive();
  const s = useMemo(() => makeStyles(theme, layout), [theme, layout]);

  const [channels, setChannels] = useState([ALL, ...FALLBACK_CHANNELS]);
  const [channel, setChannel] = useState(ALL);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');

  // 搜索
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchHistory, setSearchHistory] = useState([]);
  const searchOffsetRef = useRef(0);
  const searchQueryRef = useRef('');
  const searchTimerRef = useRef(null);
  const searchLoadingRef = useRef(false);

  const [themeModal, setThemeModal] = useState(false);

  const pageRef = useRef(0);
  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);
  const channelRef = useRef(ALL);
  const newsListRef = useRef(null);

  // 主题切换按钮放到导航栏右上角（与周刊页一致）
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={() => setThemeModal(true)} style={{ marginRight: 4, padding: 8 }}>
          <Text style={{ fontSize: 18, color: theme.headerText }}>◐</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, theme.headerText]);

  // 搜索历史（与周刊页共用同一个 key）
  useEffect(() => {
    AsyncStorage.getItem('search_history')
      .then((v) => {
        if (v) {
          try {
            setSearchHistory(JSON.parse(v));
          } catch {
            // 坏数据忽略
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  // 频道 tab
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sortByPreferred = (list) => {
        const rank = (n) => {
          const i = PREFERRED_ORDER.indexOf(n);
          return i === -1 ? PREFERRED_ORDER.length + 1 : i;
        };
        return [...list].sort((a, b) => rank(a) - rank(b));
      };
      try {
        const data = await listNewsChannels();
        const list = (data.items || []).map((x) => x.source).filter(Boolean);
        if (!cancelled && list.length) setChannels([ALL, ...sortByPreferred(list)]);
      } catch {
        // 保留兜底频道
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async ({ reset = false } = {}) => {
    const ch = channelRef.current;
    // 切频道（reset）必须打断在飞请求；只有翻页才受 loading 锁保护
    if (loadingRef.current && !reset) return;
    loadingRef.current = true;
    const requestId = ++requestIdRef.current;
    if (reset) {
      pageRef.current = 0;
      setHasMore(true);
      setError('');
    }
    setLoading(true);
    try {
      const data = await listNews({
        page: pageRef.current,
        pageSize: PAGE_SIZE,
        channel: ch === ALL ? '' : ch,
      });
      if (requestId !== requestIdRef.current) return;
      const list = data.items || [];
      setItems((prev) => (reset || pageRef.current === 0 ? list : [...prev, ...list]));
      pageRef.current += 1;
      setHasMore(list.length === PAGE_SIZE);
    } catch (e) {
      if (requestId === requestIdRef.current) setError(e.message || '加载失败');
      console.warn('[news]', e.message);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
      loadingRef.current = false;
    }
  }, []);

  useEffect(() => {
    setItems([]);
    load({ reset: true });
    if (newsListRef && newsListRef.current) {
      newsListRef.current.scrollToOffset({ offset: 0, animated: false });
    }
  }, [load, channel]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load({ reset: true });
  }, [load]);

  const onSelectChannel = useCallback((name) => {
    if (name === channelRef.current) return;
    channelRef.current = name;
    setChannel(name);
  }, []);

  // ── 搜索 ──
  const doSearch = useCallback(async (text, offset) => {
    if (!text.trim() || searchLoadingRef.current) return;
    searchLoadingRef.current = true;
    setSearching(true);
    try {
      const data = await listNews({
        page: Math.floor(offset / PAGE_SIZE),
        pageSize: PAGE_SIZE,
        q: text.trim(),
      });
      const list = data.items || [];
      setSearchResults((prev) => (offset === 0 ? list : [...prev, ...list]));
      setSearchHasMore(list.length === PAGE_SIZE);
      searchOffsetRef.current = offset + list.length;
      if (offset === 0) {
        const hist = [text.trim(), ...searchHistory.filter((h) => h !== text.trim())].slice(0, 10);
        setSearchHistory(hist);
        AsyncStorage.setItem('search_history', JSON.stringify(hist)).catch(() => {});
      }
    } catch (e) {
      console.warn('[news search]', e.message);
    } finally {
      searchLoadingRef.current = false;
      setSearching(false);
    }
  }, [searchHistory]);

  const onQueryChange = useCallback(
    (text) => {
      setQuery(text);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      if (!text.trim()) {
        setSearchResults([]);
        return;
      }
      searchTimerRef.current = setTimeout(() => {
        searchQueryRef.current = text;
        searchOffsetRef.current = 0;
        doSearch(text, 0);
      }, 400);
    },
    [doSearch],
  );

  const loadMoreSearch = useCallback(() => {
    if (!searchLoadingRef.current && searchHasMore) {
      doSearch(searchQueryRef.current, searchOffsetRef.current);
    }
  }, [doSearch, searchHasMore]);

  const clearAll = useCallback(() => {
    setQuery('');
    setSearchResults([]);
    searchOffsetRef.current = 0;
  }, []);

  const rows = useMemo(() => withHeaders(items, !query), [items, query]);
  const isSearching = !!query.trim();

  const renderEmpty = () => {
    if (loading || (isSearching && searching)) return null;
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>{error ? '加载失败' : isSearching ? '暂无结果' : '还没有新闻数据'}</Text>
        <Text style={s.emptyHint}>
          {error ? error : isSearching ? '换个关键词试试' : '新闻源接入后，这里会按时间流展示每日要闻。'}
        </Text>
      </View>
    );
  };

  const themeList = Object.values(THEMES);

  // 左右滑动切换频道 tab
  // 注意：必须走 onSelectChannel —— 它会同步 channelRef，load() 读的是 channelRef；
  // 直接 setChannel 的话 tab 会变但列表仍按旧频道请求（滑动切换不刷新数据的 bug 就出在这）
  const swipeHandlers = useSwipeTabs({ tabs: channels, current: channel, onChange: onSelectChannel });

  return (
    <View style={s.root} {...swipeHandlers}>
      {/* 搜索框（与周刊页同款） */}
      <View style={s.searchWrap}>
        <TextInput
          style={s.searchInput}
          value={query}
          onChangeText={onQueryChange}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          placeholder="请输入要搜索的信息"
          placeholderTextColor={theme.searchPlaceholder}
          returnKeyType="search"
          clearButtonMode="never"
          underlineColorAndroid="transparent"
        />
        {query ? (
          <TouchableOpacity onPress={clearAll} style={s.clearBtn}>
            <Text style={s.clearIcon}>×</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {!query && searchFocused && searchHistory.length > 0 ? (
        <View style={s.historyWrap}>
          <View style={s.historyHeader}>
            <Text style={s.historyTitle}>最近搜索</Text>
            <TouchableOpacity
              onPress={() => {
                setSearchHistory([]);
                AsyncStorage.removeItem('search_history').catch(() => {});
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={s.historyClearBtn}>清空</Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            {searchHistory.map((h) => (
              <TouchableOpacity
                key={h}
                style={s.historyItem}
                onPress={() => {
                  setQuery(h);
                  searchQueryRef.current = h;
                  searchOffsetRef.current = 0;
                  doSearch(h, 0);
                  setSearchFocused(false);
                }}
              >
                <Text style={s.historyText} numberOfLines={1}>
                  {h}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : (
        <>
          {/* 频道 tab（与周刊页年份 tab 同一套样式） */}
          {!query ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.tabsScroll}
              contentContainerStyle={s.tabsContent}
            >
              {channels.map((name) => {
                const isActive = channel === name;
                return (
                  <TouchableOpacity
                    key={name}
                    onPress={() => onSelectChannel(name)}
                    style={s.tab}
                    activeOpacity={0.6}
                  >
                    <Text style={[s.tabText, isActive && s.tabActiveText]}>{name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {query ? (
            <FlatList
              key="search"
              data={searchResults}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <NewsRow
                  item={item}
                  s={s}
                  theme={theme}
                  keyword={searchQueryRef.current}
                  onPress={() => navigation.navigate('Article', { newsId: item.id })}
                />
              )}
              keyboardDismissMode="on-drag"
              onEndReached={loadMoreSearch}
              onEndReachedThreshold={0.6}
              removeClippedSubviews
              contentContainerStyle={centeredContent(layout, s.searchListContent)}
              ListEmptyComponent={renderEmpty}
              ListFooterComponent={
                searching && searchResults.length > 0 ? (
                  <ActivityIndicator style={{ marginVertical: 20 }} color={theme.brand} />
                ) : null
              }
            />
          ) : (
            <FlatList
              ref={newsListRef}
              data={rows}
              keyExtractor={(row) => row.key}
              contentContainerStyle={centeredContent(layout, s.listContent)}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={theme.brand}
                  colors={[theme.brand]}
                />
              }
              ListEmptyComponent={renderEmpty}
              onEndReachedThreshold={0.6}
              onEndReached={() => {
                if (hasMore && !loading) load();
              }}
              removeClippedSubviews
              keyboardDismissMode="on-drag"
              ListFooterComponent={
                loading && items.length > 0 ? (
                  <ActivityIndicator style={{ marginVertical: 20 }} color={theme.brand} />
                ) : !hasMore && items.length > 0 ? (
                  <Text style={s.noMore}>— 已加载全部 —</Text>
                ) : null
              }
              renderItem={({ item: row }) => {
                if (row.type === 'header') {
                  return (
                    <View style={s.headerWrap}>
                      <Text style={[s.headerText, { color: theme.text }]}>{row.label}</Text>
                      <View style={[s.headerLine, { backgroundColor: theme.border }]} />
                    </View>
                  );
                }
                return (
                  <NewsRow
                    item={row.item}
                    s={s}
                    theme={theme}
                    onPress={() => navigation.navigate('Article', { newsId: row.item.id })}
                  />
                );
              }}
            />
          )}
        </>
      )}

      {/* 主题切换（与周刊页同款弹窗） */}
      <Modal visible={themeModal} transparent animationType="fade" onRequestClose={() => setThemeModal(false)}>
        <Pressable style={s.overlay} onPress={() => setThemeModal(false)}>
          <View style={[s.modalBox, { backgroundColor: theme.cardBg }]}>
            <Text style={[s.modalTitle, { color: theme.text }]}>切换主题</Text>
            {themeList.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[s.themeRow, themeId === t.id && { backgroundColor: t.brandLight }]}
                onPress={() => {
                  setThemeId(t.id);
                  setThemeModal(false);
                }}
              >
                <View style={[s.themeCircle, { backgroundColor: t.brand }]} />
                <Text style={[s.themeLabel, { color: theme.text }]}>{t.label}</Text>
                {themeId === t.id && <Text style={{ color: t.brand, fontWeight: '800', fontSize: 16 }}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

function makeStyles(theme, layout) {
  const fs = layout.fontScale || 1;
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    // 搜索框：与周刊页完全一致
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.searchBg,
      marginHorizontal: 16,
      marginTop: 12,
      marginBottom: 4,
      height: 44,
      borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
    },
    searchInput: {
      flex: 1,
      height: '100%',
      paddingVertical: 0,
      paddingLeft: 20,
      includeFontPadding: false,
      color: theme.searchText,
      fontSize: 16,
    },
    clearBtn: {
      justifyContent: 'center',
      alignItems: 'center',
      height: '100%',
      paddingLeft: 10,
      paddingRight: 16,
    },
    clearIcon: { color: theme.mutedText, fontSize: 24, fontWeight: '300', marginTop: -2 },
    // 频道 tab：与周刊页年份 tab 同一套度量（选中放大加粗）
    tabsScroll: { flexGrow: 0 },
    tabsContent: { paddingHorizontal: 20, gap: 24, alignItems: 'baseline' },
    tab: { paddingVertical: 8 },
    tabText: {
      fontSize: 16,
      color: theme.mutedText,
      fontWeight: '500',
      includeFontPadding: false,
      letterSpacing: 0.5,
    },
    tabActiveText: { fontSize: 22, color: theme.text, fontWeight: '900', letterSpacing: 0 },
    listContent: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },
    searchListContent: { paddingHorizontal: 20, paddingBottom: 30 },
    headerWrap: { flexDirection: 'row', alignItems: 'center', paddingTop: 16, paddingBottom: 4 },
    headerText: { fontSize: 13 * fs, fontWeight: '700', marginRight: 10 },
    headerLine: { flex: 1, height: StyleSheet.hairlineWidth },
    row: {
      flexDirection: 'row',
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    rowMain: { flex: 1, paddingRight: 12 },
    title: { fontSize: 16.5 * fs, fontWeight: '700', color: theme.text, lineHeight: 23 * fs },
    summary: { marginTop: 6, fontSize: 13.5 * fs, color: theme.subText, lineHeight: 20 * fs },
    highlight: { color: theme.brand, fontWeight: '800', backgroundColor: theme.brandLight },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    chip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4, marginRight: 8 },
    chipText: { fontSize: 11 * fs, fontWeight: '700' },
    pendingChip: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(150,150,150,0.18)',
    marginRight: 6,
  },
  pendingChipText: { fontSize: 10.5, color: '#8a8a8a' },
  author: { flex: 1, fontSize: 11.5 * fs, color: theme.mutedText },
    thumb: { width: 96, height: 72, borderRadius: 6, backgroundColor: theme.sectionBg },
    empty: { alignItems: 'center', paddingTop: 90, paddingHorizontal: 24 },
    emptyTitle: { fontSize: 15.5 * fs, fontWeight: '700', color: theme.text },
    emptyHint: {
      marginTop: 8,
      fontSize: 13 * fs,
      color: theme.subText,
      textAlign: 'center',
      lineHeight: 20 * fs,
    },
    noMore: { textAlign: 'center', color: theme.mutedText, fontSize: 13, marginVertical: 18 },
    // 搜索历史
    historyWrap: { flex: 1 },
    historyHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 14,
    },
    historyTitle: {
      fontSize: 13,
      color: theme.mutedText,
      fontWeight: '600',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    historyClearBtn: { fontSize: 14, color: theme.brand, fontWeight: '500' },
    historyItem: {
      paddingHorizontal: 20,
      paddingVertical: 15,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    historyText: { fontSize: 16, color: theme.text },
    // 主题弹窗
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalBox: {
      borderRadius: 20,
      padding: 24,
      width: 280,
      shadowColor: '#000',
      shadowOpacity: 0.25,
      shadowRadius: 24,
      elevation: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 20, textAlign: 'center', letterSpacing: 0.5 },
    themeRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, marginBottom: 6 },
    themeCircle: { width: 24, height: 24, borderRadius: 12, marginRight: 14 },
    themeLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  });
}
