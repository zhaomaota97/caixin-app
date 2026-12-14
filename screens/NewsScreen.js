import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { listNews } from '../api';
import { useTheme } from '../ThemeContext';
import { useResponsive, centeredContent } from '../responsive';

const PAGE_SIZE = 20;

const NewsCard = React.memo(({ item, onPress, s }) => (
  <TouchableOpacity style={s.card} onPress={onPress} activeOpacity={0.7}>
    <Text style={s.title} numberOfLines={2}>
      {item.title}
    </Text>
    {item.summary ? (
      <Text style={s.summary} numberOfLines={2}>
        {item.summary}
      </Text>
    ) : null}
    <View style={s.metaRow}>
      {item.source ? <Text style={s.source}>{item.source}</Text> : null}
      {item.publish_date ? <Text style={s.date}>{item.publish_date}</Text> : null}
    </View>
  </TouchableOpacity>
));

export default function NewsScreen({ navigation }) {
  const { theme } = useTheme();
  const layout = useResponsive();
  const s = useMemo(() => makeStyles(theme, layout), [theme, layout]);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const pageRef = useRef(0);
  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);

  const load = useCallback(async ({ reset = false } = {}) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    const requestId = ++requestIdRef.current;
    if (reset) {
      pageRef.current = 0;
      setHasMore(true);
    }
    setLoading(true);
    try {
      const data = await listNews({ page: pageRef.current, pageSize: PAGE_SIZE });
      if (requestId !== requestIdRef.current) return;
      const list = data.items || [];
      setItems((prev) => (reset || pageRef.current === 0 ? list : [...prev, ...list]));
      pageRef.current += 1;
      setHasMore(list.length === PAGE_SIZE);
    } catch (e) {
      // 401 由全局 onUnauthorized 处理；其它错误保持列表不变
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
    load({ reset: true });
  }, [load]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load({ reset: true });
  }, [load]);

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>还没有新闻数据</Text>
        <Text style={s.emptyHint}>
          财新新闻源正在接入，接入后这里的每日要闻会自动出现。
        </Text>
      </View>
    );
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={centeredContent(layout, s.listContent)}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      ListEmptyComponent={renderEmpty}
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (hasMore && !loading) load();
      }}
      ListFooterComponent={
        loading && items.length > 0 ? (
          <ActivityIndicator style={{ marginVertical: 20 }} color={theme.brand} />
        ) : null
      }
      renderItem={({ item }) => (
        <NewsCard
          item={item}
          s={s}
          onPress={() => navigation.navigate('Article', { newsId: item.id })}
        />
      )}
    />
  );
}

function makeStyles(theme, layout) {
  return StyleSheet.create({
    listContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
    card: {
      paddingVertical: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    title: { fontSize: 16.5, fontWeight: '700', color: theme.text, lineHeight: 23 },
    summary: { marginTop: 6, fontSize: 13.5, color: theme.subText, lineHeight: 20 },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    source: { fontSize: 11.5, color: theme.brand, fontWeight: '700', marginRight: 10 },
    date: { fontSize: 11.5, color: theme.mutedText },
    empty: { alignItems: 'center', paddingTop: 90, paddingHorizontal: 24 },
    emptyTitle: { fontSize: 15.5, fontWeight: '700', color: theme.text },
    emptyHint: { marginTop: 8, fontSize: 13, color: theme.subText, textAlign: 'center', lineHeight: 20 },
  });
}
