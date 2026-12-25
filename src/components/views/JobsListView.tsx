import React, { useState, useMemo, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Post, Category, AdSlotConfig } from '../../types';
import { JobCard } from '../cards/JobCard';
import { AdSlot } from '../common/AdSlot';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { SEOHead } from '../common/SEOHead';
import { findAdSlot } from '../../utils/adSlots';
import {
  DEFAULT_BASE_URL,
  normalizeCanonicalUrl,
  normalizeCategorySlug,
  doesPostMatchCategory
} from '../../utils/sitemapGenerator';
import {
  getDeadlineInfo,
  isCentralGovtPost,
  isMpGovtPost
} from '../../utils/deadlineStatus';
import {
  QUALIFICATION_BUCKETS,
  doesPostMatchQualification
} from '../../utils/qualificationClassifier';
import { scorePostSearchMatch } from '../../utils/searchPosts';
import { comparePostsNewestFirst, comparePostsOldestFirst } from '../../utils/postOrdering';
import {
  trackCategoryClick,
  trackSiteSearch,
  trackSearchSubmit,
  trackFilterClick
} from '../../utils/analytics';
import {
  RotateCcw,
  ArrowUpDown,
  Search,
  Building2,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Tag as TagIcon,
  ArrowRight,
  X
} from 'lucide-react';

interface Props {
  posts: Post[];
  categories: Category[];
  adSlots: AdSlotConfig[];
  initialCategorySlug?: string;
  initialPostType?: string;
  initialTag?: string;
  initialScope?: 'all' | 'mp' | 'central';
  pageTitle?: string;
  pageSubtitle?: string;
  canonicalPath?: string;
  noindex?: boolean;
  onNavigate: (route: string) => void;
  onSelectPost: (slug: string) => void;
}

const ITEMS_PER_PAGE = 12;

export const JobsListView: React.FC<Props> = ({
  posts,
  categories,
  adSlots,
  initialCategorySlug,
  initialPostType,
  initialTag,
  initialScope = 'all',
  pageTitle = 'मध्य प्रदेश सरकारी नौकरियां एवं परीक्षा अपडेट',
  pageSubtitle,
  canonicalPath,
  noindex = false,
  onNavigate,
  onSelectPost
}) => {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const urlParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const normalizedInitialCategory = initialCategorySlug
    ? normalizeCategorySlug(initialCategorySlug) || 'all'
    : 'all';

  const [selectedCategory, setSelectedCategory] = useState<string>(normalizedInitialCategory);
  const [selectedType, setSelectedType] = useState<string>(initialPostType || 'all');
  const [selectedScope, setSelectedScope] = useState<'all' | 'mp' | 'central'>(initialScope);
  const [selectedQualification, setSelectedQualification] = useState<string>(
    urlParams.get('qualification') || 'all'
  );
  const [selectedStatus, setSelectedStatus] = useState<string>(urlParams.get('status') || 'all');
  const [selectedDeadline, setSelectedDeadline] = useState<string>(urlParams.get('deadline') || 'all');
  const [selectedTag, setSelectedTag] = useState<string>(initialTag || 'all');
  const [searchInput, setSearchInput] = useState<string>(urlParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState<string>(urlParams.get('q') || '');
  const [sortBy, setSortBy] = useState<'latest' | 'oldest' | 'closing_soon' | 'most_viewed'>(() => {
    const paramSort = urlParams.get('sort');
    if (paramSort === 'closing_soon' || paramSort === 'oldest' || paramSort === 'most_viewed') {
      return paramSort;
    }
    return 'latest';
  });
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isFiltersOpen, setIsFiltersOpen] = useState<boolean>(false);
  const [pyqExamFilter, setPyqExamFilter] = useState<string>('all');
  const [pyqYearFilter, setPyqYearFilter] = useState<string>('all');

  // Sync state when route props or URL query params change
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setSelectedCategory(
      initialCategorySlug ? normalizeCategorySlug(initialCategorySlug) || 'all' : 'all'
    );
    setSelectedType(initialPostType || 'all');
    setSelectedTag(initialTag || 'all');
    setSelectedScope(initialScope);
    setSelectedQualification(params.get('qualification') || 'all');
    setSelectedStatus(params.get('status') || 'all');
    setSelectedDeadline(params.get('deadline') || 'all');
    const q = params.get('q') || '';
    setSearchInput(q);
    setDebouncedSearch(q);
    const paramSort = params.get('sort');
    if (paramSort === 'closing_soon' || paramSort === 'oldest' || paramSort === 'most_viewed') {
      setSortBy(paramSort);
    } else {
      setSortBy('latest');
    }
    setPyqExamFilter('all');
    setPyqYearFilter('all');
    setCurrentPage(1);
  }, [initialCategorySlug, initialPostType, initialTag, initialScope, location.search]);

  // Debounce search text cleanly (220ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setCurrentPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Deduplicated canonical categories (sorted deterministically by order)
  const canonicalCategories = useMemo(() => {
    const map = new Map<string, Category>();
    const sortedInput = [...categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    for (const c of sortedInput) {
      if (!c || c.active === false) continue;
      const slug = normalizeCategorySlug(c.slug || c.id);
      if (!slug) continue;
      if (!map.has(slug)) {
        map.set(slug, { ...c, slug });
      }
    }
    return Array.from(map.values());
  }, [categories]);

  const activeCategoryObj = useMemo(() => {
    if (!selectedCategory || selectedCategory === 'all') return null;
    const normSelected = normalizeCategorySlug(selectedCategory);
    if (!normSelected) return null;
    return (
      canonicalCategories.find(
        c =>
          c.slug === normSelected ||
          normalizeCategorySlug(c.id) === normSelected ||
          c.id === selectedCategory
      ) || null
    );
  }, [canonicalCategories, selectedCategory]);

  // Map vertical categories to their matching postType so selecting a category never conflicts with a route default type
  const VERTICAL_CATEGORY_TO_TYPE: Record<string, string> = {
    'admit-card': 'admit_card',
    results: 'result',
    'answer-key': 'answer_key',
    syllabus: 'syllabus',
    'previous-papers': 'previous_paper',
    'sarkari-yojana': 'scheme'
  };

  // Filter posts accurately
  const filteredPosts = useMemo(() => {
    return posts.filter(post => {
      // Scope filter (MP vs Central)
      if (selectedScope === 'mp' && !isMpGovtPost(post)) return false;
      if (selectedScope === 'central' && !isCentralGovtPost(post)) return false;

      // Category filter
      if (selectedCategory !== 'all') {
        if (!doesPostMatchCategory(post, activeCategoryObj, selectedCategory)) return false;
      }

      // Post Type filter
      if (selectedType !== 'all') {
        if (selectedType === 'admit_card') {
          if (!doesPostMatchCategory(post, null, 'admit-card')) return false;
        } else if (selectedType === 'result') {
          if (!doesPostMatchCategory(post, null, 'results')) return false;
        } else if (selectedType === 'answer_key') {
          if (!doesPostMatchCategory(post, null, 'answer-key')) return false;
        } else if (post.postType !== selectedType) {
          return false;
        }
      }

      // Qualification filter
      if (selectedQualification !== 'all') {
        if (!doesPostMatchQualification(post, selectedQualification)) return false;
      }

      // Application Status & Deadline filter (Asia/Kolkata)
      if (selectedStatus !== 'all' || selectedDeadline !== 'all') {
        if (post.postType === 'syllabus') return false;
        const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
        if (selectedStatus === 'active' && !['active', 'closing_soon', 'last_day'].includes(deadline.status)) {
          return false;
        }
        if (selectedStatus === 'closing_soon' && !['closing_soon', 'last_day'].includes(deadline.status)) {
          return false;
        }
        if (selectedStatus === 'upcoming' && deadline.status !== 'upcoming') {
          return false;
        }
        if (selectedStatus === 'closed' && deadline.status !== 'closed') {
          return false;
        }

        if (selectedDeadline === '7days' && (deadline.daysLeft === null || deadline.daysLeft < 0 || deadline.daysLeft > 7)) {
          return false;
        }
        if (selectedDeadline === '15days' && (deadline.daysLeft === null || deadline.daysLeft < 0 || deadline.daysLeft > 15)) {
          return false;
        }
      }

      // Tag filter
      if (selectedTag && selectedTag !== 'all') {
        const normTag = selectedTag.toLowerCase().trim();
        const tagMatches = post.tags?.some(t => t.toLowerCase().trim() === normTag);
        if (!tagMatches) return false;
      }

      // PYQ library quick filters (exam group + extracted year)
      if (selectedCategory === 'previous-papers') {
        const hay = `${post.slug || ''} ${post.title || ''} ${post.titleHindi || ''} ${post.organization || ''}`.toLowerCase();
        if (pyqExamFilter !== 'all') {
          if (pyqExamFilter === 'mppsc' && !/mppsc/.test(hay)) return false;
          if (pyqExamFilter === 'mpesb' && !/mpesb|vyapam|group[\s-]*[2345]/.test(hay)) return false;
          if (pyqExamFilter === 'mp-police' && !/mp[\s-]*police|constable|subedar|पुलिस/.test(hay)) return false;
          if (pyqExamFilter === 'mptet' && !/mptet|varg[\s-]*[123]|शिक्षक/.test(hay)) return false;
          if (pyqExamFilter === 'ctet' && !/ctet|ugc[\s-]*net/.test(hay)) return false;
          if (pyqExamFilter === 'patwari' && !/patwari|पटवारी/.test(hay)) return false;
          if (pyqExamFilter === 'ssc' && !/\bssc\b/.test(hay)) return false;
          if (pyqExamFilter === 'railway' && !/\brrb\b|railway|ntpc|alp/.test(hay)) return false;
          if (pyqExamFilter === 'banking' && !/\bibps\b|\bsbi\b|\brbi\b|bank/.test(hay)) return false;
          if (pyqExamFilter === 'upsc' && !/\bupsc\b|nda|cds|cse/.test(hay)) return false;
        }
        if (pyqYearFilter !== 'all') {
          if (!hay.includes(pyqYearFilter)) return false;
        }
      }

      // Relevance-aware keyword search (exact/word-boundary matching prevents false hits like "NDA" -> "Calendar")
      if (debouncedSearch.trim() !== '') {
        if (scorePostSearchMatch(post, debouncedSearch) <= 0) return false;
      }

      return true;
    });
  }, [
    posts,
    selectedScope,
    selectedCategory,
    selectedType,
    selectedQualification,
    selectedStatus,
    selectedDeadline,
    selectedTag,
    pyqExamFilter,
    pyqYearFilter,
    debouncedSearch,
    activeCategoryObj
  ]);

  // Debounced GA4 search tracking
  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      trackSiteSearch(trimmed, 'jobs_filter', filteredPosts.length, selectedType);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [debouncedSearch, filteredPosts.length, selectedType]);

  // Sort posts accurately using relevance ranking (when searching) + deterministic IST ordering
  const sortedPosts = useMemo(() => {
    const list = [...filteredPosts];
    const activeQuery = debouncedSearch.trim();
    if (sortBy === 'latest') {
      if (activeQuery) {
        list.sort((a, b) => {
          const scoreDiff = scorePostSearchMatch(b, activeQuery) - scorePostSearchMatch(a, activeQuery);
          if (scoreDiff !== 0) return scoreDiff;
          return comparePostsNewestFirst(a, b);
        });
      } else {
        list.sort(comparePostsNewestFirst);
      }
    } else if (sortBy === 'oldest') {
      list.sort(comparePostsOldestFirst);
    } else if (sortBy === 'most_viewed') {
      list.sort((a, b) => ((b.viewCount || 0) - (a.viewCount || 0)) || comparePostsNewestFirst(a, b));
    } else if (sortBy === 'closing_soon') {
      const score = (post: Post) => {
        if (post.postType === 'syllabus') return 99999;
        const { daysLeft } = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
        if (daysLeft === null) return 99999;
        return daysLeft >= 0 ? daysLeft : 100000 + Math.abs(daysLeft);
      };
      list.sort((a, b) => (score(a) - score(b)) || comparePostsNewestFirst(a, b));
    }
    return list;
  }, [filteredPosts, sortBy, debouncedSearch]);

  const totalPages = Math.ceil(sortedPosts.length / ITEMS_PER_PAGE) || 1;
  const paginatedPosts = sortedPosts.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  // Count user-applied filters (excluding the route's own default filter)
  const dropdownFiltersActiveCount = [
    selectedScope !== initialScope,
    selectedCategory !== normalizedInitialCategory,
    selectedType !== (initialPostType || 'all'),
    selectedQualification !== 'all',
    selectedStatus !== 'all',
    selectedDeadline !== 'all'
  ].filter(Boolean).length;

  const activeFiltersCount = [
    selectedScope !== 'all',
    selectedCategory !== 'all',
    selectedType !== 'all',
    selectedQualification !== 'all',
    selectedStatus !== 'all',
    selectedDeadline !== 'all',
    selectedTag !== 'all',
    debouncedSearch.trim() !== '',
    searchInput.trim() !== ''
  ].filter(Boolean).length;

  const clearUrlQueryParams = () => {
    if (location.search) {
      routerNavigate(location.pathname, { replace: true });
    }
  };

  const resetFilters = () => {
    trackFilterClick('reset', 'default', 'रीसेट', 'jobs_filter');
    setSelectedCategory(normalizedInitialCategory);
    setSelectedType(initialPostType || 'all');
    setSelectedScope(initialScope);
    setSelectedQualification('all');
    setSelectedStatus('all');
    setSelectedDeadline('all');
    setSelectedTag(initialTag || 'all');
    setSearchInput('');
    setDebouncedSearch('');
    setSortBy('latest');
    setCurrentPage(1);
    clearUrlQueryParams();
  };

  const resetAllFilters = () => {
    trackFilterClick('reset', 'all', 'सभी फ़िल्टर हटाएं', 'jobs_filter');
    setSelectedCategory('all');
    setSelectedType('all');
    setSelectedScope('all');
    setSelectedQualification('all');
    setSelectedStatus('all');
    setSelectedDeadline('all');
    setSelectedTag('all');
    setSearchInput('');
    setDebouncedSearch('');
    setSortBy('latest');
    setCurrentPage(1);
    clearUrlQueryParams();
  };

  const getAd = (key: string) => findAdSlot(adSlots, key);

  const activeCategoryCanonicalSlug = activeCategoryObj
    ? normalizeCategorySlug(activeCategoryObj.slug)
    : initialCategorySlug
      ? normalizeCategorySlug(initialCategorySlug)
      : '';

  const rawCanonical = canonicalPath
    ? `${DEFAULT_BASE_URL}/${canonicalPath.replace(/^\/+/, '')}`
    : `${DEFAULT_BASE_URL}/${
        activeCategoryCanonicalSlug
          ? `category/${activeCategoryCanonicalSlug}`
          : initialPostType
            ? initialPostType === 'job'
              ? 'jobs'
              : initialPostType === 'admit_card'
                ? 'admit-cards'
                : initialPostType === 'result'
                  ? 'results'
                  : initialPostType === 'answer_key'
                    ? 'answer-keys'
                    : initialPostType === 'admission'
                      ? 'admissions'
                      : initialPostType
            : 'jobs'
      }`;

  const computedCanonical = normalizeCanonicalUrl(rawCanonical);

  const formatCatLabel = (hi?: string, en?: string) => {
    const cleanHi = (hi || '').trim();
    const cleanEn = (en || '').trim();
    if (!cleanHi) return cleanEn;
    if (!cleanEn || cleanHi.toLowerCase().includes(cleanEn.toLowerCase()) || /\([^)]+\)/.test(cleanHi)) {
      return cleanHi;
    }
    return `${cleanHi} (${cleanEn})`;
  };

  const activeCategoryLabel = activeCategoryObj
    ? formatCatLabel(activeCategoryObj.nameHindi, activeCategoryObj.nameEnglish || activeCategoryCanonicalSlug)
    : '';

  const isSearchPage = canonicalPath === 'search';
  const isMpesbHub = activeCategoryCanonicalSlug === 'mpesb';
  const isPyqHub = activeCategoryCanonicalSlug === 'previous-papers';

  const availablePyqYears = useMemo(() => {
    if (!isPyqHub) return [] as string[];
    const years = new Set<string>();
    for (const p of posts) {
      if (p.postType !== 'previous_paper') continue;
      const text = `${p.title || ''} ${p.titleHindi || ''} ${p.slug || ''}`;
      const matches = text.match(/\b(201[5-9]|202[0-7])\b/g);
      if (matches) matches.forEach(y => years.add(y));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [isPyqHub, posts]);

  const effectiveHeading = isMpesbHub
    ? 'MP Vyapam (MPESB) 2027 — भर्ती, परीक्षा कैलेंडर, एडमिट कार्ड एवं पुराने पेपर'
    : activeCategoryObj
      ? activeCategoryObj.nameHindi
      : isSearchPage
        ? debouncedSearch.trim()
          ? `खोज परिणाम: "${debouncedSearch.trim()}"`
          : 'समस्त सरकारी नौकरियां एवं खोज'
        : pageTitle;

  const seoTitle = isMpesbHub
    ? 'MP Vyapam (MPESB) 2027 — Latest Vacancy, Admit Card, Results & Old Papers'
    : isPyqHub
      ? 'पिछले वर्ष के प्रश्न पत्र (Previous Year Papers) — MPPSC, MPESB, MP Police, CTET, SSC'
      : activeCategoryObj
        ? `${activeCategoryLabel} भर्ती एवं परीक्षा अपडेट`
        : effectiveHeading;

  const seoDescription = isMpesbHub
    ? 'MP Vyapam (MPESB) 2027 की नवीनतम भर्ती, परीक्षा कैलेंडर 2027, एडमिट कार्ड, परीक्षा परिणाम, उत्तर कुंजी और पुराने प्रश्न पत्र। स्वतंत्र शैक्षणिक सूचना पोर्टल।'
    : isPyqHub
      ? 'MPPSC, MPESB (व्यापम), MP Police, MPTET, CTET, SSC, Railway, Banking और UPSC के पिछले वर्ष के प्रश्न पत्र एवं परीक्षा पैटर्न एक ही स्थान पर।'
      : activeCategoryObj
        ? `${activeCategoryObj.description || activeCategoryObj.nameHindi}। ${activeCategoryLabel} की नवीनतम भर्ती विज्ञप्ति, ऑनलाइन आवेदन, पात्रता, एडमिट कार्ड और परिणाम।`
        : `${effectiveHeading} - मध्य प्रदेश एवं केंद्र सरकार की भर्ती, प्रवेश पत्र, रिजल्ट व उत्तर कुंजी सूची।`;

  const isCategoriesHub = canonicalPath === 'categories';
  const resultCountLabel = `${filteredPosts.length} ${filteredPosts.length === 1 ? 'result' : 'results'}`;

  // Automatically set noindex on empty category/hub listing pages until they have at least one matching post
  const baseListingPostCount = useMemo(() => {
    return posts.filter(post => {
      if (selectedScope === 'mp' && !isMpGovtPost(post)) return false;
      if (selectedScope === 'central' && !isCentralGovtPost(post)) return false;
      if (selectedCategory !== 'all') {
        if (!doesPostMatchCategory(post, activeCategoryObj, selectedCategory)) return false;
      }
      if (selectedType !== 'all') {
        if (selectedType === 'admit_card') {
          if (!doesPostMatchCategory(post, null, 'admit-card')) return false;
        } else if (selectedType === 'result') {
          if (!doesPostMatchCategory(post, null, 'results')) return false;
        } else if (selectedType === 'answer_key') {
          if (!doesPostMatchCategory(post, null, 'answer-key')) return false;
        } else if (post.postType !== selectedType) {
          return false;
        }
      }
      if (selectedTag && selectedTag !== 'all') {
        const normTag = selectedTag.toLowerCase().trim();
        const tagMatches = post.tags?.some(t => t.toLowerCase().trim() === normTag);
        if (!tagMatches) return false;
      }
      return true;
    }).length;
  }, [posts, selectedScope, selectedCategory, activeCategoryObj, selectedType, selectedTag]);

  const isCategoryOrHubListing =
    !isCategoriesHub &&
    (selectedCategory !== 'all' ||
      selectedType !== 'all' ||
      selectedTag !== 'all' ||
      ['results', 'admit-cards', 'answer-keys', 'admissions', 'mp-jobs', 'central-jobs'].includes(
        canonicalPath || ''
      ));

  const effectiveNoindex = noindex || (isCategoryOrHubListing && baseListingPostCount === 0);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 space-y-5">
      {/* Dynamic SEO Meta */}
      <SEOHead
        title={seoTitle}
        description={seoDescription}
        canonicalUrl={computedCanonical}
        noindex={effectiveNoindex}
        ogType="website"
        breadcrumbs={
          activeCategoryObj
            ? [
                { name: 'होम', item: `${DEFAULT_BASE_URL}/` },
                { name: 'श्रेणियां', item: `${DEFAULT_BASE_URL}/categories` },
                {
                  name: activeCategoryObj.nameHindi,
                  item: `${DEFAULT_BASE_URL}/category/${activeCategoryCanonicalSlug}`
                }
              ]
            : [
                { name: 'होम', item: `${DEFAULT_BASE_URL}/` },
                { name: effectiveHeading, item: computedCanonical }
              ]
        }
      />

      {/* Breadcrumbs */}
      <Breadcrumbs
        items={
          activeCategoryObj
            ? [
                { label: 'श्रेणियां', href: 'categories' },
                { label: activeCategoryObj.nameHindi }
              ]
            : [{ label: effectiveHeading }]
        }
        onNavigate={onNavigate}
      />

      {/* Page Header with Result Count Directly Next to Heading */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-[26px] sm:text-[32px] font-extrabold text-[#0f2b5b] leading-tight">
            {effectiveHeading}
          </h1>
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#0f2b5b] text-white text-xs sm:text-[13px] font-bold tabular-nums whitespace-nowrap">
            {resultCountLabel}
          </span>
        </div>
        <p className="text-sm text-slate-600 max-w-[70ch]">
          {isMpesbHub
            ? 'MP Vyapam (MPESB) 2027 की नवीनतम भर्ती सूचनाएं, परीक्षा कैलेंडर 2027, प्रवेश पत्र, परिणाम, उत्तर कुंजी एवं पुराने प्रश्न पत्र एक ही स्थान पर।'
            : pageSubtitle ||
              activeCategoryObj?.description ||
              'मध्य प्रदेश एवं केंद्र सरकार के विभागों की नवीनतम भर्तियों, एडमिट कार्ड और परीक्षा परिणामों की सूची।'}
        </p>

        {isMpesbHub && (
          <div className="pt-2 space-y-2">
            <div className="flex flex-wrap gap-2">
              <a
                href="/category/exam-calendar"
                onClick={(e) => { e.preventDefault(); onNavigate('category/exam-calendar'); }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0f2b5b] text-[#0f2b5b] hover:text-white text-xs font-bold border border-slate-200 transition-colors"
              >
                MPESB परीक्षा कैलेंडर 2027
              </a>
              <a
                href="/category/previous-papers"
                onClick={(e) => { e.preventDefault(); onNavigate('category/previous-papers'); }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0f2b5b] text-[#0f2b5b] hover:text-white text-xs font-bold border border-slate-200 transition-colors"
              >
                पुराने प्रश्न पत्र (Old Papers)
              </a>
              <a
                href="/admit-cards"
                onClick={(e) => { e.preventDefault(); onNavigate('admit-cards'); }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0f2b5b] text-[#0f2b5b] hover:text-white text-xs font-bold border border-slate-200 transition-colors"
              >
                एडमिट कार्ड
              </a>
              <a
                href="/results"
                onClick={(e) => { e.preventDefault(); onNavigate('results'); }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0f2b5b] text-[#0f2b5b] hover:text-white text-xs font-bold border border-slate-200 transition-colors"
              >
                परीक्षा परिणाम
              </a>
            </div>
            <p className="text-xs text-slate-600">
              नोट: mpexamupdates.in किसी सरकारी विभाग या MPESB की आधिकारिक वेबसाइट नहीं है। मूल नियमपुस्तिका हेतु आधिकारिक पोर्टल{' '}
              <a href="https://esb.mp.gov.in" target="_blank" rel="noopener noreferrer" className="text-[#0f2b5b] font-semibold underline">
                esb.mp.gov.in
              </a>{' '}
              देखें।
            </p>
          </div>
        )}

        {isPyqHub && (
          <div className="pt-2 space-y-2.5 border-t border-slate-100 mt-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: 'सभी परीक्षाएं' },
                { key: 'mppsc', label: 'MPPSC' },
                { key: 'mpesb', label: 'MPESB / व्यापम' },
                { key: 'mp-police', label: 'MP Police' },
                { key: 'mptet', label: 'MPTET' },
                { key: 'patwari', label: 'MP Patwari' },
                { key: 'ctet', label: 'CTET / NET' },
                { key: 'ssc', label: 'SSC' },
                { key: 'railway', label: 'Railway (RRB)' },
                { key: 'banking', label: 'Banking' },
                { key: 'upsc', label: 'UPSC' }
              ].map((exam) => (
                <button
                  key={exam.key}
                  type="button"
                  onClick={() => {
                    setPyqExamFilter(exam.key);
                    setCurrentPage(1);
                    trackFilterClick('department', exam.key, exam.label, 'jobs_filter');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    pyqExamFilter === exam.key
                      ? 'bg-[#0f2b5b] text-white'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
                  }`}
                >
                  {exam.label}
                </button>
              ))}
              {availablePyqYears.length > 0 && (
                <select
                  aria-label="Filter previous year papers by year"
                  value={pyqYearFilter}
                  onChange={(e) => {
                    setPyqYearFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="ml-auto px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800"
                >
                  <option value="all">सभी वर्ष</option>
                  {availablePyqYears.map(yr => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              )}
            </div>
            <p className="text-xs text-slate-600">
              यह लाइब्रेरी अभ्यर्थियों के अभ्यास हेतु परीक्षा पैटर्न, पाठ्यक्रम और पिछले वर्ष के प्रश्न पत्रों का संकलित संदर्भ प्रदान करती है।
            </p>
          </div>
        )}
      </div>

      {/* Dedicated Categories Hub Directory Grid on /categories */}
      {isCategoriesHub && canonicalCategories.length > 0 && (
        <section aria-label="All Recruitment Categories Directory" className="space-y-3">
          <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
            <span>प्रमुख भर्ती बोर्ड एवं श्रेणियां</span>
            <span className="text-[13px] sm:text-sm font-medium text-slate-600">Browse by Category</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {canonicalCategories.map((cat) => {
              const routePath =
                cat.slug === 'admit-card'
                  ? 'admit-cards'
                  : cat.slug === 'results'
                    ? 'results'
                    : cat.slug === 'answer-key'
                      ? 'answer-keys'
                      : `category/${cat.slug}`;
              return (
                <a
                  key={cat.slug}
                  href={`/${routePath}`}
                  onClick={(e) => {
                    e.preventDefault();
                    trackCategoryClick(cat.slug, cat.nameHindi || cat.nameEnglish, 'categories_hub');
                    onNavigate(routePath);
                  }}
                  className="bg-white p-4 rounded-xl border border-slate-200 hover:border-[#0f2b5b] hover:shadow-2xs transition-all flex flex-col justify-between group"
                >
                  <div>
                    <h3 className="font-bold text-base text-[#0f2b5b] group-hover:underline">
                      {formatCatLabel(cat.nameHindi, cat.nameEnglish)}
                    </h3>
                    <p className="text-[13px] text-slate-600 mt-1 line-clamp-2">
                      {cat.description ||
                        `${cat.nameHindi} से जुड़ी नवीनतम सरकारी नौकरियां, एडमिट कार्ड और परिणाम।`}
                    </p>
                  </div>
                  <span className="text-[13px] font-bold text-[#0f2b5b] mt-3 inline-flex items-center gap-1 underline decoration-slate-300 group-hover:decoration-[#0f2b5b]">
                    <span>अपडेट्स देखें</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Top Banner Ad */}
      <AdSlot slot={getAd('header_ad')} />

      {/* Horizontal Toolbar + Collapsible Filters Panel Above Results */}
      <section aria-label="Filter and Sort Controls" className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Top Horizontal Bar */}
        <div className="p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Quick Inline Search + Filters Toggle */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="filter-keyword"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const trimmed = searchInput.trim();
                    setDebouncedSearch(trimmed);
                    setCurrentPage(1);
                    if (isSearchPage) {
                      routerNavigate(
                        trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search',
                        { replace: true }
                      );
                    }
                    if (trimmed) {
                      trackSearchSubmit(trimmed, 'jobs_filter', filteredPosts.length, selectedType);
                      trackSiteSearch(trimmed, 'jobs_filter', filteredPosts.length, selectedType);
                    }
                  }
                }}
                placeholder="पद, विभाग, परीक्षा या योग्यता खोजें..."
                aria-label="Filter results by keyword"
                className="w-full text-sm pl-9 pr-9 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0f2b5b] focus:outline-hidden"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setCurrentPage(1);
                    if (new URLSearchParams(location.search).has('q')) {
                      const nextParams = new URLSearchParams(location.search);
                      nextParams.delete('q');
                      const qs = nextParams.toString();
                      routerNavigate(qs ? `${location.pathname}?${qs}` : location.pathname, {
                        replace: true
                      });
                    }
                  }}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsFiltersOpen(prev => !prev)}
              aria-expanded={isFiltersOpen}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                isFiltersOpen || dropdownFiltersActiveCount > 0
                  ? 'bg-[#0f2b5b] text-white border-[#0f2b5b] hover:bg-[#163a75]'
                  : 'bg-white text-[#0f2b5b] border-slate-300 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span>फ़िल्टर (Filters)</span>
              {dropdownFiltersActiveCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#15803d] text-white text-xs font-bold tabular-nums">
                  {dropdownFiltersActiveCount}
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 transition-transform ${isFiltersOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Sort Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-700 mr-0.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#0f2b5b]" aria-hidden="true" />
              <span>क्रम:</span>
            </span>
            {[
              { id: 'latest' as const, label: 'नवीनतम' },
              { id: 'closing_soon' as const, label: 'अंतिम तिथि' },
              { id: 'most_viewed' as const, label: 'लोकप्रिय' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSortBy(opt.id);
                  trackFilterClick('sort', opt.id, opt.label, 'jobs_filter');
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  sortBy === opt.id
                    ? 'bg-[#0f2b5b] text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] px-3 py-2 rounded-lg text-[13px] font-semibold text-[#0f2b5b] bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>रीसेट</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Horizontal Filter Grid */}
        {isFiltersOpen && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Scope */}
              <div>
                <label htmlFor="filter-scope" className="text-xs font-bold text-slate-700 block mb-1">
                  क्षेत्र (Scope)
                </label>
                <select
                  id="filter-scope"
                  value={selectedScope}
                  onChange={(e) => {
                    const val = e.target.value as 'all' | 'mp' | 'central';
                    const label = e.target.options[e.target.selectedIndex]?.text || val;
                    setSelectedScope(val);
                    setCurrentPage(1);
                    trackFilterClick('scope', val, label, 'jobs_filter');
                  }}
                  className="w-full text-sm px-2.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white focus:border-[#0f2b5b]"
                >
                  <option value="all">सभी (MP + Central)</option>
                  <option value="mp">मध्य प्रदेश (MP Govt)</option>
                  <option value="central">केंद्र सरकार (Central)</option>
                </select>
              </div>

              {/* Department / Category */}
              <div>
                <label htmlFor="filter-category" className="text-xs font-bold text-slate-700 block mb-1">
                  विभाग / श्रेणी
                </label>
                <select
                  id="filter-category"
                  value={
                    activeCategoryObj
                      ? activeCategoryObj.slug
                      : selectedCategory === 'all' && selectedType === 'admit_card'
                        ? 'admit-card'
                        : selectedCategory === 'all' && selectedType === 'result'
                          ? 'results'
                          : selectedCategory === 'all' && selectedType === 'answer_key'
                            ? 'answer-key'
                            : 'all'
                  }
                  onChange={(e) => {
                    const rawVal = e.target.value;
                    const val = rawVal === 'all' ? 'all' : normalizeCategorySlug(rawVal);
                    const matched = canonicalCategories.find(c => c.slug === val);
                    const label = matched?.nameHindi || e.target.options[e.target.selectedIndex]?.text || val;
                    setSelectedCategory(val);
                    if (val === 'all') {
                      setSelectedType(initialPostType || 'all');
                      setSelectedScope(initialScope);
                    } else if (VERTICAL_CATEGORY_TO_TYPE[val]) {
                      setSelectedType(VERTICAL_CATEGORY_TO_TYPE[val]);
                      setSelectedScope('all');
                    } else {
                      // Department / scope / calendar category: clear conflicting route type & scope so all matching posts display
                      setSelectedType('all');
                      setSelectedScope('all');
                    }
                    setCurrentPage(1);
                    trackFilterClick('category', val, label, 'jobs_filter');
                    if (val !== 'all') {
                      trackCategoryClick(val, matched?.nameHindi || val, 'sidebar_filter');
                    }

                    // Update browser URL to reflect selected category so it stays shareable/bookmarkable
                    const targetBasePath =
                      val === 'all'
                        ? canonicalPath === 'categories' || canonicalPath === 'search'
                          ? `/${canonicalPath}`
                          : '/jobs'
                        : val === 'admit-card'
                          ? '/admit-cards'
                          : val === 'results'
                            ? '/results'
                            : val === 'answer-key'
                              ? '/answer-keys'
                              : `/category/${val}`;

                    const targetUrl = `${targetBasePath}${location.search || ''}`;
                    const currentUrl = `${location.pathname}${location.search || ''}`;
                    if (targetUrl !== currentUrl) {
                      routerNavigate(targetUrl);
                    }
                  }}
                  className="w-full text-sm px-2.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white focus:border-[#0f2b5b]"
                >
                  <option value="all">सभी श्रेणियां</option>
                  {canonicalCategories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.nameHindi}
                    </option>
                  ))}
                </select>
              </div>

              {/* Post Type */}
              <div>
                <label htmlFor="filter-type" className="text-xs font-bold text-slate-700 block mb-1">
                  अपडेट प्रकार
                </label>
                <select
                  id="filter-type"
                  value={selectedType}
                  onChange={(e) => {
                    const val = e.target.value;
                    const label = e.target.options[e.target.selectedIndex]?.text || val;
                    setSelectedType(val);
                    if (selectedCategory !== 'all' && VERTICAL_CATEGORY_TO_TYPE[selectedCategory] && VERTICAL_CATEGORY_TO_TYPE[selectedCategory] !== val) {
                      setSelectedCategory('all');
                    }
                    setCurrentPage(1);
                    trackFilterClick('post_type', val, label, 'jobs_filter');
                  }}
                  className="w-full text-sm px-2.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white focus:border-[#0f2b5b]"
                >
                  <option value="all">सभी प्रकार</option>
                  <option value="job">सरकारी नौकरी</option>
                  <option value="admit_card">एडमिट कार्ड</option>
                  <option value="result">परीक्षा परिणाम</option>
                  <option value="answer_key">उत्तर कुंजी</option>
                  <option value="syllabus">पाठ्यक्रम</option>
                  <option value="admission">प्रवेश सूचना</option>
                  <option value="previous_paper">पिछले वर्ष के पेपर</option>
                  <option value="scheme">सरकारी योजना</option>
                </select>
              </div>

              {/* Qualification */}
              <div>
                <label htmlFor="filter-qualification" className="text-xs font-bold text-slate-700 block mb-1">
                  योग्यता
                </label>
                <select
                  id="filter-qualification"
                  value={selectedQualification}
                  onChange={(e) => {
                    const val = e.target.value;
                    const label = e.target.options[e.target.selectedIndex]?.text || val;
                    setSelectedQualification(val);
                    setCurrentPage(1);
                    trackFilterClick('qualification', val, label, 'jobs_filter');
                  }}
                  className="w-full text-sm px-2.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white focus:border-[#0f2b5b]"
                >
                  <option value="all">सभी योग्यताएं</option>
                  {QUALIFICATION_BUCKETS.map((q) => (
                    <option key={q.key} value={q.key}>
                      {q.labelHindi}
                    </option>
                  ))}
                </select>
              </div>

              {/* Application Status */}
              <div>
                <label htmlFor="filter-status" className="text-xs font-bold text-slate-700 block mb-1">
                  आवेदन स्थिति
                </label>
                <select
                  id="filter-status"
                  value={selectedStatus}
                  onChange={(e) => {
                    const val = e.target.value;
                    const label = e.target.options[e.target.selectedIndex]?.text || val;
                    setSelectedStatus(val);
                    setCurrentPage(1);
                    trackFilterClick('status', val, label, 'jobs_filter');
                  }}
                  className="w-full text-sm px-2.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white focus:border-[#0f2b5b]"
                >
                  <option value="all">सभी स्थिति</option>
                  <option value="active">सक्रिय आवेदन</option>
                  <option value="closing_soon">अंतिम तिथि निकट</option>
                  <option value="upcoming">आगामी</option>
                  <option value="closed">आवेदन बंद</option>
                </select>
              </div>

              {/* Deadline Window */}
              <div>
                <label htmlFor="filter-deadline" className="text-xs font-bold text-slate-700 block mb-1">
                  अंतिम तिथि सीमा
                </label>
                <select
                  id="filter-deadline"
                  value={selectedDeadline}
                  onChange={(e) => {
                    const val = e.target.value;
                    const label = e.target.options[e.target.selectedIndex]?.text || val;
                    setSelectedDeadline(val);
                    setCurrentPage(1);
                    trackFilterClick('deadline', val, label, 'jobs_filter');
                  }}
                  className="w-full text-sm px-2.5 py-2 min-h-[44px] rounded-lg border border-slate-300 bg-white focus:border-[#0f2b5b]"
                >
                  <option value="all">सभी तिथियां</option>
                  <option value="7days">अगले 7 दिन</option>
                  <option value="15days">अगले 15 दिन</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
              <span className="text-[13px] font-semibold text-slate-700 tabular-nums">
                {filteredPosts.length} परिणाम उपलब्ध
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  सभी फ़िल्टर हटाएं
                </button>
                <button
                  type="button"
                  onClick={() => setIsFiltersOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg text-[13px] font-bold bg-[#0f2b5b] hover:bg-[#163a75] text-white cursor-pointer"
                >
                  परिणाम देखें
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Active Tag Banner */}
      {selectedTag !== 'all' && (
        <div className="bg-slate-100 border border-slate-300 rounded-xl p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TagIcon className="w-4 h-4 text-[#0f2b5b] shrink-0" aria-hidden="true" />
            <span className="text-sm font-bold text-[#0f2b5b]">
              टैग फ़िल्टर: #{selectedTag}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedTag('all')}
            className="min-h-[36px] px-3 py-1 bg-white hover:bg-slate-200 text-[#0f2b5b] border border-slate-300 rounded-lg text-xs font-bold cursor-pointer"
          >
            हटाएं ×
          </button>
        </div>
      )}

      {/* Full-Width Results Grid */}
      <main className="space-y-5">
        {paginatedPosts.length === 0 ? (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto" aria-hidden="true" />
              <h2 className="font-bold text-lg text-[#0f2b5b]">
                {activeCategoryObj
                  ? `${activeCategoryObj.nameHindi} में वर्तमान में कोई प्रत्यक्ष विज्ञप्ति नहीं है`
                  : 'चयनित फ़िल्टर के अनुसार कोई परिणाम नहीं मिला'}
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                नई अधिसूचना जारी होते ही यहाँ अपडेट किया जाएगा। आप सभी फ़िल्टर रीसेट करके अन्य उपलब्ध अपडेट देख सकते हैं।
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[44px] inline-flex items-center gap-1.5 bg-[#0f2b5b] hover:bg-[#163a75] text-white px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>सभी फ़िल्टर रीसेट करें</span>
                </button>
                <a
                  href="/jobs"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('jobs');
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 px-4 py-2 rounded-lg text-sm font-semibold"
                >
                  <span>सभी सरकारी नौकरियां</span>
                </a>
              </div>
            </div>

            {posts.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-[22px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                  <span>अन्य नवीनतम अपडेट</span>
                  <span className="text-[13px] font-medium text-slate-600">Latest Updates</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {posts.slice(0, 6).map((post) => (
                    <JobCard key={post.id} post={post} onSelect={onSelectPost} />
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedPosts.map((post, idx) => (
              <React.Fragment key={post.id}>
                <JobCard post={post} onSelect={onSelectPost} />
                {idx === 5 && (
                  <div className="md:col-span-2 lg:col-span-3">
                    <AdSlot slot={getAd('between_posts')} />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between shadow-2xs"
          >
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => {
                setCurrentPage(p => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>पिछला</span>
            </button>

            <span className="text-sm font-semibold text-slate-700 tabular-nums">
              पृष्ठ <strong>{currentPage}</strong> / {totalPages}
            </span>

            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => {
                setCurrentPage(p => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              <span>अगला</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </nav>
        )}
      </main>
    </div>
  );
};
