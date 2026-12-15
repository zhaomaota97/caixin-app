import { useMemo, useRef } from 'react';
import { PanResponder } from 'react-native';

/**
 * 左右滑动切换 tab（年份 / 新闻频道）。
 *
 * 只在「横向位移明显大于纵向」时才接管手势，所以不会影响列表上下滚动；
 * 阈值 18px 判定接管、60px 判定切换，避免误触。
 */
export function useSwipeTabs({ tabs, current, onChange }) {
  const stateRef = useRef({ tabs, current, onChange });
  stateRef.current = { tabs, current, onChange };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          // 阈值放大 + 要求明显更水平：避免手指轻微滑动时把手势从列表项的点击里抢走
          Math.abs(g.dx) > 28 && Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: (_, g) => {
          const { tabs: list, current: cur, onChange: fire } = stateRef.current;
          const idx = list.indexOf(cur);
          if (idx < 0 || !fire) return;
          if (g.dx <= -60 && idx < list.length - 1) fire(list[idx + 1]);
          else if (g.dx >= 60 && idx > 0) fire(list[idx - 1]);
        },
      }),
    [],
  );

  return responder.panHandlers;
}
