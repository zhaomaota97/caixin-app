import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { View, ActivityIndicator, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getArticle, getNews } from '../api';
import { useTheme } from '../ThemeContext';

export default function ArticleScreen({ route, navigation }) {
  const { articleId, newsId } = route.params;
  const isNews = !!newsId;
  const { theme } = useTheme();
  
  // 🌟 优化 1：缓存样式对象，仅在主题切换时重新生成
  const s = useMemo(() => makeStyles(theme), [theme]);
  
  const [articleData, setArticleData] = useState(null);
  const [loadState, setLoadState] = useState('loading'); // loading | ok | error
  const webViewRef = useRef(null);

  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatch, setCurrentMatch] = useState(0);

  useEffect(() => {
    navigation.setOptions({
      headerStyle: { backgroundColor: theme.headerBg },
      headerTintColor: theme.headerText,
      headerRight: () => (
        <TouchableOpacity 
          onPress={() => setIsSearching(prev => !prev)} 
          style={{ padding: 8, marginRight: 4 }}
        >
          <Text style={{ fontSize: 17, color: theme.headerText, fontWeight: '500' }}>
            {isSearching ? '取消' : '搜索'}
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, theme, isSearching]);

  useEffect(() => {
    let cancelled = false;
    async function fetchContent() {
      setLoadState('loading');
      // 🌟 1. 先尝试从缓存读取并渲染
      const cacheKey = `article_data_${isNews ? `news_${newsId}` : articleId}`;
      let hasRenderedCache = false;
      try {
        const cachedStr = await AsyncStorage.getItem(cacheKey);
        if (cachedStr) {
          setArticleData(JSON.parse(cachedStr));
          hasRenderedCache = true;
          if (!cancelled) setLoadState('ok');
        }
      } catch (e) {}

      // 🌟 2. 只有在无缓存或其他必要情况下，才尝试发起网络请求
      let data = null;
      try {
        data = isNews ? await getNews(newsId) : await getArticle(articleId);
      } catch (e) {
        console.warn('[article]', e.message);
      }
      if (cancelled) return;

      if (data) {
        setArticleData(data);
        setLoadState('ok');
        // 🌟 3. 请求回来的完整数据异步写入缓存
        try {
          await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
        } catch (e) {}
      } else if (!hasRenderedCache) {
        console.warn('Fetch article failed and no cache');
        setLoadState('error');
      }
    }
    fetchContent();
    return () => { cancelled = true; };
  }, [articleId, newsId]);

  // 🌟 优化 2：使用 useCallback 防止重复创建函数
  const handleMessage = useCallback((event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'search_result') {
        setMatchCount(data.count);
        setCurrentMatch(data.current);
      }
    } catch (e) {}
  }, []);

  const handleSearchChange = useCallback((text) => {
    setSearchQuery(text);
    const safeText = text.replace(/'/g, "\\'").replace(/\n/g, "");
    webViewRef.current?.injectJavaScript(`highlightText('${safeText}'); true;`);
  }, []);

  const handleNext = useCallback(() => {
    webViewRef.current?.injectJavaScript(`nextMatch(); true;`);
  }, []);

  const handlePrev = useCallback(() => {
    webViewRef.current?.injectJavaScript(`prevMatch(); true;`);
  }, []);

  const closeSearch = useCallback(() => {
    setIsSearching(false);
    setSearchQuery('');
    setMatchCount(0);
    setCurrentMatch(0);
    webViewRef.current?.injectJavaScript(`clearHighlights(); true;`);
  }, []);

  const html = useMemo(() => {
    if (!articleData) return '';
    const { title, author, summary, lead_image_html, content_html } = articleData;
    const bg       = theme.id === 'light' ? '#ffffff'  : theme.bg;
    const cardBg   = theme.id === 'light' ? '#f8f9fa'  : theme.cardBg;
    const txtColor = theme.id === 'light' ? '#1f2937'  : theme.text; 
    const subColor = theme.id === 'light' ? '#6b7280'  : theme.subText;
    const brand    = theme.brand;
    const borderC  = theme.border;
    
    // 骨架屏颜色适配
    const skeletonBg = theme.id === 'light' ? '#f3f4f6' : '#374151';
    const skeletonHl = theme.id === 'light' ? '#e5e7eb' : '#4b5563';

    const searchScript = `
      var currentMatchIndex = -1;
      var totalMatches = 0;
      var originalHTML = '';

      function initSearch() {
        if (!originalHTML) {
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
        var regex = new RegExp('(' + keyword.replace(/[.*+?^$\\{\\}()|[\\]\\\\]/g, '\\\\$&') + ')', 'gi');
        for (var i = nodes.length - 1; i >= 0; i--) {
          var node = nodes[i];
          if (node.parentNode.nodeName === 'SCRIPT' || node.parentNode.nodeName === 'STYLE') continue;
          var text = node.nodeValue;
          if (regex.test(text)) {
            var span = document.createElement('span');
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
        marks.forEach(function(m) {
          m.style.background = '${brand}40';
          m.style.color = '${txtColor}';
        });
        var activeMark = marks[currentMatchIndex];
        activeMark.style.background = '${brand}';
        activeMark.style.color = '#ffffff';
        activeMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

    const insertLeadImageScript = lead_image_html
      ? `
        (function() {
          var content = document.getElementById('article-content');
          var paras = content.querySelectorAll('p:not(.aitt)');
          if (paras.length > 0) {
            var authorPara = paras[0];
            var wrap = document.createElement('div');
            wrap.className = 'article_img_container';
            wrap.innerHTML = ${JSON.stringify(lead_image_html)};

            wrap.querySelectorAll('img[data-src]').forEach(function(img) {
              img.src = img.getAttribute('data-src');
              img.removeAttribute('data-src');
            });
            wrap.querySelectorAll('img[src^="//"]').forEach(function(img) {
              img.src = 'https:' + img.getAttribute('src');
            });
            wrap.querySelectorAll('dd').forEach(function(dd) {
              var text = dd.textContent.trim();
              if (text) {
                var caption = document.createElement('div');
                caption.className = 'article_img_talk';
                caption.textContent = text;
                dd.parentNode.replaceChild(caption, dd);
              } else {
                dd.parentNode.removeChild(dd);
              }
            });

            authorPara.parentNode.insertBefore(wrap, authorPara.nextSibling);
          }
        })();
      `
      : `
        (function() {
          var introBG = document.querySelector('#intro img#introBG, #intro img');
          if (!introBG) return;
          var src = introBG.getAttribute('src') || '';
          if (src.startsWith('//')) src = 'https:' + src;
          if (!src) return;

          var content = document.getElementById('article-content');
          var paras = content.querySelectorAll('p:not(.aitt)');
          if (paras.length === 0) return;

          var wrap = document.createElement('div');
          wrap.className = 'article_img_container';
          var img = document.createElement('img');
          img.src = src;
          wrap.appendChild(img);

          paras[0].parentNode.insertBefore(wrap, paras[0].nextSibling);
        })();
      `;

    const fixLazyImagesScript = `
      (function() {
        // 图片加载与骨架屏逻辑
        function setupImage(img) {
          if (img.classList.contains('img-loading') || img.classList.contains('loaded')) return;
          
          img.classList.add('img-loading');
          
          // 创建一个占位 wrapper 防止高度塌陷
          var wrapper = document.createElement('div');
          wrapper.className = 'img-wrapper';
          img.parentNode.insertBefore(wrapper, img);
          wrapper.appendChild(img);

          img.onload = function() {
            img.classList.remove('img-loading');
            img.classList.add('loaded');
            wrapper.classList.add('loaded-wrapper');
          };
          img.onerror = function() {
            img.classList.remove('img-loading');
            wrapper.style.display = 'none'; // 加载失败隐藏
          };
          if (img.complete) img.onload();
        }

        document.querySelectorAll('img[data-src]').forEach(function(img) {
          img.src = img.getAttribute('data-src');
          img.removeAttribute('data-src');
          setupImage(img);
        });
        document.querySelectorAll('img[src^="//"]').forEach(function(img) {
          img.src = 'https:' + img.getAttribute('src');
          setupImage(img);
        });
        document.querySelectorAll('img:not([data-src])').forEach(function(img) {
          setupImage(img);
        });

        // 清理空说明
        document.querySelectorAll('.article_img_talk, .imageText').forEach(function(el) {
          if (!el.textContent.trim()) el.parentNode.removeChild(el);
        });
      })();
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
      margin: 0; padding: 24px 20px 100px;
      color: ${txtColor}; background: ${bg};
      font-size: 17px; line-height: 1.85;
      -webkit-text-size-adjust: 100%;
      letter-spacing: 0.3px;
    }
    h1 {
      font-size: 26px; font-weight: 800;
      line-height: 1.4; margin: 0 0 16px;
      color: ${txtColor};
    }
    /* 平板：正文限宽居中、字号略放大；手机（<600px）完全不受影响 */
    @media (min-width: 600px) {
      body {
        max-width: 760px; margin: 0 auto;
        padding: 36px 32px 120px;
        font-size: 18px; line-height: 1.9;
      }
      h1 { font-size: 31px; }
    }
    @media (min-width: 900px) {
      body { max-width: 820px; font-size: 18.5px; }
      h1 { font-size: 33px; }
    }
    .meta {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding-bottom: 20px; margin-bottom: 28px;
      border-bottom: 1px solid ${borderC};
    }
    .author-tag {
      color: ${brand};
      font-size: 14px; font-weight: 600;
      text-transform: uppercase; letter-spacing: 1px;
    }
    p {
      margin: 0 0 1.8em;
      text-align: justify;
      color: ${txtColor};
      word-break: break-word;
    }
    h2, h3 {
      font-size: 20px; font-weight: 800;
      margin: 2.5em 0 1em;
      color: ${txtColor};
    }
    
    /* 骨架屏动画 */
    @keyframes shimmer {
      0% { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    .img-wrapper {
      width: 100%;
      min-height: 220px;
      border-radius: 8px;
      overflow: hidden;
      margin: 28px auto 12px;
      background: ${skeletonBg};
      background-image: linear-gradient(90deg, ${skeletonBg} 25%, ${skeletonHl} 50%, ${skeletonBg} 75%);
      background-size: 200% 100%;
      animation: shimmer 1.5s infinite linear;
    }
    .img-wrapper.loaded-wrapper {
      min-height: auto;
      background: none;
      animation: none;
    }
    img {
      max-width: 100%; height: auto; display: block;
      width: 100%;
      opacity: 0; 
      transition: opacity 0.4s ease-in-out;
    }
    img.loaded { opacity: 1; }

    /* 图片说明文字 */
    .article_img_talk, .imageText {
      font-size: 13px; line-height: 1.5; color: ${subColor};
      text-align: center; margin: 8px 0 32px;
      font-style: normal; opacity: 0.8;
    }

    /* 引用块与摘要美化 */
    blockquote {
      margin: 2.5em 0; padding: 16px 20px;
      background: ${cardBg}; 
      border-left: 3px solid ${brand};
      border-radius: 0 8px 8px 0;
    }
    blockquote p { margin: 0; color: ${subColor}; font-size: 16px; }

    /* 摘要块美化：高级杂志风（纯排版，无多余元素） */
    /* 方案一：左侧极简强调线 */
    .summary-block {
      margin: 16px 0 40px;
      padding-left: 18px;
      border-left: 3px solid ${brand}; /* 使用主题色作为视觉锚点 */
      font-size: 16px;
      line-height: 1.8;
      color: ${subColor};
      text-align: justify;
      letter-spacing: 0.3px;
    }





    /* 章节标题与编者按 */
    .chapterMarker_common {
      font-size: 20px; font-weight: 800; color: ${txtColor};
      margin: 2.5em 0 1em; padding: 0; background: none; border: none;
    }
    .cmBlocker_common { display: none; }
    .importPart {
      position: relative; margin: 0 0 32px; padding: 20px 20px 20px 24px;
      background: ${cardBg}; border-radius: 8px; border: none;
    }
    .importPart::before {
      content: '\\201C'; position: absolute; top: -4px; left: 12px;
      font-size: 56px; line-height: 1; color: ${borderC};
      font-family: Georgia, serif; font-weight: 900;
    }
    .importPart::after {
      content: '\\201D'; position: absolute; bottom: -16px; right: 14px;
      font-size: 56px; line-height: 1; color: ${borderC};
      font-family: Georgia, serif; font-weight: 900;
    }
    .articleIncText {
      display: block; font-size: 15px; line-height: 1.75;
      color: ${subColor}; font-style: normal;
    }
    #articleIncB, #articleIncE { display: none; }

    a { color: ${brand}; text-decoration: none; border-bottom: 1px solid ${brand}40; padding-bottom: 1px; }
    a.end_ico img { width: 14px; height: 14px; display: inline; vertical-align: middle; margin: 0; }

    /* 隐藏无用节点 */
    .aitt, .app-download, .paywall, .subscribe-tip,
    #intro, #authorGroup, #articleTips,
    #mainFoot, .footSplitArea,
    .cxLogoB, #qrCodeText,
    .yinyu, paywall { display: none !important; }
    cximg { display: block; }
    dl, dt, dd { margin: 0; padding: 0; list-style: none; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  ${author ? `<div class="meta"><span class="author-tag">${author}</span></div>` : ''}
  ${summary ? `<div class="summary-block">${summary}</div>` : ''}
  <div id="article-content" class="content">${content_html}</div>
  <script>
    ${searchScript}
    ${insertLeadImageScript}
    ${fixLazyImagesScript}
  </script>
</body>
</html>`;
  }, [articleData, theme]);

  // 加载中
  if (loadState === 'loading' && !articleData) {
    return <ActivityIndicator size="large" color={theme.brand} style={{ flex: 1, backgroundColor: theme.bg }} />;
  }

  // 拉取失败（无缓存）：给重试入口，别让用户对着转圈
  if (loadState === 'error' && !articleData) {
    return (
      <View style={[s.emptyWrap, { backgroundColor: theme.bg }]}>
        <Text style={[s.emptyTitle, { color: theme.text }]}>正文加载失败</Text>
        <Text style={[s.emptyDesc, { color: theme.subText }]}>网络异常或该条内容已失效，可以重试一次。</Text>
        <TouchableOpacity
          style={[s.emptyBtn, { backgroundColor: theme.brand }]}
          onPress={() => navigation.replace(isNews ? 'Article' : 'Article', route.params)}
        >
          <Text style={s.emptyBtnText}>重试</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // 有数据但没有正文（老新闻还没补全文 / 只有摘要）
  const hasBody = !!(articleData && articleData.content_html && String(articleData.content_html).trim());
  if (articleData && !hasBody) {
    return (
      <View style={[s.emptyWrap, { backgroundColor: theme.bg }]}>
        <Text style={[s.emptyTitle, { color: theme.text }]} numberOfLines={3}>
          {articleData.title || '暂无正文'}
        </Text>
        {articleData.summary ? (
          <Text style={[s.emptyDesc, { color: theme.subText }]} numberOfLines={6}>
            {articleData.summary}
          </Text>
        ) : null}
        <Text style={[s.emptyHint, { color: theme.mutedText }]}>
          这篇暂无全文（后台会在最近一次抓取中补齐）
        </Text>
        {articleData.url ? (
          <TouchableOpacity
            style={[s.emptyBtn, { backgroundColor: theme.brand }]}
            onPress={() => Linking.openURL(articleData.url).catch(() => {})}
          >
            <Text style={s.emptyBtnText}>查看原文</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  if (!html) return <ActivityIndicator size="large" color={theme.brand} style={{ flex: 1, backgroundColor: theme.bg }} />;

  return (
    <View style={s.root}>
      {isSearching && (
        <View style={s.searchBarContainer}>
          <TextInput
            style={s.searchInput}
            value={searchQuery}
            onChangeText={handleSearchChange}
            placeholder="在文章内查找..."
            placeholderTextColor={theme.searchPlaceholder || theme.mutedText}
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
        onMessage={handleMessage}
      />
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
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
    emptyWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 32,
    },
    emptyTitle: { fontSize: 20, fontWeight: '800', lineHeight: 30, textAlign: 'center', marginBottom: 12 },
    emptyDesc: { fontSize: 15, lineHeight: 24, textAlign: 'center', marginBottom: 14 },
    emptyHint: { fontSize: 12.5, textAlign: 'center', marginBottom: 20 },
    emptyBtn: {
      paddingHorizontal: 28,
      paddingVertical: 12,
      borderRadius: 12,
      marginTop: 6,
    },
    emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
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
      fontVariant: ['tabular-nums'],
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
    },
  });
}
