import { onMounted, onUnmounted, watch, type Ref } from 'vue';

/**
 * 弹窗无障碍与交互统一处理：
 * - Esc 关闭
 * - 打开时把焦点移入弹窗（优先 `[data-autofocus]`），关闭后还给原元素
 * - Tab / Shift+Tab 在弹窗内循环（焦点陷阱）
 * - 打开期间锁定背景滚动
 *
 * 之前每个弹窗都各自实现或完全没实现，键盘用户打开弹窗后焦点仍留在页面
 * 背后，Esc 也关不掉。
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export interface ModalA11yOptions {
  isOpen: () => boolean;
  containerRef: Ref<HTMLElement | null>;
  onClose: () => void;
}

export function useModalA11y({ isOpen, containerRef, onClose }: ModalA11yOptions): void {
  let previouslyFocused: HTMLElement | null = null;
  let previousBodyOverflow = '';

  function focusableItems(): HTMLElement[] {
    const root = containerRef.value;
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
    );
  }

  function moveFocusInside() {
    const root = containerRef.value;
    if (!root) return;
    const target =
      root.querySelector<HTMLElement>('[data-autofocus]') ?? focusableItems()[0] ?? root;
    target.focus();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (!isOpen()) return;

    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== 'Tab') return;

    const items = focusableItems();
    if (items.length === 0) return;

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const inside = !!active && !!containerRef.value?.contains(active);

    if (event.shiftKey && (!inside || active === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault();
      first.focus();
    }
  }

  watch(
    isOpen,
    (open) => {
      if (open) {
        previouslyFocused = document.activeElement as HTMLElement | null;
        previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        // 等组件完成首次渲染再聚焦
        requestAnimationFrame(moveFocusInside);
      } else {
        document.body.style.overflow = previousBodyOverflow;
        previouslyFocused?.focus?.();
        previouslyFocused = null;
      }
    },
    { immediate: true }
  );

  onMounted(() => window.addEventListener('keydown', handleKeydown));

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown);
    document.body.style.overflow = previousBodyOverflow;
  });
}
