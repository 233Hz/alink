import Sortable from 'sortablejs';
import { createDragAutoScroller } from './dragAutoScroll';

/**
 * 统一的卡片/条目拖拽排序封装。
 *
 * 全站四处排序（首页分类视图、首页 ALL 分组视图、排序管理中心的分类/网址）
 * 此前各自复制了一份完全相同的 Sortable 配置和「还原 DOM → 重排 → 落库」
 * 逻辑，改一处要改四处。这里收敛成唯一实现。
 */
export interface CardSortableOptions {
  /** 拖拽容器 */
  el: HTMLElement;
  /** 拖拽把手选择器 */
  handle?: string;
  /** 自动滚动的滚动容器；不传则取最近的 <main> */
  scrollContainer?: HTMLElement | null;
  /** 位置变化回调；抛出的错误由调用方处理（用于回滚与提示） */
  onReorder: (oldIndex: number, newIndex: number) => void | Promise<void>;
}

const SORTABLE_BASE_OPTIONS = {
  animation: 180,
  ghostClass: 'opacity-25',
  chosenClass: 'scale-[1.01]',
  dragClass: 'opacity-90',
  fallbackClass: 'opacity-90',
  forceFallback: true,
  fallbackOnBody: true,
  touchStartThreshold: 3,
  fallbackTolerance: 3,
  delay: 0,
  delayOnTouchOnly: true,
  // 关闭库内滚动，统一交给 dragAutoScroll 处理（移动端更可控）
  scroll: false,
} as const;

/** Sortable 运行时会在事件上抛出原始指针事件，但类型定义里没有声明 */
type SortableEventWithOriginal = Sortable.SortableEvent & { originalEvent?: Event };

function getOriginalEvent(evt: Sortable.SortableEvent): Event | undefined {
  return (evt as SortableEventWithOriginal).originalEvent;
}

/**
 * 把拖拽后的 DOM 顺序还原成拖拽前的样子，让 Vue 依据数据重新渲染。
 * Sortable 会直接移动真实 DOM 节点，若不还原，Vue 的虚拟 DOM 与真实
 * DOM 会各有一套顺序，后续更新就会出现节点错位。
 */
function restoreDomOrder(evt: Sortable.SortableEvent) {
  const { from, item, oldIndex } = evt;
  if (!item || oldIndex === undefined) return;

  from.removeChild(item);
  const target = from.children[oldIndex];
  if (target) {
    from.insertBefore(item, target);
  } else {
    from.appendChild(item);
  }
}

export function createCardSortable(options: CardSortableOptions): Sortable {
  const { el, handle = '.card-drag-handle', scrollContainer, onReorder } = options;
  const autoScroller = createDragAutoScroller();

  const instance = Sortable.create(el, {
    ...SORTABLE_BASE_OPTIONS,
    handle,
    onStart: (evt) => {
      const container =
        scrollContainer ??
        ((evt.from.closest('main') || document.querySelector('main')) as HTMLElement | null);
      autoScroller.start(container, getOriginalEvent(evt));
    },
    onEnd: async (evt) => {
      autoScroller.stop();
      const { oldIndex, newIndex } = evt;

      restoreDomOrder(evt);

      if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return;
      await onReorder(oldIndex, newIndex);
    },
  });

  // 销毁时一并停止自动滚动，避免 rAF 循环在组件卸载后继续跑
  const destroy = instance.destroy.bind(instance);
  instance.destroy = () => {
    autoScroller.stop();
    destroy();
  };

  return instance;
}

/** 根据拖拽结果算出新的 id 顺序 */
export function reorderIds<T extends { id: string }>(
  list: readonly T[],
  oldIndex: number,
  newIndex: number
): string[] {
  const ids = list.map((item) => item.id);
  const [moved] = ids.splice(oldIndex, 1);
  if (moved === undefined) return ids;
  ids.splice(newIndex, 0, moved);
  return ids;
}
