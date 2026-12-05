import React, { useState, useMemo, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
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
import { trackCategoryClick, trackSiteSearch } from '../../utils/analytics';
import {
  Filter,
  RotateCcw,
  ArrowUpDown,
  Search,
  Building2,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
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
  const urlParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategorySlug || 'all');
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
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState<boolean>(false);

  // Sync state when route props or URL query params change
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setSelectedCategory(initialCategorySlug || 'all');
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

  const activeCategoryObj = useMemo(() => {
    if (selectedCategory === 'all') return null;
    const normSelected = normalizeCategorySlug(selectedCategory);
    return (
      categories.find(
        c =>
          c.id === selectedCategory ||
          c.slug === selectedCategory ||
          normalizeCategorySlug(c.slug) === normSelected
      ) || null
    );
  }, [categories, selectedCategory]);

  // Deduplicated canonical categories
  const canonicalCategories = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      if (!c || c.active === false) continue;
      const slug = normalizeCategorySlug(c.slug);
      if (!slug) continue;
      if (!map.has(slug)) {
        map.set(slug, { ...c, slug });
      }
    }
    return Array.from(map.values());
  }, [categories]);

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

      // Full-text keyword search
      if (debouncedSearch.trim() !== '') {
        const term = debouncedSearch.trim().toLowerCase();
        const matches =
          (post.title || '').toLowerCase().includes(term) ||
          (post.titleHindi || '').toLowerCase().includes(term) ||
          (post.organization || '').toLowerCase().includes(term) ||
          (post.categoryName || '').toLowerCase().includes(term) ||
          (post.category || '').toLowerCase().includes(term) ||
          (post.qualification || '').toLowerCase().includes(term) ||
          (post.focusKeyword || '').toLowerCase().includes(term) ||
          (post.secondaryKeywords || '').toLowerCase().includes(term) ||
          Boolean(post.tags?.some(t => t.toLowerCase().includes(term)));
        if (!matches) return false;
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

  // Sort posts accurately using IST deadline engine
  const sortedPosts = useMemo(() => {
    const list = [...filteredPosts];
    if (sortBy === 'latest') {
      list.sort(
        (a, b) =>
          new Date(b.publishedAt || b.createdAt || 0).getTime() -
          new Date(a.publishedAt || a.createdAt || 0).getTime()
      );
    } else if (sortBy === 'oldest') {
      list.sort(
        (a, b) =>
          new Date(a.publishedAt || a.createdAt || 0).getTime() -
          new Date(b.publishedAt || b.createdAt || 0).getTime()
      );
    } else if (sortBy === 'most_viewed') {
      list.sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
    } else if (sortBy === 'closing_soon') {
      const score = (post: Post) => {
        const { daysLeft } = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
        if (daysLeft === null) return 99999;
        return daysLeft >= 0 ? daysLeft : 100000 + Math.abs(daysLeft);
      };
      list.sort((a, b) => score(a) - score(b));
    }
    return list;
  }, [filteredPosts, sortBy]);

  const totalPages = Math.ceil(sortedPosts.length / ITEMS_PER_PAGE) || 1;
  const paginatedPosts = sortedPosts.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const activeFiltersCount = [
    selectedScope !== 'all',
    selectedCategory !== 'all',
    selectedType !== 'all',
    selectedQualification !== 'all',
    selectedStatus !== 'all',
    selectedDeadline !== 'all',
    selectedTag !== 'all',
    debouncedSearch.trim() !== ''
  ].filter(Boolean).length;

  const resetFilters = () => {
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

  const seoTitle = activeCategoryObj
    ? `${activeCategoryLabel} भर्ती एवं परीक्षा अपडेट`
    : pageTitle;

  const seoDescription = activeCategoryObj
    ? `${activeCategoryObj.description || activeCategoryObj.nameHindi}। ${activeCategoryLabel} की नवीनतम भर्ती विज्ञप्ति, ऑनलाइन आवेदन, पात्रता, एडमिट कार्ड और परिणाम।`
    : `${pageTitle} - मध्य प्रदेश एवं केंद्र सरकार की भर्ती, प्रवेश पत्र, रिजल्ट व उत्तर कुंजी सूची।`;

  const isCategoriesHub = canonicalPath === 'categories';
  const isUnfilteredEmptyHub =
    !isCategoriesHub &&
    !debouncedSearch.trim() &&
    selectedQualification === 'all' &&
    selectedStatus === 'all' &&
    selectedDeadline === 'all' &&
    selectedTag === 'all' &&
    filteredPosts.length === 0;
  const effectiveNoindex = noindex || isUnfilteredEmptyHub;

  const filterFormBody = (
    <div className="space-y-4">
      {/* Keyword Search */}
      <div>
        <label htmlFor="filter-keyword" className="text-xs font-bold text-slate-700 block mb-1.5">
          खोजें (Search Keyword)
        </label>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            id="filter-keyword"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="पद, विभाग, परीक्षा या योग्यता..."
            className="w-full text-sm pl-9 pr-8 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8] focus:outline-hidden"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setDebouncedSearch('');
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scope: MP vs Central */}
      <div>
        <label htmlFor="filter-scope" className="text-xs font-bold text-slate-700 block mb-1.5">
          क्षेत्र (Job Scope)
        </label>
        <select
          id="filter-scope"
          value={selectedScope}
          onChange={(e) => {
            setSelectedScope(e.target.value as 'all' | 'mp' | 'central');
            setCurrentPage(1);
          }}
          className="w-full text-xs sm:text-sm p-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8]"
        >
          <option value="all">सभी (MP + Central)</option>
          <option value="mp">मध्य प्रदेश सरकारी नौकरी (MP Govt)</option>
          <option value="central">केंद्र सरकार नौकरी (Central Govt)</option>
        </select>
      </div>

      {/* Category / Department */}
      <div>
        <label htmlFor="filter-category" className="text-xs font-bold text-slate-700 block mb-1.5">
          विभाग / श्रेणी (Department)
        </label>
        <select
          id="filter-category"
          value={selectedCategory}
          onChange={(e) => {
            const val = e.target.value;
            setSelectedCategory(val);
            setCurrentPage(1);
            if (val !== 'all') {
              const matched = canonicalCategories.find(c => c.slug === val);
              trackCategoryClick(val, matched?.nameHindi || val, 'sidebar_filter');
            }
          }}
          className="w-full text-xs sm:text-sm p-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8]"
        >
          <option value="all">सभी विभाग व श्रेणियां</option>
          {canonicalCategories.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.nameHindi} ({cat.nameEnglish})
            </option>
          ))}
        </select>
      </div>

      {/* Post Type */}
      <div>
        <label htmlFor="filter-type" className="text-xs font-bold text-slate-700 block mb-1.5">
          अपडेट प्रकार (Post Type)
        </label>
        <select
          id="filter-type"
          value={selectedType}
          onChange={(e) => {
            setSelectedType(e.target.value);
            setCurrentPage(1);
          }}
          className="w-full text-xs sm:text-sm p-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8]"
        >
          <option value="all">सभी प्रकार (All Types)</option>
          <option value="job">सरकारी नौकरी (Jobs)</option>
          <option value="admit_card">एडमिट कार्ड (Admit Cards)</option>
          <option value="result">परीक्षा परिणाम (Results)</option>
          <option value="answer_key">उत्तर कुंजी (Answer Keys)</option>
          <option value="syllabus">पाठ्यक्रम (Syllabus)</option>
          <option value="admission">प्रवेश सूचना (Admissions)</option>
          <option value="previous_paper">पिछले वर्ष के पेपर</option>
          <option value="scheme">सरकारी योजना (Schemes)</option>
        </select>
      </div>

      {/* Qualification */}
      <div>
        <label htmlFor="filter-qualification" className="text-xs font-bold text-slate-700 block mb-1.5">
          योग्यता (Qualification)
        </label>
        <select
          id="filter-qualification"
          value={selectedQualification}
          onChange={(e) => {
            setSelectedQualification(e.target.value);
            setCurrentPage(1);
          }}
          className="w-full text-xs sm:text-sm p-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8]"
        >
          <option value="all">सभी योग्यताएं</option>
          {QUALIFICATION_BUCKETS.map((q) => (
            <option key={q.key} value={q.key}>
              {q.labelHindi} ({q.labelEnglish})
            </option>
          ))}
        </select>
      </div>

      {/* Application Status */}
      <div>
        <label htmlFor="filter-status" className="text-xs font-bold text-slate-700 block mb-1.5">
          आवेदन स्थिति (Status)
        </label>
        <select
          id="filter-status"
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="w-full text-xs sm:text-sm p-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8]"
        >
          <option value="all">सभी स्थिति</option>
          <option value="active">सक्रिय आवेदन (Active)</option>
          <option value="closing_soon">अंतिम तिथि निकट (Closing Soon)</option>
          <option value="upcoming">आगामी (Upcoming)</option>
          <option value="closed">आवेदन बंद (Closed)</option>
        </select>
      </div>

      {/* Deadline Window */}
      <div>
        <label htmlFor="filter-deadline" className="text-xs font-bold text-slate-700 block mb-1.5">
          अंतिम तिथि सीमा (Deadline)
        </label>
        <select
          id="filter-deadline"
          value={selectedDeadline}
          onChange={(e) => {
            setSelectedDeadline(e.target.value);
            setCurrentPage(1);
          }}
          className="w-full text-xs sm:text-sm p-2 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#1d4ed8]"
        >
          <option value="all">सभी तिथियां</option>
          <option value="7days">अगले 7 दिनों में समाप्त</option>
          <option value="15days">अगले 15 दिनों में समाप्त</option>
        </select>
      </div>
    </div>
  );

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
                { name: pageTitle, item: computedCanonical }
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
            : [{ label: pageTitle }]
        }
        onNavigate={onNavigate}
      />

      {/* Page Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
            {activeCategoryObj ? `${activeCategoryLabel}` : pageTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {pageSubtitle ||
              activeCategoryObj?.description ||
              'मध्य प्रदेश एवं केंद्र सरकार के विभागों की नवीनतम भर्तियों, एडमिट कार्ड और परीक्षा परिणामों की सूची।'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsFilterDrawerOpen(prev => !prev)}
            className="lg:hidden min-h-[40px] inline-flex items-center gap-1.5 bg-[#0f2b5b] hover:bg-[#163a75] text-white px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>फ़िल्टर{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
          </button>
          <span className="text-xs text-slate-700 font-semibold bg-slate-100 px-3 py-2 rounded-lg border border-slate-200 tabular-nums whitespace-nowrap">
            कुल <strong>{filteredPosts.length}</strong> परिणाम
          </span>
        </div>
      </div>

      {/* Dedicated Categories Hub Directory Grid on /categories */}
      {isCategoriesHub && canonicalCategories.length > 0 && (
        <section aria-label="All Recruitment Categories Directory" className="space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            प्रमुख भर्ती बोर्ड एवं परीक्षा श्रेणियां (Browse by Category)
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
                  className="bg-white p-4 rounded-xl border border-slate-200 hover:border-[#1d4ed8] hover:shadow-2xs transition-all flex flex-col justify-between group"
                >
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 group-hover:text-[#1d4ed8]">
                      {formatCatLabel(cat.nameHindi, cat.nameEnglish)}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {cat.description ||
                        `${cat.nameHindi} से जुड़ी नवीनतम सरकारी नौकरियां, एडमिट कार्ड और परिणाम।`}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#1d4ed8] mt-3 inline-flex items-center gap-1">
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

      {/* Mobile & Tablet Slide/Collapsible Filter Drawer */}
      {isFilterDrawerOpen && (
        <div className="lg:hidden bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Filter className="w-4 h-4 text-[#1d4ed8]" aria-hidden="true" />
              <span>फ़िल्टर विकल्प (Filters)</span>
            </div>
            <div className="flex items-center gap-2">
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs text-[#1d4ed8] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>सभी हटाएं</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(false)}
                aria-label="Close filters"
                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {filterFormBody}

          <button
            type="button"
            onClick={() => setIsFilterDrawerOpen(false)}
            className="w-full min-h-[42px] bg-[#0f2b5b] hover:bg-[#163a75] text-white rounded-lg text-sm font-semibold cursor-pointer"
          >
            {filteredPosts.length} परिणाम देखें
          </button>
        </div>
      )}

      {/* Main Layout: Desktop Filter Sidebar + Results Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-1 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-5 sticky top-24">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <Filter className="w-4 h-4 text-[#1d4ed8]" aria-hidden="true" />
                <span>फ़िल्टर (Filters)</span>
              </div>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs text-[#1d4ed8] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>रीसेट</span>
                </button>
              )}
            </div>

            {filterFormBody}

            {/* Sidebar Ad */}
            <AdSlot slot={getAd('sidebar_ad')} />
          </div>
        </aside>

        {/* Results Column */}
        <main className="lg:col-span-3 space-y-4">
          {/* Sort & Active Filter Toolbar */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#1d4ed8]" aria-hidden="true" />
              <span>क्रमबद्ध करें:</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              {[
                { id: 'latest' as const, label: 'नवीनतम (Latest)' },
                { id: 'closing_soon' as const, label: 'अंतिम तिथि निकट' },
                { id: 'most_viewed' as const, label: 'लोकप्रिय' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    sortBy === opt.id
                      ? 'bg-[#0f2b5b] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[34px] px-3 py-1 rounded-lg font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>फ़िल्टर हटाएं</span>
                </button>
              )}
            </div>
          </div>

          {/* Active Tag Banner */}
          {selectedTag !== 'all' && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TagIcon className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold text-[#0f2b5b]">
                  टैग फ़िल्टर: #{selectedTag}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTag('all')}
                className="px-2.5 py-1 bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                हटाएं ×
              </button>
            </div>
          )}

          {/* Posts Grid / Empty State */}
          {paginatedPosts.length === 0 ? (
            <div className="space-y-5">
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
                <Building2 className="w-10 h-10 text-slate-400 mx-auto" aria-hidden="true" />
                <h2 className="font-bold text-base text-slate-900">
                  {activeCategoryObj
                    ? `${activeCategoryObj.nameHindi} में वर्तमान में कोई प्रत्यक्ष विज्ञप्ति नहीं है`
                    : 'चयनित फ़िल्टर के अनुसार कोई परिणाम नहीं मिला'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  नई अधिसूचना जारी होते ही यहाँ अपडेट किया जाएगा। आप सभी फ़िल्टर रीसेट करके अन्य उपलब्ध भर्तियां देख सकते हैं।
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-[40px] inline-flex items-center gap-1.5 bg-[#0f2b5b] hover:bg-[#163a75] text-white px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>सभी फ़िल्टर रीसेट करें</span>
                  </button>
                  <a
                    href="/jobs"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('jobs');
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold"
                  >
                    <span>सभी सरकारी नौकरियां</span>
                  </a>
                </div>
              </div>

              {posts.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-base font-bold text-slate-900">
                    अन्य नवीनतम अपडेट्स (Latest Updates)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {posts.slice(0, 6).map((post) => (
                      <JobCard key={post.id} post={post} onSelect={onSelectPost} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paginatedPosts.map((post, idx) => (
                <React.Fragment key={post.id}>
                  <JobCard post={post} onSelect={onSelectPost} />
                  {idx === 3 && (
                    <div className="md:col-span-2">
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
                className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>पिछला</span>
              </button>

              <span className="text-xs font-semibold text-slate-700 tabular-nums">
                पृष्ठ <strong>{currentPage}</strong> / {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => {
                  setCurrentPage(p => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <span>अगला</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </main>
      </div>
    </div>
  );
};
