import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View, Text, FlatList, Image, TouchableOpacity, StyleSheet,
  ActivityIndicator, TextInput, ScrollView, Dimensions, Modal, Pressable,
} from 'react-native';
import { supabase } from '../supabase';
import { useTheme } from '../ThemeContext';

const SCREEN_WIDTH = Dimensions.get('window').width;
const ITEM_WIDTH = (SCREEN_WIDTH - 36) / 2;
const ITEM_HEIGHT = ITEM_WIDTH * 1.38;
const PAGE_SIZE = 12;
const SEARCH_PAGE = 20;
const YEARS = ['全部','2026','2025','2024','2023','2022','2021','2020','2019','2018','2017','2016','2015','2014'];

function HighlightText({ text, keyword, style, highlightStyle, numberOfLines }) {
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
}

export default function HomeScreen({ navigation }) {
  const { theme, themeId, setThemeId, THEMES } = useTheme();
  const s = makeStyles(theme);

  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(0);
  const isLoadingRef = useRef(false);

  const [yearFilter, setYearFilter] = useState('全部');

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const searchOffsetRef = useRef(0);
  const searchQueryRef = useRef('');
  const searchTimerRef = useRef(null);
  const [themeModal, setThemeModal] = useState(false);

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
    }
    isLoadingRef.current = false;
    setLoading(false);
  }, []);

  useEffect(() => {
    isLoadingRef.current = false; 
    pageRef.current = 0;
    setIssues([]);
    setHasMore(true);
    fetchIssues(0, yearFilter);
  }, [yearFilter, fetchIssues]);

  const loadMore = () => {
    if (!isLoadingRef.current && hasMore && !query && issues.length > 0) {
      pageRef.current += 1;
      fetchIssues(pageRef.current, yearFilter);
    }
  };

  const doSearch = async (q, offset = 0) => {
    if (!q.trim()) { setSearchResults([]); return; }
    setSearching(true);
    const filter = `title.ilike.%${q}%,summary.ilike.%${q}%,author.ilike.%${q}%`;
    const { data } = await supabase
      .from('articles')
      .select('article_id, title, summary, author, cw_num')
      .or(filter)
      .eq('status', 'ok')
      .order('cw_num', { ascending: false })
      .range(offset, offset + SEARCH_PAGE - 1);
    if (data) {
      setSearchResults(prev => offset === 0 ? data : [...prev, ...data]);
      setSearchHasMore(data.length === SEARCH_PAGE);
      searchOffsetRef.current = offset + data.length;
    }
    setSearching(false);
  };

  const onQueryChange = (text) => {
    setQuery(text);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!text.trim()) { setSearchResults([]); return; }
    searchTimerRef.current = setTimeout(() => {
      searchQueryRef.current = text;
      searchOffsetRef.current = 0;
      doSearch(text, 0);
    }, 400);
  };

  const loadMoreSearch = () => {
    if (!searching && searchHasMore) {
      doSearch(searchQueryRef.current, searchOffsetRef.current);
    }
  };

  const renderIssue = ({ item, index }) => (
    <TouchableOpacity
      style={s.card}
      onPress={() => navigation.navigate('Issue', { cw_num: item.cw_num, title: item.title })}
      activeOpacity={0.8}
    >
      <View style={s.coverWrap}>
        <Image source={{ uri: item.cover_image }} style={s.cover} resizeMode="cover" />
        {index === 0 && yearFilter === '全部' && (
          <View style={s.newBadge}><Text style={s.newBadgeText}>最新</Text></View>
        )}
      </View>
      <Text style={s.issueDate} numberOfLines={1}>
        {item.publish_date}  第{item.issue_num}期
      </Text>
    </TouchableOpacity>
  );

  const renderSearchResult = ({ item }) => (
    <TouchableOpacity
      style={s.searchRow}
      onPress={() => navigation.navigate('Article', { articleId: item.article_id })}
      activeOpacity={0.7}
    >
      <HighlightText text={item.title} keyword={query} style={s.searchTitle} highlightStyle={s.searchHighlight} numberOfLines={2} />
      {item.author ? <Text style={s.searchMeta}>{item.author}</Text> : null}
      {item.summary ? <HighlightText text={item.summary} keyword={query} style={s.searchSummary} highlightStyle={s.searchHighlight} numberOfLines={2} /> : null}
    </TouchableOpacity>
  );

  const themeList = Object.values(THEMES);

  return (
    <View style={s.root}>
      {/* 🌟 极简搜索栏：去掉了 Emoji 放大镜，完全靠留白 */}
      <View style={s.searchWrap}>
        <TextInput
          style={s.searchInput}
          value={query}
          onChangeText={onQueryChange}
          placeholder="请输入要搜索的信息"
          placeholderTextColor={theme.searchPlaceholder}
          returnKeyType="search"
          clearButtonMode="never" // 关闭系统默认清除按钮，使用我们自定义的精致乘号
          underlineColorAndroid="transparent"
        />
        {query ? (
          <TouchableOpacity onPress={() => { setQuery(''); setSearchResults([]); }} style={s.clearBtn}>
            <Text style={s.clearIcon}>×</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* 年份筛选：固定在顶部，纯排版无多余装饰 */}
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

      {/* 内容区 */}
      {query ? (
        <FlatList
          key="search"
          data={searchResults}
          keyExtractor={(item) => item.article_id}
          renderItem={renderSearchResult}
          onEndReached={loadMoreSearch}
          onEndReachedThreshold={0.4}
          contentContainerStyle={{ paddingBottom: 30 }}
          ListEmptyComponent={
            (searching || query.trim() !== searchQueryRef.current)
              ? <ActivityIndicator color={theme.brand} style={{ marginTop: 40 }} />
              : <Text style={s.emptyText}>暂无结果</Text>
          }
          ListFooterComponent={
            searching && searchResults.length > 0
              ? <ActivityIndicator color={theme.brand} style={{ margin: 16 }} />
              : null
          }
        />
      ) : (
        <FlatList
          key="issues"
          data={issues}
          keyExtractor={(item) => item.cw_num}
          renderItem={renderIssue}
          numColumns={2}
          columnWrapperStyle={s.row}
          contentContainerStyle={s.listContent}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loading
              ? <ActivityIndicator color={theme.brand} style={{ marginVertical: 20 }} />
              : (!hasMore && issues.length > 0
                ? <Text style={s.noMore}>— 已加载全部 —</Text>
                : null)
          }
        />
      )}

      {/* 主题选择弹窗 */}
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
    
    // --- 极简搜索栏样式 ---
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
      paddingLeft: 20, // 🌟 因为去掉了图标，增加左侧留白让文字呼吸
      includeFontPadding: false,
      color: theme.searchText, fontSize: 16,
    },
    clearBtn: { 
      justifyContent: 'center', alignItems: 'center', 
      height: '100%', paddingLeft: 10, paddingRight: 16 // 右侧对称留白
    },
    clearIcon: { 
      color: theme.mutedText, 
      fontSize: 24, // 🌟 放大乘号
      fontWeight: '300', // 🌟 用细体字重，让它看起来像一个精致的矢量图标
      marginTop: -2, // 视觉居中微调
    },

    // --- 纯排版年份列表 ---
    listContent: { paddingTop: 12, paddingBottom: 30 },
    tabsScroll: { flexGrow: 0 },
    tabsContent: { 
      paddingHorizontal: 20, 
      gap: 24, 
      alignItems: 'baseline' 
    }, 
    tab: {
      paddingVertical: 8,
    },
    tabText: { 
      fontSize: 16, 
      color: theme.mutedText, 
      fontWeight: '500',
      includeFontPadding: false,
      letterSpacing: 0.5,
    },
    tabActiveText: { 
      fontSize: 22, 
      color: theme.text, 
      fontWeight: '900', 
      letterSpacing: 0,
    },

    // --- 瀑布流卡片 ---
    row: { paddingHorizontal: 12, gap: 12, marginBottom: 24 },
    card: { width: ITEM_WIDTH },
    coverWrap: {
      width: ITEM_WIDTH, height: ITEM_HEIGHT,
      borderRadius: 6, 
      overflow: 'hidden',
      backgroundColor: theme.border,
      elevation: 4, shadowColor: '#000', shadowOpacity: 0.12,
      shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
    },
    cover: { width: '100%', height: '100%' },
    newBadge: {
      position: 'absolute', top: 8, right: 8,
      backgroundColor: theme.brand, borderRadius: 4,
      paddingHorizontal: 6, paddingVertical: 3,
    },
    newBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800', includeFontPadding: false },
    issueDate: { marginTop: 12, fontSize: 13, color: theme.mutedText, textAlign: 'center', fontWeight: '600' },
    
    // --- 搜索结果与其他 ---
    noMore: { textAlign: 'center', color: theme.mutedText, fontSize: 13, marginVertical: 24 },
    emptyText: { textAlign: 'center', color: theme.mutedText, marginTop: 60, fontSize: 16 },
    searchRow: {
      backgroundColor: theme.bg, paddingHorizontal: 20, paddingVertical: 18,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border,
    },
    searchTitle: { fontSize: 17, fontWeight: '700', color: theme.text, lineHeight: 24, marginBottom: 8 },
    searchMeta: { fontSize: 13, color: theme.brand, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' },
    searchSummary: { fontSize: 14, color: theme.subText, lineHeight: 22 },
    searchHighlight: { color: theme.brand, fontWeight: '800', backgroundColor: theme.brandLight },
    
    // --- 弹窗 ---
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalBox: { borderRadius: 20, padding: 24, width: 280, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 24, elevation: 12 },
    modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 20, textAlign: 'center', letterSpacing: 0.5 },
    themeRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, marginBottom: 6 },
    themeCircle: { width: 24, height: 24, borderRadius: 12, marginRight: 14 },
    themeLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  });
}
