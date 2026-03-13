import React, { useEffect, useState, useMemo, useRef } from 'react';
import { View, ActivityIndicator, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { supabase } from '../supabase';
import { useTheme } from '../ThemeContext';

export default function ArticleScreen({ route, navigation }) {
  const { articleId } = route.params;
  const { theme } = useTheme();
  const s = makeStyles(theme);
  
  const [articleData, setArticleData] = useState(null);
  const webViewRef = useRef(null);

  // --- 页内搜索状态 ---
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatch, setCurrentMatch] = useState(0);

  // 配置导航栏：增加搜索按钮
  useEffect(() => {
    navigation.setOptions({
      headerStyle: { backgroundColor: theme.headerBg },
      headerTintColor: theme.headerText,
      headerRight: () => (
        <TouchableOpacity 
          onPress={() => setIsSearching(prev => !prev)} 
          style={{ padding: 8, marginRight: 4 }}
        >
          {/* 使用极简的文本图标，或者替换为你项目中的 Vector Icon */}
          <Text style={{ fontSize: 18, color: theme.headerText, fontWeight: '300' }}>
            {isSearching ? '取消' : '搜索'}
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, theme, isSearching]);

  // 获取文章内容
  useEffect(() => {
    async function fetchContent() {
      const { data } = await supabase
        .from('articles')
        .select('title, author, content_html')
        .eq('article_id', articleId)
        .single();
      if (data) setArticleData(data);
    }
    fetchContent();
  }, [articleId]);

  // 接收来自 WebView 的搜索结果统计
  const handleMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'search_result') {
        setMatchCount(data.count);
        setCurrentMatch(data.current);
      }
    } catch (e) {
      // 解析失败忽略
    }
  };

  // 触发搜索
  const handleSearchChange = (text) => {
    setSearchQuery(text);
    // 注入 JS 执行搜索函数
    const safeText = text.replace(/'/g, "\\'").replace(/\n/g, "");
    webViewRef.current?.injectJavaScript(`highlightText('${safeText}'); true;`);
  };

  // 上一个/下一个
  const handleNext = () => webViewRef.current?.injectJavaScript(`nextMatch(); true;`);
  const handlePrev = () => webViewRef.current?.injectJavaScript(`prevMatch(); true;`);

  // 关闭搜索并清理高亮
  const closeSearch = () => {
    setIsSearching(false);
    setSearchQuery('');
    setMatchCount(0);
    setCurrentMatch(0);
    webViewRef.current?.injectJavaScript(`clearHighlights(); true;`);
  };

  const html = useMemo(() => {
    if (!articleData) return '';
    const { title, author, content_html } = articleData;
    const bg       = theme.id === 'light' ? '#ffffff'  : theme.bg;
    const cardBg   = theme.id === 'light' ? '#f8f9fa'  : theme.cardBg;
    const txtColor = theme.id === 'light' ? '#111827'  : theme.text;
    const subColor = theme.id === 'light' ? '#4b5563'  : theme.subText;
    const brand    = theme.brand;
    const borderC  = theme.border;

    // 🌟 核心注入：页内搜索与高亮控制脚本
    const searchScript = `
      var currentMatchIndex = -1;
      var totalMatches = 0;
      var originalHTML = '';

      function initSearch() {
        if (!originalHTML) {
          // 缓存初始干净的 DOM，方便一键还原，避免多次搜索导致 DOM 碎片化
          originalHTML = document.getElementById('article-content').innerHTML;
        }
      }

      function clearHighlights() {
        if (originalHTML) {
          document.getElementById('article-content').innerHTML = originalHTML;
        }
        totalMatches = 0;
        currentMatchIndex = -1;
      }

      function highlightText(keyword) {
        initSearch();
        clearHighlights();
        
        if (!keyword.trim()) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'search_result', count: 0, current: 0 }));
          return;
        }

        var contentDiv = document.getElementById('article-content');
        var walker = document.createTreeWalker(contentDiv, NodeFilter.SHOW_TEXT, null, false);
        var nodes = [];
        while (walker.nextNode()) { nodes.push(walker.currentNode); }

        // 对正则特殊字符进行转义
        var regex = new RegExp('(' + keyword.replace(/[.*+?^$\\{\\}()|[\\]\\\\]/g, '\\\\$&') + ')', 'gi');

        // 倒序遍历替换，防止索引错乱
        for (var i = nodes.length - 1; i >= 0; i--) {
          var node = nodes[i];
          if (node.parentNode.nodeName === 'SCRIPT' || node.parentNode.nodeName === 'STYLE') continue;

          var text = node.nodeValue;
          if (regex.test(text)) {
            var span = document.createElement('span');
            // 匹配项包裹 mark 标签
            span.innerHTML = text.replace(regex, '<mark class="search-hl" style="background: ${brand}40; color: ${txtColor}; border-radius: 2px; padding: 0 2px;">$1</mark>');
            node.parentNode.replaceChild(span, node);
          }
        }

        var marks = document.querySelectorAll('mark.search-hl');
        totalMatches = marks.length;

        if (totalMatches > 0) {
          currentMatchIndex = 0;
          scrollToMatch();
        } else {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'search_result', count: 0, current: 0 }));
        }
      }

      function scrollToMatch() {
        var marks = document.querySelectorAll('mark.search-hl');
        if (marks.length === 0) return;

        // 重置所有高亮样式为普通状态
        marks.forEach(function(m) {
          m.style.background = '${brand}40';
          m.style.color = '${txtColor}';
        });

        // 激活当前选中的高亮样式（强对比）
        var activeMark = marks[currentMatchIndex];
        activeMark.style.background = '${brand}';
        activeMark.style.color = '#ffffff';

        // 平滑滚动到屏幕中央
        activeMark.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // 将状态回传给 React Native
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'search_result',
          count: totalMatches,
          current: currentMatchIndex + 1
        }));
      }

      function nextMatch() {
        if (totalMatches === 0) return;
        currentMatchIndex = (currentMatchIndex + 1) % totalMatches;
        scrollToMatch();
      }

      function prevMatch() {
        if (totalMatches === 0) return;
        currentMatchIndex = (currentMatchIndex - 1 + totalMatches) % totalMatches;
        scrollToMatch();
      }
    `;

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=2.0">
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html { background: ${bg}; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      margin: 0; padding: 28px 20px 100px;
      color: ${txtColor}; background: ${bg};
      font-size: 18px; line-height: 1.8;
      -webkit-text-size-adjust: 100%;
    }
    h1 {
      font-size: 28px; font-weight: 900;
      line-height: 1.35; margin: 0 0 20px;
      color: ${txtColor}; letter-spacing: 0.5px;
    }
    .meta {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding-bottom: 24px; margin-bottom: 32px;
      border-bottom: 1px solid ${borderC};
    }
    .author-tag {
      color: ${brand};
      font-size: 14px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 1px;
    }
    p {
      margin: 0 0 1.6em;
      text-align: justify;
      text-indent: 0; 
      color: ${txtColor};
      word-break: break-word;
    }
    h2, h3 {
      font-size: 20px; font-weight: 800;
      margin: 2.5em 0 1em;
      color: ${txtColor}; text-indent: 0;
    }
    blockquote {
      margin: 2em 0; padding: 18px 20px;
      background: ${cardBg}; border-left: 4px solid ${brand};
      border-radius: 6px; font-style: italic;
    }
    blockquote p { text-indent: 0; margin: 0; color: ${subColor}; font-size: 17px; }
    img {
      max-width: 100%; height: auto;
      display: block; margin: 32px auto;
      border-radius: 8px;
    }
    .image-caption, .img-caption {
      text-align: center; font-size: 13px;
      color: ${subColor}; margin-top: -20px; margin-bottom: 32px;
    }
    a { color: ${brand}; text-decoration: none; border-bottom: 1px solid ${brand}55; }
    a.end_ico img { width: 14px; height: 14px; display: inline; vertical-align: middle; margin: 0; }
    .aitt, .app-download, .paywall, .subscribe-tip { display: none !important; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  ${author ? `<div class="meta"><span class="author-tag">${author}</span></div>` : ''}
  <!-- 将正文包裹在特定 div 中，限制搜索范围，保护标题区 -->
  <div id="article-content" class="content">${content_html}</div>
  
  <script>${searchScript}</script>
</body>
</html>`;
  }, [articleData, theme]);

  if (!html) return <ActivityIndicator size="large" color={theme.brand} style={{ flex: 1, backgroundColor: theme.bg }} />;

  return (
    <View style={s.root}>
      {/* 🌟 顶部悬浮搜索条 */}
      {isSearching && (
        <View style={s.searchBarContainer}>
          <TextInput
            style={s.searchInput}
            value={searchQuery}
            onChangeText={handleSearchChange}
            placeholder="在文章内查找..."
            placeholderTextColor={theme.searchPlaceholder}
            autoFocus
            autoCorrect={false}
            clearButtonMode="never"
          />
          
          {searchQuery.length > 0 && (
            <Text style={s.matchCountText}>
              {matchCount > 0 ? `${currentMatch} / ${matchCount}` : '0 / 0'}
            </Text>
          )}

          <View style={s.navButtons}>
            <TouchableOpacity onPress={handlePrev} style={s.iconBtn} disabled={matchCount === 0}>
              <Text style={[s.iconText, matchCount === 0 && s.iconDisabled]}>↑</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleNext} style={s.iconBtn} disabled={matchCount === 0}>
              <Text style={[s.iconText, matchCount === 0 && s.iconDisabled]}>↓</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={closeSearch} style={s.closeBtn}>
              <Text style={s.closeIcon}>×</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html }}
        style={{ flex: 1, backgroundColor: theme.id === 'light' ? '#ffffff' : theme.bg }}
        showsVerticalScrollIndicator={false}
        onMessage={handleMessage} // 🌟 监听 JS 传回的数据
      />
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    
    // --- 页内搜索条样式 ---
    searchBarContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.cardBg,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
    },
    searchInput: {
      flex: 1,
      fontSize: 16,
      color: theme.text,
      paddingVertical: 6,
      paddingHorizontal: 12,
      backgroundColor: theme.bg,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
    },
    matchCountText: {
      fontSize: 13,
      color: theme.mutedText,
      marginHorizontal: 12,
      fontVariant: ['tabular-nums'], // 让数字等宽，切换时不会抖动
    },
    navButtons: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    iconBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    iconText: {
      fontSize: 18,
      color: theme.brand,
      fontWeight: '600',
    },
    iconDisabled: {
      color: theme.mutedText,
      opacity: 0.3,
    },
    closeBtn: {
      paddingLeft: 12,
      paddingRight: 4,
    },
    closeIcon: {
      fontSize: 26,
      color: theme.mutedText,
      fontWeight: '300',
      marginTop: -2,
    }
  });
}
