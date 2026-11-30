<template>
  <div
    v-if="isOpen && website"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
    @click.self="close"
  >
    <div
      ref="dialogRef"
      role="dialog"
      aria-modal="true"
      :aria-label="website ? `删除网址：${website.title}` : '删除网址'"
      tabindex="-1"
      class="w-full max-w-md bg-white dark:bg-black text-black dark:text-white border-2 border-black dark:border-white rounded-none overflow-hidden"
    >
      <div class="p-6">
        <!-- Warning Header -->
        <div class="flex items-center gap-3 border-b-2 border-black dark:border-white pb-4 mb-5">
          <div class="w-10 h-10 border-2 border-[#ff3366] text-[#ff3366] flex items-center justify-center rounded-none flex-shrink-0">
            <AlertTriangle class="w-5 h-5" />
          </div>
          <div class="min-w-0">
            <h3 class="text-base font-bold uppercase tracking-tight truncate">
              删除网址
            </h3>
            <p class="text-xs font-mono text-gray-500 mt-0.5 truncate">
              {{ website?.title }}
            </p>
          </div>
        </div>

        <!-- Target preview -->
        <div v-if="website" class="flex items-center gap-3 p-3 border-2 border-black dark:border-white mb-5">
          <div class="w-8 h-8 border border-black dark:border-white bg-white flex items-center justify-center flex-shrink-0 overflow-hidden">
            <WebsiteIcon
              :url="website.url"
              :icon-url="website.icon_url"
              :title="website.title"
              icon-class="w-5 h-5"
              img-class="w-5 h-5 object-contain"
            />
          </div>
          <p class="text-[11px] font-mono text-gray-500 truncate min-w-0">
            {{ website.url }}
          </p>
        </div>

        <p class="text-xs text-gray-500 font-mono">
          删除后该网址将从云端移除，不可恢复。
        </p>

        <!-- Error Msg -->
        <div v-if="errorMsg" class="mt-4 p-3 text-xs font-mono font-bold text-white bg-[#ff3366] rounded-none">
          {{ errorMsg }}
        </div>

        <!-- Footer Actions -->
        <div class="mt-6 pt-4 border-t-2 border-black dark:border-white flex items-center justify-end gap-3">
          <button
            type="button"
            data-autofocus
            @click="close"
            class="border-2 border-black dark:border-white px-6 py-2.5 text-xs font-bold uppercase tracking-wider bg-white text-black dark:bg-black dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors duration-200 rounded-none"
          >
            取消
          </button>
          <button
            type="button"
            @click="handleConfirm"
            :disabled="deleting"
            class="border-2 border-[#ff3366] bg-[#ff3366] text-white hover:bg-black hover:border-black px-6 py-2.5 text-xs font-bold uppercase tracking-wider disabled:opacity-50 transition-colors duration-200 rounded-none flex items-center gap-2"
          >
            <Loader2 v-if="deleting" class="w-3.5 h-3.5 animate-spin" />
            <span>确认删除</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { AlertTriangle, Loader2 } from '@lucide/vue';
import { useNavStore } from '../../stores/nav';
import type { Website } from '../../types';
import WebsiteIcon from '../common/WebsiteIcon.vue';
import { useModalA11y } from '../../composables/useModalA11y';

const props = defineProps<{
  isOpen: boolean;
  website?: Website | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'deleted'): void;
}>();

const navStore = useNavStore();
const dialogRef = ref<HTMLElement | null>(null);
const deleting = ref(false);
const errorMsg = ref('');

useModalA11y({ isOpen: () => props.isOpen, containerRef: dialogRef, onClose: close });

async function handleConfirm() {
  if (!props.website) return;
  try {
    deleting.value = true;
    errorMsg.value = '';
    await navStore.deleteWebsite(props.website.id);
    emit('deleted');
    close();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '删除失败，请重试';
  } finally {
    deleting.value = false;
  }
}

function close() {
  errorMsg.value = '';
  emit('close');
}
</script>
