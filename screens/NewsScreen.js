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
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { listNews, listNewsChannels } from '../api';
import { useTheme } from '../ThemeContext';
import { useResponsive, centeredContent } from '../responsive';

const PAGE_SIZE = 20;

// 频道顺序（与 crawler 的抓取顺序一致，避免接口按条数排出来忽上忽下）
const PREFERRED_ORDER = [
  '金融', '政经', '经济', '公司', '世界', '观点', '宏观',
  '科技', '地产', '汽车', '消费', '能源', '健康', '环科', '民生', '数字说',
];

// 接口暂时没返回频道时的兜底（与 crawler 的频道名保持一致）
const FALLBACK_CHANNELS = [
  '金融', '政经', '经济', '公司', '世界',
  '观点', '宏观', '科技', '地产', '汽车',
  '消费', '能源', '健康', '环科', '民生', '数字说',
];

const ALL = '全部';

function todayKey(d) {
  const t = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const key = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  const today = key(t);
  const y = new Date(t);
  y.setDate(y.getDate() - 1);
  return { today, yesterday: key(y) };
}

/** 把 publish_date 转成「今天 / 昨天 / 12月14日」 */
function groupLabel(publishDate) {
  if (!publishDate) return '更早';
  const { today, yesterday } = todayKey();
  if (publishDate === today) return '今天';
  if (publishDate === yesterday) return '昨天';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(publishDate);
  if (!m) return publishDate;
  const now = new Date();
  const sameYear = Number(m[1]) === now.getFullYear();
  return sameYear ? `${Number(m[2])}月${Number(m[3])}日` : `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}

/** 把扁平列表转成 [{type:'header', label}, {type:'item', item}] */
function withHeaders(items) {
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

const NewsRow = React.memo(({ item, onPress, s, theme, layout }) => {
  const showThumb = !!item.cover_image && layout.isTablet ? true : !!item.cover_image;
  return (
    <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={0.75}>
      <View style={s.rowMain}>
        <Text style={s.title} numberOfLines={2}>
          {item.title}
        </Text>
        {item.summary ? (
          <Text style={s.summary} numberOfLines={2}>
            {item.summary}
          </Text>
        ) : null}
        <View style={s.metaRow}>
          {item.source ? (
            <View style={[s.chip, { backgroundColor: theme.brandLight }]}>
              <Text style={[s.chipText, { color: theme.brand === theme.bg ? theme.headerText : theme.brand }]}>
                {item.source}
              </Text>
            </View>
          ) : null}
          {item.author ? (
            <Text style={s.author} numberOfLines={1}>
              {item.author}
            </Text>
          ) : null}
        </View>
      </View>
      {showThumb ? (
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
  );
});

export default function NewsScreen({ navigation }) {
  const { theme } = useTheme();
  const layout = useResponsive();
  const s = useMemo(() => makeStyles(theme, layout), [theme, layout]);

  const [channels, setChannels] = useState([ALL]);
  const [channel, setChannel] = useState(ALL);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState('');

  const pageRef = useRef(0);
  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);
  const channelRef = useRef(ALL);
  const tabBarRef = useRef(null);

  // 频道 tab：优先用接口返回（带条数排序），失败则用兜底色表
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
        else if (!cancelled) setChannels([ALL, ...FALLBACK_CHANNELS]);
      } catch {
        if (!cancelled) setChannels([ALL, ...FALLBACK_CHANNELS]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const load = useCallback(async ({ reset = false, chan = null } = {}) => {
    const ch = chan || channelRef.current;
    if (loadingRef.current) return;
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
      // 401 由全局 onUnauthorized 处理；其它错误保留已有列表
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
  }, [load, channel]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load({ reset: true });
  }, [load]);

  const onSelectChannel = useCallback(
    (name) => {
      if (name === channelRef.current) return;
      channelRef.current = name;
      setChannel(name);
    },
    [],
  );

  const rows = useMemo(() => withHeaders(items), [items]);

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>{error ? '加载失败' : '还没有新闻数据'}</Text>
        <Text style={s.emptyHint}>
          {error
            ? error
            : '新闻源正在接入：接好后这里会按时间流展示每日要闻，可按频道筛选。'}
        </Text>
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      {/* 频道 tab 条 */}
      <View style={[s.tabBar, { borderBottomColor: theme.border }]}>
        <ScrollView
          ref={tabBarRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.tabContent}
        >
          {channels.map((name) => {
            const active = name === channel;
            return (
              <TouchableOpacity
                key={name}
                onPress={() => onSelectChannel(name)}
                style={[s.tab, active && { backgroundColor: theme.brand }]}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    s.tabText,
                    active
                      ? { color: theme.headerText, fontWeight: '700' }
                      : { color: theme.subText },
                  ]}
                >
                  {name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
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
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (hasMore && !loading) load();
        }}
        ListFooterComponent={
          loading && items.length > 0 ? (
            <ActivityIndicator style={{ marginVertical: 20 }} color={theme.brand} />
          ) : hasMore || items.length === 0 ? null : (
            <Text style={s.footerEnd}>没有更多了</Text>
          )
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
              layout={layout}
              onPress={() => navigation.navigate('Article', { newsId: row.item.id })}
            />
          );
        }}
      />
    </View>
  );
}

function makeStyles(theme, layout) {
  const fs = layout.fontScale || 1;
  return StyleSheet.create({
    tabBar: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      backgroundColor: theme.cardBg,
    },
    tabContent: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      alignItems: 'center',
    },
    tab: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 16,
      marginRight: 8,
    },
    tabText: { fontSize: 13.5 * fs, letterSpacing: 0.2 },
    listContent: { paddingHorizontal: 20, paddingBottom: 40 },
    headerWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingTop: 18,
      paddingBottom: 6,
    },
    headerText: { fontSize: 13 * fs, fontWeight: '700', marginRight: 10 },
    headerLine: { flex: 1, height: StyleSheet.hairlineWidth },
    row: {
      flexDirection: 'row',
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    rowMain: { flex: 1, paddingRight: 12 },
    title: {
      fontSize: 16.5 * fs,
      fontWeight: '700',
      color: theme.text,
      lineHeight: 23 * fs,
    },
    summary: {
      marginTop: 6,
      fontSize: 13.5 * fs,
      color: theme.subText,
      lineHeight: 20 * fs,
    },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    chip: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 4,
      marginRight: 8,
    },
    chipText: { fontSize: 11 * fs, fontWeight: '700' },
    author: { flex: 1, fontSize: 11.5 * fs, color: theme.mutedText },
    thumb: {
      width: 96,
      height: 72,
      borderRadius: 6,
      backgroundColor: theme.sectionBg,
    },
    empty: { alignItems: 'center', paddingTop: 90, paddingHorizontal: 24 },
    emptyTitle: { fontSize: 15.5 * fs, fontWeight: '700', color: theme.text },
    emptyHint: {
      marginTop: 8,
      fontSize: 13 * fs,
      color: theme.subText,
      textAlign: 'center',
      lineHeight: 20 * fs,
    },
    footerEnd: {
      textAlign: 'center',
      color: theme.mutedText,
      fontSize: 12 * fs,
      paddingVertical: 18,
    },
  });
}
