<template>
  <header
    class="sticky top-0 z-40 w-full bg-white dark:bg-black text-black dark:text-white border-b-2 border-black dark:border-white transition-colors flex-shrink-0"
  >
    <div class="w-full px-2.5 sm:px-4 md:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
      <!-- Left: Mobile Menu Toggle & Brand Logo (Logo hidden on mobile) -->
      <div class="flex items-center gap-2 sm:gap-4 flex-shrink-0">
        <button
          type="button"
          @click="emit('toggle-mobile-sidebar')"
          class="p-2 border-2 border-black dark:border-white md:hidden hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black rounded-none transition-colors"
          title="打开菜单"
          aria-label="打开导航菜单"
          aria-controls="mobile-drawer"
          :aria-expanded="false"
        >
          <Menu class="w-4 h-4" />
        </button>

        <!-- Brand Logo (Desktop only) -->
        <a
          href="#"
          @click.prevent="navStore.activeCategoryId = 'ALL'"
          class="hidden md:flex items-center gap-3 group"
        >
          <div
            class="w-9 h-9 border-2 border-black dark:border-white bg-black text-white dark:bg-white dark:text-black flex items-center justify-center font-black text-base rounded-none"
          >
            A
          </div>
          <span class="font-black tracking-tight text-xl uppercase hidden sm:inline-block">
            ALink
          </span>
        </a>
      </div>

      <!-- Center: Web Search Bar with Engine Selector -->
      <div class="flex-1 min-w-0 max-w-xl mx-1 sm:mx-4 relative" ref="searchBoxRef">
        <form
          @submit.prevent="handleSearch"
          class="relative flex items-center border-2 border-black dark:border-white bg-white dark:bg-black rounded-none shadow-none"
        >
          <!-- Engine Selector Dropdown Trigger -->
          <div class="relative" ref="engineMenuRef">
            <button
              type="button"
              @click="isEngineMenuOpen = !isEngineMenuOpen"
              class="h-8 sm:h-9 px-2 sm:px-2.5 flex items-center gap-1 text-xs font-bold border-r-2 border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors rounded-none whitespace-nowrap bg-transparent"
              title="切换搜索引擎"
              aria-haspopup="listbox"
              :aria-expanded="isEngineMenuOpen"
              aria-label="切换搜索引擎"
            >
              <span>{{ currentEngine.name }}</span>
              <ChevronDown class="w-3 h-3" />
            </button>

            <!-- Dropdown Menu -->
            <div
              v-if="isEngineMenuOpen"
              role="listbox"
              aria-label="搜索引擎列表"
              class="absolute left-0 top-full mt-1.5 w-28 bg-white dark:bg-black border-2 border-black dark:border-white rounded-none shadow-none z-50 py-1"
            >
              <button
                v-for="eng in SEARCH_ENGINES"
                :key="eng.id"
                type="button"
                role="option"
                :aria-selected="eng.id === selectedEngineId"
                @click="selectEngine(eng.id)"
                class="w-full text-left px-3 py-1.5 text-xs font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black flex items-center justify-between transition-colors"
                :class="{ 'bg-black text-white dark:bg-white dark:text-black': eng.id === selectedEngineId }"
              >
                <span>{{ eng.name }}</span>
                <Check v-if="eng.id === selectedEngineId" class="w-3 h-3" />
              </button>
            </div>
          </div>

          <!-- Search Input：回车由表单的隐式提交或上下键选中项触发 -->
          <input
            ref="searchInputRef"
            v-model="searchInput"
            @input="handleInput"
            @focus="handleInputFocus"
            @keydown.down.prevent="handleArrowDown"
            @keydown.up.prevent="handleArrowUp"
            @keydown.esc.prevent="handleKeyEsc"
            @keydown.enter="handleInputEnter"
            type="text"
            enterkeyhint="search"
            role="combobox"
            aria-autocomplete="list"
            aria-label="搜索"
            aria-controls="alink-search-suggestions"
            :aria-activedescendant="
              isSuggestionsOpen && highlightedIndex >= 0 ? `alink-sug-${highlightedIndex}` : undefined
            "
            :aria-expanded="isSuggestionsOpen"
            :placeholder="currentEngine.placeholder"
            class="flex-1 min-w-0 h-8 sm:h-9 px-2.5 text-xs sm:text-sm bg-transparent text-black dark:text-white rounded-none focus:outline-none placeholder:text-gray-400 dark:placeholder:text-gray-600"
          />

          <!-- Clear Button -->
          <button
            v-if="searchInput"
            type="button"
            @click="clearSearch"
            class="p-1 text-gray-500 hover:text-black dark:hover:text-white mr-1"
            title="清空内容"
            aria-label="清空搜索内容"
          >
            <X class="w-3.5 h-3.5" />
          </button>

          <!-- Search Submit Button -->
          <button
            type="submit"
            class="h-8 sm:h-9 px-2.5 sm:px-3 bg-black text-white dark:bg-white dark:text-black hover:bg-[#ff3366] dark:hover:bg-[#ff3366] dark:hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors border-l-2 border-black dark:border-white rounded-none flex-shrink-0"
            title="点击搜索或按回车"
          >
            <Search class="w-3.5 h-3.5" />
            <span class="hidden md:inline">搜索</span>
          </button>
        </form>

        <!-- 搜索内容建议下拉菜单 -->
        <SearchSuggestions
          ref="suggestionsComponentRef"
          :is-open="isSuggestionsOpen"
          :query="searchInput"
          :engine-name="currentEngine.name"
          :history-list="searchHistory"
          :quick-sites="quickSites"
          :matched-websites="matchedWebsites"
          :matched-categories="matchedCategories"
          :web-suggestions="webSuggestions"
          :highlighted-index="highlightedIndex"
          @select-website="handleSelectWebsite"
          @select-category="handleSelectCategory"
          @select-query="handleSelectQuery"
          @fill-query="handleFillQuery"
          @delete-history="handleDeleteHistory"
          @clear-history="handleClearHistory"
          @set-highlight="(idx) => (highlightedIndex = idx)"
        />
      </div>

      <!-- Right: Action Buttons & User Profile (Desktop only, mobile moved to Drawer) -->
      <div class="hidden md:flex items-center gap-2 sm:gap-3 flex-shrink-0">
        <!-- Reorder Manager Button -->
        <button
          @click="emit('open-reorder')"
          class="p-2 border-2 border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black rounded-none transition-colors duration-200"
          title="排序管理中心"
          aria-label="打开排序管理中心"
        >
          <ArrowUpDown class="w-4 h-4" />
        </button>

        <!-- Quick Add Website Button -->
        <button
          @click="emit('open-add-website')"
          class="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold uppercase tracking-wider bg-black text-white dark:bg-white dark:text-black border-2 border-black dark:border-white hover:bg-white hover:text-black dark:hover:bg-black dark:hover:text-white transition-colors duration-200 rounded-none"
        >
          <Plus class="w-4 h-4" />
          <span>添加网址</span>
        </button>

        <!-- Theme Toggle -->
        <button
          @click="themeStore.toggleTheme"
          class="p-2 border-2 border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black rounded-none transition-colors duration-200"
          :title="themeStore.isDark ? '切换到亮色模式' : '切换到暗黑模式'"
          :aria-label="themeStore.isDark ? '切换到亮色模式' : '切换到暗黑模式'"
          :aria-pressed="themeStore.isDark"
        >
          <Sun v-if="themeStore.isDark" class="w-4 h-4" />
          <Moon v-else class="w-4 h-4" />
        </button>

        <!-- User / Auth Dropdown -->
        <div v-if="authStore.isAuthenticated" class="relative" ref="userMenuRef">
          <button
            @click="isUserMenuOpen = !isUserMenuOpen"
            class="flex items-center p-1 border-2 border-black dark:border-white rounded-none hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors"
            aria-haspopup="menu"
            :aria-expanded="isUserMenuOpen"
            aria-label="账号菜单"
          >
            <div class="w-6 h-6 bg-black text-white dark:bg-white dark:text-black font-black text-xs flex items-center justify-center">
              {{ (authStore.user?.email || 'U').charAt(0).toUpperCase() }}
            </div>
          </button>

          <!-- Dropdown popup -->
          <div
            v-if="isUserMenuOpen"
            @click.stop
            role="menu"
            class="absolute right-0 mt-2 w-56 p-2 bg-white dark:bg-black border-2 border-black dark:border-white rounded-none z-50"
          >
            <div class="px-3 py-2 border-b-2 border-black dark:border-white mb-2">
              <p class="text-[10px] font-mono uppercase text-gray-500">已登录账号</p>
              <p class="text-xs font-mono font-bold truncate mt-0.5">
                {{ authStore.user?.email }}
              </p>
            </div>
            <button
              @click="isUserMenuOpen = false; emit('open-change-password')"
              class="w-full px-3 py-2 text-left text-xs font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black flex items-center gap-2 transition-colors duration-200 mb-1"
            >
              <KeyRound class="w-3.5 h-3.5" />
              修改密码
            </button>
            <button
              @click="handleSignOut"
              class="w-full px-3 py-2 text-left text-xs font-bold text-[#ff3366] hover:bg-[#ff3366] hover:text-white flex items-center gap-2 transition-colors duration-200"
            >
              <LogOut class="w-3.5 h-3.5" />
              退出登录
            </button>
          </div>
        </div>

        <!-- Not Logged In Button -->
        <button
          v-else
          @click="emit('open-auth')"
          class="p-2 sm:px-3 sm:py-1.5 border-2 border-black dark:border-white text-xs font-bold uppercase tracking-wider hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black rounded-none transition-colors duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap flex-shrink-0"
          title="登录 / 注册"
        >
          <User class="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
          <span class="hidden sm:inline">登录 / 注册</span>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import {
  Menu,
  Search,
  X,
  Plus,
  ArrowUpDown,
  Sun,
  Moon,
  User,
  LogOut,
  KeyRound,
  ChevronDown,
  Check,
} from '@lucide/vue';
import { useNavStore } from '../../stores/nav';
import { useThemeStore } from '../../stores/theme';
import { useAuthStore } from '../../stores/auth';
import SearchSuggestions from './SearchSuggestions.vue';
import {
  readSearchHistory,
  addSearchHistoryItem,
  removeSearchHistoryItem,
  clearSearchHistory,
  readSearchEngineId,
  writeSearchEngineId,
} from '../../lib/persistence';
import {
  fetchWebSuggestions,
  findMatchingWebsites,
  findMatchingCategories,
  type MatchedSiteSuggestion,
  type MatchedCategorySuggestion,
  type SuggestionItem,
} from '../../utils/searchSuggestions';

const emit = defineEmits<{
  (e: 'toggle-mobile-sidebar'): void;
  (e: 'open-add-website'): void;
  (e: 'open-reorder'): void;
  (e: 'open-auth'): void;
  (e: 'open-change-password'): void;
}>();

const navStore = useNavStore();
const themeStore = useThemeStore();
const authStore = useAuthStore();

interface SearchEngine {
  id: string;
  name: string;
  url: string;
  placeholder: string;
}

const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'bing',
    name: '必应',
    url: 'https://www.bing.com/search?q=',
    placeholder: '在必应中搜索，回车直达...',
  },
  {
    id: 'baidu',
    name: '百度',
    url: 'https://www.baidu.com/s?wd=',
    placeholder: '在百度中搜索，回车直达...',
  },
  {
    id: 'google',
    name: '谷歌',
    url: 'https://www.google.com/search?q=',
    placeholder: '在 Google 中搜索，回车直达...',
  },
  {
    id: 'github',
    name: 'GitHub',
    url: 'https://github.com/search?q=',
    placeholder: '在 GitHub 中搜索仓库...',
  },
  {
    id: 'local',
    name: '站内',
    url: '',
    placeholder: '筛选站内网址、名称或描述...',
  },
];

const selectedEngineId = ref<string>(readSearchEngineId() ?? 'bing');
const isEngineMenuOpen = ref(false);
const engineMenuRef = ref<HTMLElement | null>(null);

const searchBoxRef = ref<HTMLElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const suggestionsComponentRef = ref<InstanceType<typeof SearchSuggestions> | null>(null);

const searchInput = ref('');
const isSuggestionsOpen = ref(false);
const highlightedIndex = ref(-1);

const searchHistory = ref<string[]>(readSearchHistory());
const matchedWebsites = ref<MatchedSiteSuggestion[]>([]);
const matchedCategories = ref<MatchedCategorySuggestion[]>([]);
const webSuggestions = ref<string[]>([]);

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const currentEngine = computed(() => {
  return SEARCH_ENGINES.find((e) => e.id === selectedEngineId.value) || SEARCH_ENGINES[0];
});

/** 快捷直达：没有搜索词且无历史时，展示站内前几项常用网址 */
const quickSites = computed<MatchedSiteSuggestion[]>(() => {
  const catMap = new Map<string, string>();
  navStore.categories.forEach((c) => catMap.set(c.id, c.name));
  return navStore.sortedWebsites.slice(0, 5).map((w) => ({
    type: 'website' as const,
    id: w.id,
    title: w.title,
    url: w.url,
    icon_url: w.icon_url,
    categoryName: w.category_id ? catMap.get(w.category_id) || '已分类' : '未分类',
  }));
});

function selectEngine(id: string) {
  selectedEngineId.value = id;
  writeSearchEngineId(id);
  isEngineMenuOpen.value = false;
  if (id === 'local') {
    navStore.searchQuery = searchInput.value;
  } else {
    navStore.searchQuery = '';
  }
  if (searchInput.value.trim()) {
    handleInput();
  }
}

/** 打开外部搜索页；被浏览器拦截弹窗时退回当前标签页跳转，避免静默失败 */
function openSearchUrl(url: string) {
  if (!url) return;
  const win = window.open(url, '_blank');
  if (!win) {
    window.location.href = url;
  }
}

function handleSearch() {
  const q = searchInput.value.trim();

  if (q) {
    searchHistory.value = addSearchHistoryItem(q);
  }
  isSuggestionsOpen.value = false;
  highlightedIndex.value = -1;

  // 站内模式：交给 store 做本地过滤，不跳转
  if (currentEngine.value.id === 'local') {
    navStore.searchQuery = q;
    return;
  }

  // 空关键词直接打开搜索引擎首页
  if (!q) {
    openSearchUrl(currentEngine.value.url.split('?')[0]);
    return;
  }

  openSearchUrl(`${currentEngine.value.url}${encodeURIComponent(q)}`);
}

function clearSearch() {
  searchInput.value = '';
  if (currentEngine.value.id === 'local') {
    navStore.searchQuery = '';
  }
  highlightedIndex.value = -1;
  matchedWebsites.value = [];
  matchedCategories.value = [];
  webSuggestions.value = [];
  searchHistory.value = readSearchHistory();
  isSuggestionsOpen.value = true;
  searchInputRef.value?.focus();
}

function handleInput() {
  const q = searchInput.value;
  if (currentEngine.value.id === 'local') {
    navStore.searchQuery = q;
  }

  isSuggestionsOpen.value = true;
  highlightedIndex.value = -1;

  if (!q.trim()) {
    matchedWebsites.value = [];
    matchedCategories.value = [];
    webSuggestions.value = [];
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    return;
  }

  // 0ms 同步匹配本地数据
  matchedWebsites.value = findMatchingWebsites(q, navStore.websites, navStore.categories, 5);
  matchedCategories.value = findMatchingCategories(q, navStore.categories, navStore.websites, 2);

  // 180ms 防抖拉取网络联想词
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(async () => {
    try {
      const res = await fetchWebSuggestions(q, currentEngine.value.id);
      if (searchInput.value.trim() === q.trim()) {
        webSuggestions.value = res;
      }
    } catch {
      webSuggestions.value = [];
    }
  }, 180);
}

function handleInputFocus() {
  searchHistory.value = readSearchHistory();
  isSuggestionsOpen.value = true;
  if (searchInput.value.trim()) {
    handleInput();
  }
}

function handleArrowDown() {
  if (!isSuggestionsOpen.value) {
    isSuggestionsOpen.value = true;
    highlightedIndex.value = 0;
    return;
  }
  const count = suggestionsComponentRef.value?.getItemCount() || 0;
  if (count > 0) {
    highlightedIndex.value = (highlightedIndex.value + 1) % count;
  }
}

function handleArrowUp() {
  if (!isSuggestionsOpen.value) {
    isSuggestionsOpen.value = true;
    return;
  }
  const count = suggestionsComponentRef.value?.getItemCount() || 0;
  if (count > 0) {
    highlightedIndex.value = (highlightedIndex.value - 1 + count) % count;
  }
}

function handleKeyEsc() {
  isSuggestionsOpen.value = false;
  highlightedIndex.value = -1;
}

function handleInputEnter(e: KeyboardEvent) {
  if (e.isComposing) return;
  if (isSuggestionsOpen.value && highlightedIndex.value >= 0) {
    const selected = suggestionsComponentRef.value?.getSelectedItem();
    if (selected) {
      e.preventDefault();
      handleExecuteSuggestion(selected);
    }
  }
}

function handleExecuteSuggestion(item: SuggestionItem) {
  if (item.type === 'website') {
    handleSelectWebsite(item);
  } else if (item.type === 'category') {
    handleSelectCategory(item);
  } else if (item.type === 'history' || item.type === 'web') {
    handleSelectQuery(item.query);
  }
}

function handleSelectWebsite(site: MatchedSiteSuggestion) {
  if (searchInput.value.trim()) {
    searchHistory.value = addSearchHistoryItem(searchInput.value.trim());
  }
  isSuggestionsOpen.value = false;
  highlightedIndex.value = -1;
  openSearchUrl(site.url);
}

function handleSelectCategory(cat: MatchedCategorySuggestion) {
  navStore.activeCategoryId = cat.id;
  isSuggestionsOpen.value = false;
  highlightedIndex.value = -1;
}

function handleSelectQuery(q: string) {
  searchInput.value = q;
  searchHistory.value = addSearchHistoryItem(q);
  isSuggestionsOpen.value = false;
  highlightedIndex.value = -1;
  if (currentEngine.value.id === 'local') {
    navStore.searchQuery = q;
  } else {
    openSearchUrl(`${currentEngine.value.url}${encodeURIComponent(q)}`);
  }
}

function handleFillQuery(q: string) {
  searchInput.value = q;
  handleInput();
  searchInputRef.value?.focus();
}

function handleDeleteHistory(q: string) {
  searchHistory.value = removeSearchHistoryItem(q);
}

function handleClearHistory() {
  clearSearchHistory();
  searchHistory.value = [];
}

const isUserMenuOpen = ref(false);
const userMenuRef = ref<HTMLElement | null>(null);

async function handleSignOut() {
  isUserMenuOpen.value = false;
  await authStore.signOut();
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as Node;
  if (userMenuRef.value && !userMenuRef.value.contains(target)) {
    isUserMenuOpen.value = false;
  }
  if (engineMenuRef.value && !engineMenuRef.value.contains(target)) {
    isEngineMenuOpen.value = false;
  }
  if (searchBoxRef.value && !searchBoxRef.value.contains(target)) {
    isSuggestionsOpen.value = false;
    highlightedIndex.value = -1;
  }
}

onMounted(() => {
  window.addEventListener('click', handleClickOutside);
});

onUnmounted(() => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  window.removeEventListener('click', handleClickOutside);
});
</script>
