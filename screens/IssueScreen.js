import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { View, Text, SectionList, TouchableOpacity, StyleSheet, ActivityIndicator, Dimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getIssue, getIssueArticles } from '../api';
import { useTheme } from '../ThemeContext';
import { useResponsive, centeredContent } from '../responsive';


// 🌟 优化 1：抽离并缓存列表子项
const ArticleRow = React.memo(({ item, onPress, s }) => (
  <TouchableOpacity
    style={s.articleRow}
    onPress={() => onPress(item.article_id)}
    activeOpacity={0.6}
  >
    <View style={s.rowInner}>
      <Text style={s.articleTitle}>{item.title}</Text>
      {item.summary ? <Text style={s.summary} numberOfLines={2}>{item.summary}</Text> : null}
    </View>
  </TouchableOpacity>
));

export default function IssueScreen({ route, navigation }) {
  const { cw_num, title } = route.params;
  const { theme } = useTheme();
  
  // 🌟 优化 2：缓存样式对象，仅在主题切换时重新生成
    const layout = useResponsive();
  // 手机：屏宽 55%（保持原有视觉）；平板：按内容区 ~34% 且不超过 340，避免封面过大
  const coverWidth = layout.isTablet
    ? Math.min(340, Math.round(layout.contentWidth * 0.34))
    : Math.round(layout.width * 0.55);
  const s = useMemo(() => makeStyles(theme, { ...layout, coverWidth }), [theme, layout, coverWidth]);
  
  const [sections, setSections] = useState([]);
  const [issueMeta, setIssueMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    navigation.setOptions({
      title: title || '目录', // 如果上个页面传了标题就用，否则默认显示“目录”
      headerStyle: { backgroundColor: theme.headerBg },
      headerTintColor: theme.headerText,
    });
  }, [navigation, theme, title]);

  useEffect(() => {
    async function fetchData() {
      // 🌟 先尝试从本地 AsyncStorage 读取缓存并立即渲染（实现秒开）
      const cacheKey = `issue_data_${cw_num}`;
      try {
        const cachedStr = await AsyncStorage.getItem(cacheKey);
        if (cachedStr) {
          const { cachedIssue, cachedSections } = JSON.parse(cachedStr);
          setIssueMeta(cachedIssue);
          setSections(cachedSections);
          setLoading(false);
        }
      } catch (e) {}

      // 并发请求：同时获取本期封面信息和文章列表（走接口获取最新）
      const [issueData, articleList] = await Promise.all([
        getIssue(cw_num).catch((e) => {
          console.warn('[issue]', e.message);
          return null;
        }),
        getIssueArticles(cw_num).catch((e) => {
          console.warn('[issue articles]', e.message);
          return [];
        }),
      ]);

      let newSections = sections;
      let newIssueMeta = issueMeta;

      if (issueData) {
        newIssueMeta = issueData;
        setIssueMeta(newIssueMeta);
      }

      if (articleList && articleList.length) {
        const grouped = articleList.reduce((acc, curr) => {
          const section = curr.section_name || '其他';
          if (!acc[section]) acc[section] = [];
          acc[section].push(curr);
          return acc;
        }, {});
        newSections = Object.keys(grouped).map(key => ({ title: key, data: grouped[key] }));
        setSections(newSections);
      }
      
      // 🌟 数据全部解析完后，存入缓存供下次秒开
      if (newSections.length > 0) {
        try {
          await AsyncStorage.setItem(cacheKey, JSON.stringify({
            cachedIssue: newIssueMeta, 
            cachedSections: newSections 
          }));
        } catch (e) {}
      }

      setLoading(false);
    }
    fetchData();
  }, [cw_num]);

  const handleArticlePress = useCallback((articleId) => {
    navigation.navigate('Article', { articleId });
  }, [navigation]);

  // 🌟 优化 3：使用 useCallback 缓存渲染函数
  const renderHeader = useCallback(() => {
    if (!issueMeta?.cover_image) return null;
    return (
      <View style={s.headerContainer}>
        <View style={s.coverWrap}>
          <ExpoImage 
            source={{ uri: issueMeta.cover_image }} 
            style={s.coverImage} 
            contentFit="cover"
            cachePolicy="disk"
            transition={500} // 🔥 关键！添加 0.5s 原生级淡入淡出过渡动画
          />
        </View>
        <Text style={s.metaTitle}>第 {issueMeta.issue_num} 期</Text>
        <Text style={s.metaDate}>{issueMeta.publish_date}</Text>
      </View>
    );
  }, [issueMeta, s]);

  const renderItem = useCallback(({ item }) => (
    <ArticleRow item={item} onPress={handleArticlePress} s={s} />
  ), [handleArticlePress, s]);

  const renderSectionHeader = useCallback(({ section: { title, data } }) => (
    <View style={s.sectionHeader}>
      <Text style={s.sectionTitle}>{title}</Text>
      <Text style={s.sectionCount}>{data.length} 篇</Text>
    </View>
  ), [s]);

  if (loading) return <ActivityIndicator color={theme.brand} style={{ flex: 1, backgroundColor: theme.bg }} />;

  return (
    <SectionList
      ListHeaderComponent={renderHeader} // 🌟 将封面作为列表的头部注入
      sections={sections}
      keyExtractor={(item) => String(item.article_id)}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={centeredContent(layout, s.container)}
      showsVerticalScrollIndicator={false}
      // 🌟 优化 4：补全 SectionList 内存回收与性能属性
      removeClippedSubviews={true} // 🌟 必须开启：防止不可见元素占用内存
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={5}
    />
  );
}

function makeStyles(theme, layout) {
  return StyleSheet.create({
    container: { backgroundColor: theme.bg, paddingBottom: 50 },
    
    // --- 封面展示区样式 ---
    headerContainer: {
      alignItems: 'center',
      paddingTop: 32,
      paddingBottom: 24,
      backgroundColor: theme.bg,
    },
    coverWrap: {
      width: layout.coverWidth,
      height: Math.round(layout.coverWidth * 1.38),
      borderRadius: 6,
      backgroundColor: theme.border,
      marginBottom: 24,
      // 高级阴影，营造实体书的悬浮感
      elevation: 12, 
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
    },
    coverImage: { 
      width: '100%', 
      height: '100%', 
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(0,0,0,0.05)', // 给图片加一个极细的边框，防止纯白封面融入背景
    },
    metaTitle: { 
      fontSize: 20, 
      fontWeight: '900', 
      color: theme.text, 
      letterSpacing: 1, 
      marginBottom: 6 
    },
    metaDate: { 
      fontSize: 14, 
      color: theme.mutedText, 
      fontWeight: '600', 
      letterSpacing: 0.5 
    },

    // --- 列表区样式 ---
    sectionHeader: {
      flexDirection: 'row', alignItems: 'flex-end',
      paddingHorizontal: 20, paddingTop: 36, paddingBottom: 12,
      backgroundColor: theme.bg,
      borderBottomWidth: 2, borderBottomColor: theme.brand,
      marginHorizontal: 20, marginBottom: 8,
    },
    sectionTitle: { fontSize: 20, fontWeight: '800', color: theme.text, letterSpacing: 0.5 },
    sectionCount: { fontSize: 13, color: theme.brand, marginLeft: 12, fontWeight: '700', marginBottom: 3 },
    articleRow: {
      backgroundColor: theme.bg,
      paddingHorizontal: 20, paddingVertical: 18,
      borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border,
    },
    rowInner: { flex: 1 },
    articleTitle: { fontSize: 18, fontWeight: '700', color: theme.text, lineHeight: 26, marginBottom: 8, letterSpacing: 0.2 },
    summary: { fontSize: 15, color: theme.subText, lineHeight: 24 },
  });
}
