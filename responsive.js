import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * 平板 / 手机的布局参数。
 *
 * 原则：**手机端数值一分不变**（columns=2、gutter=12、padding=12，
 * 卡片宽度仍是 (屏宽-36)/2），只在宽度 ≥ 600dp 时切到平板布局：
 * 3~4 列、更大留白、内容居中限宽，避免卡片和正文被拉得过大。
 *
 * 返回值按 (width, height) 记忆化——否则每次渲染都是新对象，
 * 会让依赖它的 useMemo(makeStyles) 每帧重建样式表。
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const isTablet = width >= 600;
    const isWide = width >= 900;

    const columns = isWide ? 4 : isTablet ? 3 : 2;
    const gutter = isTablet ? 16 : 12;
    // 手机 12；平板按屏宽给一点边距，最大 40
    const padding = isTablet ? Math.min(40, Math.round(width * 0.05)) : 12;

    // 内容最大宽度：平板上正文/列表居中，不要把一行拉满 1200px
    const contentMaxWidth = isWide ? 1180 : isTablet ? 980 : Infinity;
    const contentWidth = Math.min(width, contentMaxWidth);

    const itemWidth = Math.max(
      120,
      Math.floor((contentWidth - padding * 2 - gutter * (columns - 1)) / columns),
    );

    return {
      width,
      height,
      isTablet,
      isWide,
      columns,
      gutter,
      padding,
      contentMaxWidth,
      contentWidth,
      itemWidth,
      itemHeight: Math.round(itemWidth * 1.38),
      // 平板正文/标题略微放大，手机保持 1
      fontScale: isWide ? 1.1 : isTablet ? 1.05 : 1,
    };
  }, [width, height]);
}

/** 平板才需要的居中限宽容器样式；手机返回空对象（完全不影响原布局） */
export function centeredContent(layout, extra = null) {
  if (layout.contentMaxWidth === Infinity) return extra || {};
  return {
    maxWidth: layout.contentMaxWidth,
    width: '100%',
    alignSelf: 'center',
    ...(extra || {}),
  };
}
