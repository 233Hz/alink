<template>
  <div class="h-screen h-[100dvh] flex flex-col bg-white dark:bg-black text-black dark:text-white transition-colors overflow-hidden">
    <!-- Navbar -->
    <Navbar
      @toggle-mobile-sidebar="isMobileDrawerOpen = true"
      @open-add-website="openAddWebsiteModal(null)"
      @open-reorder="handleOpenReorder"
      @open-auth="isAuthModalOpen = true"
      @open-change-password="isChangePasswordModalOpen = true"
    />

    <!-- Mobile Top Category Pills -->
    <MobileCategoryNav />

    <!-- Main Container: Sidebar + Content -->
    <div class="flex-1 flex w-full min-h-0 overflow-hidden">
      <!-- Desktop Sidebar (Fixed height to viewport, scrolls internally) -->
      <div class="hidden md:block flex-shrink-0 h-full overflow-hidden">
        <Sidebar
          @add-category="openAddCategoryModal"
          @edit-category="openEditCategoryModal"
          @delete-category="openDeleteCategoryDialog"
        />
      </div>

      <!-- Main Content Area (Independent scroll) -->
      <main class="flex-1 min-w-0 h-full overflow-y-auto p-4 sm:p-6 lg:p-8 xl:p-10">
        <!-- Global Loading Indicator (only when there is nothing cached to show) -->
        <div v-if="navStore.loading && !navStore.hasContent" class="flex flex-col items-center justify-center py-32">
          <Loader2 class="w-8 h-8 animate-spin mb-3 text-black dark:text-white" />
          <p class="text-xs font-mono text-gray-500 uppercase tracking-widest">正在同步导航数据...</p>
        </div>

        <!-- Hard Error Banner (no cached data available at all) -->
        <div
          v-else-if="navStore.error && !navStore.hasContent"
          class="mb-8 p-4 border-2 border-[#ff3366] text-[#ff3366] rounded-none flex items-center justify-between text-xs font-mono"
        >
          <span>{{ navStore.error }}</span>
          <button
            @click="navStore.fetchData"
            class="px-4 py-1.5 border-2 border-[#ff3366] bg-[#ff3366] text-white hover:bg-black hover:border-black font-bold uppercase rounded-none transition-colors"
          >
            重试
          </button>
        </div>

        <template v-else>
          <!-- Soft Warning: cached data stays usable, sync failed in background -->
          <div
            v-if="navStore.error"
            class="mb-6 p-3 border-2 border-[#ff3366] text-[#ff3366] rounded-none flex items-center justify-between gap-3 text-xs font-mono"
          >
            <span class="min-w-0 truncate">
              云端同步失败，当前展示本地缓存数据（{{ navStore.error }}）
            </span>
            <button
              @click="navStore.fetchData"
              :disabled="navStore.isRevalidating"
              class="px-3 py-1 border-2 border-[#ff3366] bg-[#ff3366] text-white hover:bg-black hover:border-black font-bold uppercase rounded-none transition-colors disabled:opacity-50 flex-shrink-0"
            >
              重试
            </button>
          </div>

          <!-- Website Grid -->
          <WebsiteGrid
            @add-website="openAddWebsiteModal"
            @add-category="openAddCategoryModal"
            @edit-website="openEditWebsiteModal"
            @delete-website="openDeleteWebsiteModal"
          />
        </template>
      </main>
    </div>

    <!-- Mobile Drawer -->
    <MobileDrawer
      :is-open="isMobileDrawerOpen"
      @close="isMobileDrawerOpen = false"
      @add-category="openAddCategoryModal"
      @add-website="openAddWebsiteModal(null)"
      @edit-category="openEditCategoryModal"
      @delete-category="openDeleteCategoryDialog"
      @open-reorder="handleOpenReorder"
      @open-auth="isAuthModalOpen = true"
      @open-change-password="isChangePasswordModalOpen = true"
    />

    <!-- Modals：全部按需懒加载，避免首屏把 6 个弹窗一起打进主包 -->
    <WebsiteModal
      v-if="isWebsiteModalOpen"
      :is-open="isWebsiteModalOpen"
      :website-to-edit="websiteToEdit"
      :default-category-id="defaultWebsiteCategoryId"
      @close="isWebsiteModalOpen = false"
    />

    <CategoryModal
      v-if="isCategoryModalOpen"
      :is-open="isCategoryModalOpen"
      :category-to-edit="categoryToEdit"
      @close="isCategoryModalOpen = false"
    />

    <DeleteCategoryDialog
      v-if="isDeleteCategoryOpen && categoryToDelete"
      :is-open="isDeleteCategoryOpen"
      :category="categoryToDelete"
      @close="isDeleteCategoryOpen = false"
    />

    <DeleteWebsiteDialog
      v-if="isDeleteWebsiteOpen && websiteToDelete"
      :is-open="isDeleteWebsiteOpen"
      :website="websiteToDelete"
      @close="isDeleteWebsiteOpen = false"
    />

    <ReorderModal
      v-if="isReorderModalOpen"
      :is-open="isReorderModalOpen"
      @close="isReorderModalOpen = false"
    />

    <AuthModal
      v-if="isAuthModalOpen"
      :is-open="isAuthModalOpen"
      @close="isAuthModalOpen = false"
    />

    <ChangePasswordModal
      v-if="isChangePasswordModalOpen"
      :is-open="isChangePasswordModalOpen"
      @close="isChangePasswordModalOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, defineAsyncComponent } from 'vue';
import { Loader2 } from '@lucide/vue';
import { useNavStore } from './stores/nav';
import { useThemeStore } from './stores/theme';
import { useAuthStore } from './stores/auth';
import type { Category, Website } from './types';

import Navbar from './components/layout/Navbar.vue';
import Sidebar from './components/layout/Sidebar.vue';
import MobileDrawer from './components/layout/MobileDrawer.vue';
import MobileCategoryNav from './components/layout/MobileCategoryNav.vue';
import WebsiteGrid from './components/websites/WebsiteGrid.vue';

// 弹窗只在用户真的打开时才需要，懒加载可显著减小首屏包体
const WebsiteModal = defineAsyncComponent(() => import('./components/websites/WebsiteModal.vue'));
const CategoryModal = defineAsyncComponent(() => import('./components/categories/CategoryModal.vue'));
const DeleteCategoryDialog = defineAsyncComponent(
  () => import('./components/categories/DeleteCategoryDialog.vue')
);
const DeleteWebsiteDialog = defineAsyncComponent(
  () => import('./components/websites/DeleteWebsiteDialog.vue')
);
const ReorderModal = defineAsyncComponent(() => import('./components/categories/ReorderModal.vue'));
const AuthModal = defineAsyncComponent(() => import('./components/auth/AuthModal.vue'));
const ChangePasswordModal = defineAsyncComponent(
  () => import('./components/auth/ChangePasswordModal.vue')
);

const navStore = useNavStore();
const themeStore = useThemeStore();
const authStore = useAuthStore();

// UI Modals State
const isMobileDrawerOpen = ref(false);
const isWebsiteModalOpen = ref(false);
const isCategoryModalOpen = ref(false);
const isDeleteCategoryOpen = ref(false);
const isDeleteWebsiteOpen = ref(false);
const isReorderModalOpen = ref(false);
const isAuthModalOpen = ref(false);
const isChangePasswordModalOpen = ref(false);

const websiteToEdit = ref<Website | null>(null);
const defaultWebsiteCategoryId = ref<string | null>(null);
const categoryToEdit = ref<Category | null>(null);
const categoryToDelete = ref<Category | null>(null);
const websiteToDelete = ref<Website | null>(null);

function checkAuth(): boolean {
  if (!authStore.isAuthenticated) {
    isAuthModalOpen.value = true;
    return false;
  }
  return true;
}

function handleOpenReorder() {
  if (!checkAuth()) return;
  isReorderModalOpen.value = true;
}

function openAddWebsiteModal(categoryId?: string | null) {
  if (!checkAuth()) return;
  websiteToEdit.value = null;
  defaultWebsiteCategoryId.value = categoryId ?? null;
  isWebsiteModalOpen.value = true;
}

function openEditWebsiteModal(site: Website) {
  if (!checkAuth()) return;
  websiteToEdit.value = site;
  defaultWebsiteCategoryId.value = site.category_id;
  isWebsiteModalOpen.value = true;
}

function openDeleteWebsiteModal(site: Website) {
  if (!checkAuth()) return;
  websiteToDelete.value = site;
  isDeleteWebsiteOpen.value = true;
}

function openAddCategoryModal() {
  if (!checkAuth()) return;
  categoryToEdit.value = null;
  isCategoryModalOpen.value = true;
}

function openEditCategoryModal(cat: Category) {
  if (!checkAuth()) return;
  categoryToEdit.value = cat;
  isCategoryModalOpen.value = true;
}

function openDeleteCategoryDialog(cat: Category) {
  if (!checkAuth()) return;
  categoryToDelete.value = cat;
  isDeleteCategoryOpen.value = true;
}

onMounted(async () => {
  themeStore.initTheme();

  // 1) 先用本地缓存瞬间渲染，冷启动不再等待网络
  navStore.hydrateFromCache();

  // 2) 恢复登录态（读取本地 session，通常无需网络往返）
  await authStore.initAuth();
  if (!authStore.isAuthenticated) {
    isAuthModalOpen.value = true;
  }

  // 3) 后台静默重新校验，不阻塞任何交互
  void navStore.fetchData();
});
</script>
