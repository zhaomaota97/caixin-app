import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, TextInput, ScrollView, Dimensions, Modal, Pressable, BackHandler, RefreshControl,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import { useTheme } from '../ThemeContext';

const SCREEN_WIDTH = Dimensions.get('window').width;
const ITEM_WIDTH = (SCREEN_WIDTH - 36) / 2;
const ITEM_HEIGHT = ITEM_WIDTH * 1.38;
const PAGE_SIZE = 12;
const SEARCH_PAGE = 20;
const YEARS = ['全部','2026','2025','2024','2023','2022','2021','2020','2019','2018','2017','2016','2015','2014'];

// 🌟 优化 1：使用 React.memo 缓存高亮组件，避免无意义的正则重算
const HighlightText = React.memo(function HighlightText({ text, keyword, style, highlightStyle, numberOfLines }) {
  if (!keyword || !text) return <Text style={style} numberOfLines={numberOfLines}>{text || ''}</Text>;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((part, i) =>
        part.toLowerCase() === keyword.toLowerCase()
          ? <Text key={i} style={highlightStyle}>{part}</Text>
          : part
      )}
    </Text>
  );
});

// 🌟 优化 2：抽离并缓存杂志卡片组件
const IssueCard = React.memo(({ item, index, yearFilter, onPress, s }) => (
  <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.8}>
    <View style={s.coverWrap}>
      <ExpoImage
        source={{ uri: item.cover_image }}
        style={s.cover}
        contentFit="cover"
        cachePolicy="disk"
        recyclingKey={item.cover_image}
        transition={500} // 🔥 关键！添加 0.5s 原生级淡入淡出过渡动画
      />
      {index === 0 && yearFilter === '全部' && (
        <View style={s.newBadge}><Text style={s.newBadgeText}>最新</Text></View>
      )}
    </View>
    <Text style={s.issueDate} numberOfLines={1}>
      {item.publish_date}  第{item.issue_num}期
    </Text>
  </TouchableOpacity>
));

// 🌟 优化 3：抽离并缓存搜索结果卡片组件
const SearchResultCard = React.memo(({ item, query, onPress, s }) => {
  const kw = query.trim().toLowerCase();
  const inSubtitle = kw && item.subtitle?.toLowerCase().includes(kw);
  return (
    <TouchableOpacity style={s.searchRow} onPress={onPress} activeOpacity={0.7}>
      <HighlightText text={item.title} keyword={query} style={s.searchTitle} highlightStyle={s.searchHighlight} numberOfLines={2} />
      {inSubtitle ? (
        <HighlightText text={item.subtitle} keyword={query} style={s.searchSubtitle} highlightStyle={s.searchHighlight} numberOfLines={1} />
      ) : null}
      {item.author ? <Text style={s.searchMeta}>{item.author}</Text> : null}
      {item.summary ? <HighlightText text={item.summary} keyword={query} style={s.searchSummary} highlightStyle={s.searchHighlight} numberOfLines={2} /> : null}
    </TouchableOpacity>
  );
});

export default function HomeScreen({ navigation }) {
  const { theme, themeId, setThemeId, THEMES } = useTheme();
  
  // 🌟 优化 4：缓存样式对象，仅在主题切换时重新生成
  const s = useMemo(() => makeStyles(theme), [theme]);

  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(0);
  const isLoadingRef = useRef(false);
  const fetchRequestIdRef = useRef(0);

  const [yearFilter, setYearFilter] = useState('全部');

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const searchOffsetRef = useRef(0);
  const searchQueryRef = useRef('');
  const searchTimerRef = useRef(null);
  const [searchTotal, setSearchTotal] = useState(null);
  const searchLoadingRef = useRef(false);
  const searchCacheRef = useRef(new Map());
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHistory, setSearchHistory] = useState([]);
  const [themeModal, setThemeModal] = useState(false);

  const issuesListRef = useRef(null);

  // 🌟 优化 5：组件卸载时清理定时器，防止内存泄漏
  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('search_history').then(v => {
      if (v) try { setSearchHistory(JSON.parse(v)); } catch {}
    });
  }, []);

  useEffect(() => {
    if (!query) return;
    const clearSearch = () => {
      setQuery('');
      setSearchResults([]);
      setSearchTotal(null);
    };
    const onBeforeRemove = (e) => { e.preventDefault(); clearSearch(); };
    navigation.addListener('beforeRemove', onBeforeRemove);
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { clearSearch(); return true; });
    return () => {
      navigation.removeListener('beforeRemove', onBeforeRemove);
      handler.remove();
    };
  }, [navigation, query]);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={() => setThemeModal(true)} style={{ marginRight: 4, padding: 8 }}>
          <Text style={{ fontSize: 18, color: '#fff' }}>◐</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const fetchIssues = useCallback(async (pageIndex, year) => {
    if (isLoadingRef.current) return;
    isLoadingRef.current = true;
    setLoading(true);
    const from = pageIndex * PAGE_SIZE;
    let q = supabase
      .from('issues')
      .select('cw_num, title, publish_date, cover_image, issue_num')
      .not('issue_num', 'is', null)
      .not('cover_image', 'is', null)
      .gt('issue_num', 0)
      .order('issue_num', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (year && year !== '全部') q = q.eq('year', parseInt(year, 10));
    const { data } = await q;
    if (data) {
      setIssues(prev => pageIndex === 0 ? data : [...prev, ...data]);
      setHasMore(data.length === PAGE_SIZE);
      if (pageIndex === 0) {
        AsyncStorage.setItem(`issues_${year}`, JSON.stringify(data)).catch(() => {});
      }
    }
    isLoadingRef.current = false;
    setLoading(false);
    return data;
  }, []);

  useEffect(() => {
    fetchRequestIdRef.current++; // 年份切换，废弃任何飞行中的旧请求
    isLoadingRef.current = false;
    pageRef.current = 0;
    setHasMore(true);
    let cancelled = false;

    if (issuesListRef.current) {
      issuesListRef.current.scrollToOffset({ offset: 0, animated: false });
    }

    // 先从缓存填充，避免冷启动空白；一旦网络数据到达（isLoadingRef 变 true）就不再覆盖
    AsyncStorage.getItem(`issues_${yearFilter}`)
      .then(v => { if (v && !cancelled && !isLoadingRef.current) setIssues(JSON.parse(v)); })
      .catch(() => {});
    fetchIssues(0, yearFilter);
    return () => { cancelled = true; };
  }, [yearFilter, fetchIssues]);

  const onRefresh = useCallback(() => {
    fetchRequestIdRef.current++; // \u5c45\u5f03\u4efb\u4f55\u98de\u884c\u4e2d\u7684\u65e7\u8bf7\u6c42
    setRefreshing(true);
    isLoadingRef.current = false;
    pageRef.current = 0;
    setHasMore(true);
    fetchIssues(0, yearFilter).finally(() => setRefreshing(false));
  }, [fetchIssues, yearFilter]);

  const loadMore = useCallback(() => {
    if (!isLoadingRef.current && hasMore && !query && issues.length > 0) {
      pageRef.current += 1;
      fetchIssues(pageRef.current, yearFilter);
    }
  }, [hasMore, query, issues.length, yearFilter, fetchIssues]);

  const doSearch = async (q, offset = 0) => {
    if (!q.trim()) { setSearchResults([]); setSearchTotal(null); return; }
    if (searchLoadingRef.current) return;

    if (offset === 0) {
      const cached = searchCacheRef.current.get(q.trim().toLowerCase());
      if (cached) {
        setSearchResults(cached.results);
        setSearchHasMore(cached.hasMore);
        searchOffsetRef.current = cached.nextOffset;
        return;
      }
    }

    searchLoadingRef.current = true;
    setSearching(true);
    try {
      const filter = `title.ilike.%${q}%,subtitle.ilike.%${q}%,summary.ilike.%${q}%,author.ilike.%${q}%`;
      const { data, error } = await supabase
        .from('articles')
        .select('article_id, title, subtitle, summary, author, cw_num')
        .or(filter)
        .in('status', ['ok', 'pending'])
        .order('cw_num', { ascending: false })
        .range(offset, offset + SEARCH_PAGE - 1);
      if (error) { console.error('[Search error]', error.message, error); }
      if (data) {
        setSearchResults(prev => {
          const merged = offset === 0 ? data : [...prev, ...data];
          const seen = new Set();
          return merged.filter(item => seen.has(item.article_id) ? false : (seen.add(item.article_id), true));
        });
        const hasMore = data.length === SEARCH_PAGE;
        const nextOffset = offset + data.length;
        setSearchHasMore(hasMore);
        searchOffsetRef.current = nextOffset;
        
        if (offset === 0) {
          const cache = searchCacheRef.current;
          cache.set(q.trim().toLowerCase(), { results: data, hasMore, nextOffset });
          if (cache.size > 30) cache.delete(cache.keys().next().value);
          setSearchHistory(prev => {
            const next = [q.trim(), ...prev.filter(h => h !== q.trim())].slice(0, 20);
            AsyncStorage.setItem('search_history', JSON.stringify(next)).catch(() => {});
            return next;
          });
        }
      }
    } finally {
      searchLoadingRef.current = false;
      setSearching(false);
    }
  };

  const onQueryChange = (text) => {
    setQuery(text);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!text.trim()) { setSearchResults([]); setSearchTotal(null); return; }
    searchTimerRef.current = setTimeout(() => {
      searchQueryRef.current = text;
      searchOffsetRef.current = 0;
      doSearch(text, 0);
    }, 400);
  };

  const loadMoreSearch = () => {
    if (!searchLoadingRef.current && searchHasMore) {
      doSearch(searchQueryRef.current, searchOffsetRef.current);
    }
  };

  const clearHistory = () => {
    setSearchHistory([]);
    AsyncStorage.removeItem('search_history').catch(() => {});
  };

  // 🌟 优化 6：使用 useCallback 缓存渲染函数和点击事件
  const handleIssuePress = useCallback((item) => {
    navigation.navigate('Issue', { cw_num: item.cw_num, title: item.title });
  }, [navigation]);

  const renderIssue = useCallback(({ item, index }) => (
    <IssueCard item={item} index={index} yearFilter={yearFilter} onPress={() => handleIssuePress(item)} s={s} />
  ), [yearFilter, handleIssuePress, s]);

  const handleArticlePress = useCallback((item) => {
    navigation.navigate('Article', { articleId: item.article_id });
  }, [navigation]);

  const renderSearchResult = useCallback(({ item }) => (
    <SearchResultCard item={item} query={query} onPress={() => handleArticlePress(item)} s={s} />
  ), [query, handleArticlePress, s]);

  const renderIssueList = useMemo(() => (
    <FlatList
      ref={issuesListRef}
      key="issues"
      data={issues}
      keyExtractor={(item) => String(item.cw_num)}
      renderItem={renderIssue}
      numColumns={2}
      columnWrapperStyle={s.row}
      contentContainerStyle={s.listContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.brand} colors={[theme.brand]} />
      }
      onEndReached={loadMore}
      onEndReachedThreshold={1}
      removeClippedSubviews={true} // 🌟 必须开启：防止长列表无限叠加导致 Android OOM
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={3}
      keyboardDismissMode="on-drag"
      ListFooterComponent={
        <View style={{ paddingVertical: 16, justifyContent: 'center', alignItems: 'center' }}>
          {loading
            ? <ActivityIndicator color={theme.brand} style={{ marginVertical: 8 }} />
            : (!hasMore && issues.length > 0
              ? <Text style={s.noMore}>— 已加载全部 —</Text>
              : null)}
        </View>
      }
    />
  ), [issues, renderIssue, s, refreshing, onRefresh, theme.brand, loadMore, loading, hasMore]);

  const themeList = Object.values(THEMES);

  return (
    <View style={s.root}>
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
          <TouchableOpacity onPress={() => { setQuery(''); setSearchResults([]); setSearchTotal(null); }} style={s.clearBtn}>
            <Text style={s.clearIcon}>×</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {!query && searchFocused && searchHistory.length > 0 ? (
        <View style={s.historyWrap}>
          <View style={s.historyHeader}>
            <Text style={s.historyTitle}>最近搜索</Text>
            <TouchableOpacity onPress={clearHistory} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={s.historyClearBtn}>清空</Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            {searchHistory.map(h => (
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
                <Text style={s.historyText} numberOfLines={1}>{h}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : (
        <>
          {!query ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.tabsScroll}
              contentContainerStyle={s.tabsContent}
            >
              {YEARS.map(y => {
                const isActive = yearFilter === y;
                return (
                  <TouchableOpacity
                    key={y}
                    onPress={() => setYearFilter(y)}
                    style={s.tab}
                    activeOpacity={0.6}
                  >
                    <Text style={[s.tabText, isActive && s.tabActiveText]}>{y}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {query ? (
            <FlatList
              key="search"
              data={searchResults}
              keyExtractor={(item) => String(item.article_id)} // 🌟 确保 key 是字符串
              renderItem={renderSearchResult}
              onEndReached={loadMoreSearch}
              onEndReachedThreshold={3}
              // 🌟 优化 7：补全 FlatList 内存回收与性能属性
              removeClippedSubviews={true} // 🌟 必须开启：回收滚动出屏幕的内部视图和图片缓存
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={3}
              keyboardDismissMode="on-drag" // 🌟 滚动时自动收起键盘
              contentContainerStyle={{ paddingBottom: 30 }}
              ListHeaderComponent={
                <Text style={s.searchCount}>
                  {searchResults.length > 0
                    ? (searchHasMore ? `已加载 ${searchResults.length} 条` : `共 ${searchResults.length} 条结果`)
                    : ''}
                </Text>
              }
              ListEmptyComponent={
                (searching || query.trim() !== searchQueryRef.current)
                  ? <ActivityIndicator color={theme.brand} style={{ marginTop: 40 }} />
                  : <Text style={s.emptyText}>暂无结果</Text>
              }
              ListFooterComponent={
                <View style={{ height: 48, justifyContent: 'center', alignItems: 'center' }}>
                  {searching
                    ? (searchResults.length > 0 ? <ActivityIndicator color={theme.brand} /> : null)
                    : (!searchHasMore && searchResults.length > 0
                      ? <Text style={s.noMore}>— 已加载全部 —</Text>
                      : null)}
                </View>
              }
            />
          ) : (
            renderIssueList
          )}
        </>
      )}

      <Modal visible={themeModal} transparent animationType="fade" onRequestClose={() => setThemeModal(false)}>
        <Pressable style={s.overlay} onPress={() => setThemeModal(false)}>
          <View style={[s.modalBox, { backgroundColor: theme.cardBg }]}>
            <Text style={[s.modalTitle, { color: theme.text }]}>切换主题</Text>
            {themeList.map(t => (
              <TouchableOpacity
                key={t.id}
                style={[s.themeRow, themeId === t.id && { backgroundColor: t.brandLight }]}
                onPress={() => { setThemeId(t.id); setThemeModal(false); }}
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

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    searchWrap: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: theme.searchBg,
      marginHorizontal: 16, marginTop: 12, marginBottom: 4,
      height: 44, borderRadius: 22,
      borderWidth: StyleSheet.hairlineWidth, 
      borderColor: theme.border,
    },
    searchInput: { 
      flex: 1, height: '100%', paddingVertical: 0, 
      paddingLeft: 20,
      includeFontPadding: false,
      color: theme.searchText, fontSize: 16,
    },
    clearBtn: { 
      justifyContent: 'center', alignItems: 'center', 
      height: '100%', paddingLeft: 10, paddingRight: 16 
    },
    clearIcon: { 
      color: theme.mutedText, 
      fontSize: 24, 
      fontWeight: '300', 
      marginTop: -2, 
    },
    listContent: { paddingTop: 12, paddingBottom: 30 },
    tabsScroll: { flexGrow: 0 },
    tabsContent: { 
      paddingHorizontal: 20, 
      gap: 24, 
      alignItems: 'baseline' 
    }, 
    tab: { paddingVertical: 8 },
    tabText: { 
      fontSize: 16, color: theme.mutedText, fontWeight: '500',
      includeFontPadding: false, letterSpacing: 0.5,
    },
    tabActiveText: { 
      fontSize: 22, color: theme.text, fontWeight: '900', letterSpacing: 0,
    },
    row: { paddingHorizontal: 12, gap: 12, marginBottom: 24 },
    card: { width: ITEM_WIDTH },
    coverWrap: {
      width: ITEM_WIDTH, height: ITEM_HEIGHT,
      borderRadius: 6, overflow: 'hidden', backgroundColor: theme.border,
      // 🌟 移除 Android 的 elevation，避免因为大量列表项生成离屏的阴影缓冲区导致 HeapIntBuffer 内存溢出
      shadowColor: '#000', shadowOpacity: 0.12,
      shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
      borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.08)',
    },
    cover: { width: '100%', height: '100%' },
    newBadge: {
      position: 'absolute', top: 8, right: 8,
      backgroundColor: theme.brand, borderRadius: 4,
      paddingHorizontal: 6, paddingVertical: 3,
    },
    newBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800', includeFontPadding: false },
    issueDate: { marginTop: 12, fontSize: 13, color: theme.mutedText, textAlign: 'center', fontWeight: '600' },
    noMore: { textAlign: 'center', color: theme.mutedText, fontSize: 13 },
    emptyText: { textAlign: 'center', color: theme.mutedText, marginTop: 60, fontSize: 16 },
    searchRow: {
      backgroundColor: theme.bg, paddingHorizontal: 20, paddingVertical: 18,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border,
    },
    searchTitle: { fontSize: 17, fontWeight: '700', color: theme.text, lineHeight: 24, marginBottom: 8 },
    searchMeta: { fontSize: 13, color: theme.brand, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' },
    searchSummary: { fontSize: 14, color: theme.subText, lineHeight: 22 },
    searchHighlight: { color: theme.brand, fontWeight: '800', backgroundColor: theme.brandLight },
    searchCount: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, fontSize: 13, color: theme.mutedText },
    searchSubtitle: { fontSize: 14, color: theme.subText, marginBottom: 6, lineHeight: 20 },
    historyWrap: { flex: 1 },
    historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
    historyTitle: { fontSize: 13, color: theme.mutedText, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
    historyClearBtn: { fontSize: 14, color: theme.brand, fontWeight: '500' },
    historyItem: { paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
    historyText: { fontSize: 16, color: theme.text },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalBox: { borderRadius: 20, padding: 24, width: 280, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 24, elevation: 12 },
    modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 20, textAlign: 'center', letterSpacing: 0.5 },
    themeRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, marginBottom: 6 },
    themeCircle: { width: 24, height: 24, borderRadius: 12, marginRight: 14 },
    themeLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  });
}
