import React, { useMemo, useState, useEffect } from 'react';
import {
  Post,
  Category,
  AdSlotConfig,
  ImportantLink,
  SiteSettings,
  HomepageSectionsConfig
} from '../../types';
import { QuickTableCard } from '../cards/QuickTableCard';
import { JobCard } from '../cards/JobCard';
import { AdSlot } from '../common/AdSlot';
import { SEOHead } from '../common/SEOHead';
import { findAdSlot } from '../../utils/adSlots';
import {
  getDeadlineInfo,
  isCentralGovtPost,
  isMpGovtPost,
  isValidExternalUrl
} from '../../utils/deadlineStatus';
import {
  QUALIFICATION_BUCKETS,
  getPostQualifications
} from '../../utils/qualificationClassifier';
import {
  trackSiteSearch,
  trackSearchSubmit,
  trackCategoryClick,
  trackJobCardClick,
  trackFilterClick,
  trackOmrWallahReferral,
  trackTypingWallahReferral
} from '../../utils/analytics';
import { DEFAULT_BASE_URL, normalizeCategorySlug } from '../../utils/sitemapGenerator';
import { comparePostsNewestFirst } from '../../utils/postOrdering';
import {
  Search,
  ChevronRight,
  Briefcase,
  CreditCard,
  Award,
  KeyRound,
  BookOpen,
  GraduationCap,
  Clock,
  Calendar,
  Building2,
  ExternalLink,
  FileCheck2,
  Keyboard,
  ClipboardCheck,
  Send,
  MessageCircle,
  AlertCircle,
  Layers
} from 'lucide-react';

interface Props {
  posts: Post[];
  categories: Category[];
  adSlots: AdSlotConfig[];
  importantLinks: ImportantLink[];
  settings: SiteSettings;
  homepageSections?: HomepageSectionsConfig;
  onNavigate: (route: string) => void;
  onSelectPost: (slug: string) => void;
}

function formatCountPill(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export const HomeView: React.FC<Props> = ({
  posts,
  adSlots,
  settings,
  homepageSections,
  onNavigate,
  onSelectPost
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const publishedPosts = useMemo(
    () =>
      posts
        .filter(p => p.status === 'published')
        .sort(comparePostsNewestFirst),
    [posts]
  );

  const latestJobs = useMemo(
    () => publishedPosts.filter(p => p.postType === 'job'),
    [publishedPosts]
  );
  const latestAdmitCards = useMemo(
    () =>
      publishedPosts.filter(
        p => p.postType === 'admit_card' || normalizeCategorySlug(p.categoryId) === 'admit-card'
      ),
    [publishedPosts]
  );
  const latestResults = useMemo(
    () => publishedPosts.filter(p => p.postType === 'result'),
    [publishedPosts]
  );
  const latestAnswerKeys = useMemo(
    () => publishedPosts.filter(p => p.postType === 'answer_key'),
    [publishedPosts]
  );
  const syllabusPosts = useMemo(
    () => publishedPosts.filter(p => p.postType === 'syllabus'),
    [publishedPosts]
  );
  const admissionPosts = useMemo(
    () => publishedPosts.filter(p => p.postType === 'admission'),
    [publishedPosts]
  );
  const previousPaperPosts = useMemo(
    () => publishedPosts.filter(p => p.postType === 'previous_paper'),
    [publishedPosts]
  );
  const featuredPosts = useMemo(
    () => publishedPosts.filter(p => p.featured).slice(0, 4),
    [publishedPosts]
  );

  // Active populated boards only (hide boards with 0 posts)
  const activeBoards = useMemo(() => {
    const boards: Array<{
      id: 'jobs' | 'admit_cards' | 'results';
      tabLabel: string;
      title: string;
      titleEn: string;
      posts: Post[];
      accentColor: 'blue' | 'amber' | 'emerald';
      route: string;
    }> = [];
    if (latestJobs.length > 0) {
      boards.push({
        id: 'jobs',
        tabLabel: 'लेटेस्ट जॉब्स',
        title: 'नवीनतम सरकारी नौकरी',
        titleEn: 'Latest Jobs',
        posts: latestJobs,
        accentColor: 'blue',
        route: 'jobs'
      });
    }
    if (latestAdmitCards.length > 0) {
      boards.push({
        id: 'admit_cards',
        tabLabel: 'एडमिट कार्ड',
        title: 'एडमिट कार्ड',
        titleEn: 'Admit Cards',
        posts: latestAdmitCards,
        accentColor: 'amber',
        route: 'admit-cards'
      });
    }
    if (latestResults.length > 0) {
      boards.push({
        id: 'results',
        tabLabel: 'रिजल्ट',
        title: 'परीक्षा परिणाम',
        titleEn: 'Results',
        posts: latestResults,
        accentColor: 'emerald',
        route: 'results'
      });
    }
    return boards;
  }, [latestJobs, latestAdmitCards, latestResults]);

  const [mobileBoardTab, setMobileBoardTab] = useState<'jobs' | 'admit_cards' | 'results'>('jobs');

  useEffect(() => {
    if (activeBoards.length > 0 && !activeBoards.some(b => b.id === mobileBoardTab)) {
      setMobileBoardTab(activeBoards[0].id);
    }
  }, [activeBoards, mobileBoardTab]);

  // Closing Soon: strictly valid Asia/Kolkata deadlines >= 0 and <= 15 days
  const closingSoonPosts = useMemo(() => {
    return publishedPosts
      .filter(p => p.postType === 'job' || p.postType === 'admission')
      .map(post => ({
        post,
        deadline: getDeadlineInfo(post.applicationLastDate, post.applicationStartDate)
      }))
      .filter(item => item.deadline.daysLeft !== null && item.deadline.daysLeft >= 0 && item.deadline.daysLeft <= 15)
      .sort((a, b) => (a.deadline.daysLeft ?? 999) - (b.deadline.daysLeft ?? 999))
      .slice(0, 6);
  }, [publishedPosts]);

  // MP vs Central Govt Jobs derived strictly from real posts
  const mpJobs = useMemo(
    () => latestJobs.filter(isMpGovtPost).slice(0, 6),
    [latestJobs]
  );
  const centralJobs = useMemo(
    () => latestJobs.filter(isCentralGovtPost).slice(0, 6),
    [latestJobs]
  );

  // Upcoming Exam Calendar: only posts with a real examDate or applicationLastDate (syllabus guides require examDate)
  const calendarPosts = useMemo(
    () =>
      publishedPosts
        .filter(p =>
          p.postType === 'syllabus'
            ? Boolean((p.examDate || '').trim())
            : Boolean((p.examDate || '').trim() || (p.applicationLastDate || '').trim())
        )
        .slice(0, 8),
    [publishedPosts]
  );

  // Qualification counts derived strictly from real post.qualification fields
  const qualificationStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const bucket of QUALIFICATION_BUCKETS) counts[bucket.key] = 0;
    for (const post of publishedPosts) {
      if (post.postType !== 'job' && post.postType !== 'admission') continue;
      const quals = getPostQualifications(post);
      for (const q of quals) {
        counts[q] = (counts[q] || 0) + 1;
      }
    }
    return QUALIFICATION_BUCKETS.map(bucket => ({
      ...bucket,
      count: counts[bucket.key] || 0
    }));
  }, [publishedPosts]);

  const hasAnyContentSection =
    activeBoards.length > 0 ||
    mpJobs.length > 0 ||
    centralJobs.length > 0 ||
    latestAnswerKeys.length > 0 ||
    syllabusPosts.length > 0;

  const getAd = (key: string) => findAdSlot(adSlots, key);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      trackSearchSubmit(trimmed, 'hero_search');
      trackSiteSearch(trimmed, 'hero_search');
      onNavigate(`search?q=${encodeURIComponent(trimmed)}`);
    } else {
      onNavigate('jobs');
    }
  };

  const quickSearchSuggestions = ['MPPSC', 'MP Police', 'MPESB', 'Patwari', 'SSC', 'Railway'];

  const primaryQuickCategories = [
    {
      label: 'लेटेस्ट जॉब्स',
      en: 'Latest Jobs',
      route: 'jobs',
      href: '/jobs',
      icon: Briefcase,
      count: latestJobs.length,
      singular: 'Job',
      plural: 'Jobs'
    },
    {
      label: 'एडमिट कार्ड',
      en: 'Admit Cards',
      route: 'admit-cards',
      href: '/admit-cards',
      icon: CreditCard,
      count: latestAdmitCards.length,
      singular: 'Admit Card',
      plural: 'Admit Cards'
    },
    {
      label: 'परीक्षा परिणाम',
      en: 'Results',
      route: 'results',
      href: '/results',
      icon: Award,
      count: latestResults.length,
      singular: 'Result',
      plural: 'Results'
    },
    {
      label: 'उत्तर कुंजी',
      en: 'Answer Keys',
      route: 'answer-keys',
      href: '/answer-keys',
      icon: KeyRound,
      count: latestAnswerKeys.length,
      singular: 'Answer Key',
      plural: 'Answer Keys'
    },
    {
      label: 'सिलेबस',
      en: 'Syllabus',
      route: 'category/syllabus',
      href: '/category/syllabus',
      icon: BookOpen,
      count: syllabusPosts.length,
      singular: 'Syllabus',
      plural: 'Syllabi'
    },
    {
      label: 'एडमिशन',
      en: 'Admissions',
      route: 'admissions',
      href: '/admissions',
      icon: GraduationCap,
      count: admissionPosts.length,
      singular: 'Admission',
      plural: 'Admissions'
    },
    {
      label: 'पिछले वर्ष के पेपर',
      en: 'Previous Papers',
      route: 'category/previous-papers',
      href: '/category/previous-papers',
      icon: Layers,
      count: previousPaperPosts.length,
      singular: 'Paper',
      plural: 'Papers'
    }
  ];

  const visibleQuickCategories = primaryQuickCategories.filter(item => item.count > 0);
  const quickCategoryGridCols =
    visibleQuickCategories.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleQuickCategories.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : visibleQuickCategories.length === 4
          ? 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4'
          : visibleQuickCategories.length === 5
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6';

  const popularDepartments = [
    { name: 'MPESB (व्यापम)', sub: 'Employee Selection Board', route: 'category/mpesb', href: '/category/mpesb' },
    { name: 'MPPSC इंदौर', sub: 'State Civil Services', route: 'category/mppsc', href: '/category/mppsc' },
    { name: 'MP Police', sub: 'Constable & SI', route: 'category/mp-police', href: '/category/mp-police' },
    { name: 'MP High Court', sub: 'Jabalpur Recruitment', route: 'search?q=High+Court', href: '/search?q=High+Court' },
    { name: 'NHM MP', sub: 'Health & CHO', route: 'search?q=NHM', href: '/search?q=NHM' },
    { name: 'शिक्षक भर्ती (TET)', sub: 'Varg 1, 2 & 3', route: 'category/teacher-jobs', href: '/category/teacher-jobs' },
    { name: 'Railway (RRB)', sub: 'Central Railways', route: 'search?q=Railway', href: '/search?q=Railway' },
    { name: 'SSC', sub: 'CGL, CHSL, GD, MTS', route: 'search?q=SSC', href: '/search?q=SSC' },
    { name: 'Banking', sub: 'IBPS, SBI, Cooperative', route: 'search?q=Bank', href: '/search?q=Bank' }
  ];

  const rawWhatsapp = settings.socialLinks?.whatsapp || settings.whatsappLink;
  const rawTelegram = settings.socialLinks?.telegram || settings.telegramLink;
  const whatsappUrl = isValidExternalUrl(rawWhatsapp, true) ? rawWhatsapp : undefined;
  const telegramUrl = isValidExternalUrl(rawTelegram, true) ? rawTelegram : undefined;

  const homepageFaqs = [
    {
      question: 'मध्य प्रदेश सरकारी नौकरी में आवेदन हेतु रोजगार पंजीयन अनिवार्य है क्या?',
      answer: 'हाँ, मध्य प्रदेश की अधिकांश राज्य स्तरीय भर्ती परीक्षाओं (विशेषकर MPESB और पुलिस भर्ती) में आवेदन करते समय अभ्यर्थी का मध्य प्रदेश रोजगार पोर्टल (mprojgar.gov.in) पर जीवित पंजीयन होना आवश्यक होता है।'
    },
    {
      question: 'क्या अन्य राज्यों के अभ्यर्थी MP की सरकारी नौकरियों में आवेदन कर सकते हैं?',
      answer: 'हाँ, संबंधित विज्ञापन की शर्तों के अनुसार अन्य राज्यों के उम्मीदवार सामान्य (अनारक्षित) श्रेणी के अंतर्गत आवेदन कर सकते हैं। आरक्षित श्रेणी व आयु छूट का लाभ मध्य प्रदेश के मूल निवासियों को नियमानुसार मिलता है।'
    },
    {
      question: 'MPESB (व्यापम) प्रोफाइल पंजीकरण और ई-केवाईसी कैसे करें?',
      answer: 'MP Online पोर्टल या अधिकृत कियोस्क पर आधार नंबर, फोटो, हस्ताक्षर एवं घोषणापत्र अपलोड कर प्रोफाइल पंजीकरण किया जाता है। एक बार बनी प्रोफाइल आईडी का उपयोग आगामी परीक्षाओं में आवेदन हेतु किया जा सकता है।'
    }
  ];

  return (
    <div className="space-y-7 sm:space-y-8">
      {/* Dynamic SEO Head & Structured Data */}
      <SEOHead
        title={`${settings.siteName || 'MP Exam Updates'} - मध्य प्रदेश सरकारी नौकरी, MPPSC, MPESB, एडमिट कार्ड, रिजल्ट`}
        description={
          settings.siteDescription ||
          'मध्य प्रदेश एवं केंद्र सरकार की नवीनतम सरकारी नौकरियां (MP Govt Jobs), MPPSC, MPESB (व्यापम), एमपी पुलिस, शिक्षक भर्ती, एडमिट कार्ड, रिजल्ट एवं उत्तर कुंजी की सटीक जानकारी।'
        }
        canonicalUrl={`${DEFAULT_BASE_URL}/`}
        ogType="website"
        faqs={homepageFaqs}
      />

      {/* =========================================================================
          1. COMPACT HERO (~170-190px desktop so Quick Categories appear above fold)
          ========================================================================= */}
      <section aria-label="Portal Search Hero" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="bg-[#0f2b5b] text-white rounded-xl px-4 py-4 sm:px-6 sm:py-5 border border-[#163a75] shadow-2xs">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-[24px] sm:text-[32px] lg:text-[34px] font-extrabold text-white tracking-tight leading-tight">
              मध्य प्रदेश सरकारी नौकरी एवं परीक्षा अपडेट
            </h1>

            {/* Single Prominent Search Experience */}
            <form onSubmit={handleHeroSearch} className="mt-3 max-w-2xl mx-auto">
              <div className="flex items-center bg-white rounded-lg p-1 shadow-2xs border border-slate-200 focus-within:ring-2 focus-within:ring-amber-400">
                <Search className="w-5 h-5 text-slate-500 ml-2.5 mr-2 shrink-0" aria-hidden="true" />
                <input
                  id="hero-portal-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="खोजें: MPPSC, MP Police, MPESB, Patwari, Admit Card, Result..."
                  aria-label="Search government jobs and exam updates"
                  className="w-full min-h-[42px] py-1.5 px-1 text-base text-slate-900 placeholder:text-slate-500 focus:outline-hidden bg-transparent"
                />
                <button
                  type="submit"
                  className="shrink-0 min-h-[42px] bg-[#15803d] hover:bg-[#166534] text-white font-bold px-4 sm:px-6 rounded-md text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  खोजें
                </button>
              </div>
            </form>

            {/* Compact Single-Line Quick Keywords */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2.5 text-xs">
              <span className="text-slate-200 font-medium mr-0.5">लोकप्रिय:</span>
              {quickSearchSuggestions.map((keyword) => (
                <button
                  key={keyword}
                  type="button"
                  onClick={() => {
                    trackSearchSubmit(keyword, 'hero_trending_chip');
                    trackSiteSearch(keyword, 'hero_trending_chip');
                    onNavigate(`search?q=${encodeURIComponent(keyword)}`);
                  }}
                  className="bg-[#163a75] hover:bg-[#1e4b94] text-white px-2.5 py-1 rounded border border-white/15 transition-colors cursor-pointer"
                >
                  {keyword}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. POPULATED QUICK CATEGORIES (Above the Fold; hides zero-post tiles)
          ========================================================================= */}
      {homepageSections?.quickCategoryGrid !== false && visibleQuickCategories.length > 0 && (
        <section aria-label="Quick Categories" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>प्रमुख श्रेणियां</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Quick Categories</span>
            </h2>
            <a
              href="/categories"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('categories');
              }}
              className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 py-1"
            >
              <span>सभी श्रेणियां</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className={`grid ${quickCategoryGridCols} gap-2.5 sm:gap-3`}>
            {visibleQuickCategories.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.route}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    trackCategoryClick(item.route, item.label, 'home_quick_grid');
                    onNavigate(item.route);
                  }}
                  className="bg-white border border-slate-200 hover:border-[#0f2b5b] rounded-xl p-3.5 transition-all hover:shadow-2xs flex flex-col justify-between gap-2.5 group min-h-[104px]"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#0f2b5b] group-hover:bg-[#0f2b5b] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#0f2b5b] leading-snug">
                        {item.label}
                      </div>
                      <div className="text-[12px] text-slate-600 leading-snug">{item.en}</div>
                    </div>
                  </div>

                  <div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0f2b5b] text-white text-[11px] font-bold tabular-nums whitespace-nowrap">
                      {formatCountPill(item.count, item.singular, item.plural)}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* =========================================================================
          3. LATEST IMPORTANT ANNOUNCEMENTS (Only when featured posts exist)
          ========================================================================= */}
      {homepageSections?.featuredPosts !== false && featuredPosts.length > 0 && (
        <section aria-label="Important Announcements" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
            <div className="flex items-baseline justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
              <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                <span>महत्वपूर्ण घोषणाएं</span>
                <span className="text-[13px] sm:text-sm font-medium text-slate-600">Important Announcements</span>
              </h2>
              <a
                href="/jobs"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('jobs');
                }}
                className="text-[13px] font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
              >
                सभी देखें →
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {featuredPosts.map((post) => (
                <a
                  key={post.id}
                  href={`/job/${post.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    trackJobCardClick(post, 'home_featured');
                    onSelectPost(post.slug);
                  }}
                  className="p-3.5 rounded-lg bg-slate-50 hover:bg-slate-100/80 border border-slate-200 hover:border-[#0f2b5b] transition-colors flex items-start justify-between gap-3 group"
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-[#0f2b5b] group-hover:underline line-clamp-2 leading-snug">
                      {post.titleHindi || post.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-600 mt-1">
                      {post.organization && <span>{post.organization}</span>}
                      {post.postType === 'admit_card' && post.examDate && (
                        <span className="tabular-nums font-bold text-[#0f2b5b]">
                          • परीक्षा तिथि: {post.examDate}
                        </span>
                      )}
                      {post.postType !== 'admit_card' && post.postType !== 'syllabus' && post.applicationLastDate && (
                        <span className="tabular-nums font-bold text-[#0f2b5b]">
                          • अंतिम तिथि: {post.applicationLastDate}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#0f2b5b] shrink-0 mt-1" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          4. POPULATED BOARDS ONLY (Latest Jobs / Admit Cards / Results)
             Zero-post boards are hidden; if all empty, show one compact Latest Updates block
          ========================================================================= */}
      {activeBoards.length > 0 && (
        <section aria-label="Latest Updates Board" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="mb-3.5">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>ताज़ा भर्ती एवं परीक्षा अपडेट</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Latest Board Updates</span>
            </h2>
          </div>

          {/* Mobile Tabs (< md) — Only show tab bar when 2+ boards have posts */}
          <div className="md:hidden space-y-3">
            {activeBoards.length > 1 && (
              <div
                role="tablist"
                aria-label="Exam updates categories"
                className={`grid gap-1 p-1 bg-slate-200/80 rounded-xl ${
                  activeBoards.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                }`}
              >
                {activeBoards.map((board) => (
                  <button
                    key={board.id}
                    role="tab"
                    type="button"
                    aria-selected={mobileBoardTab === board.id}
                    onClick={() => {
                      setMobileBoardTab(board.id);
                      trackFilterClick('board_tab', board.id, board.tabLabel, 'home_board_tabs');
                    }}
                    className={`min-h-[44px] px-2 rounded-lg text-[13px] font-bold transition-colors cursor-pointer ${
                      mobileBoardTab === board.id
                        ? 'bg-[#0f2b5b] text-white shadow-2xs'
                        : 'text-slate-700 hover:text-[#0f2b5b]'
                    }`}
                  >
                    {board.tabLabel}
                  </button>
                ))}
              </div>
            )}

            {activeBoards
              .filter(b => activeBoards.length === 1 || b.id === mobileBoardTab)
              .map((board) => (
                <QuickTableCard
                  key={board.id}
                  title={board.title}
                  titleEn={board.titleEn}
                  posts={board.posts}
                  accentColor={board.accentColor}
                  onSelectPost={onSelectPost}
                  onViewAll={() => onNavigate(board.route)}
                />
              ))}
          </div>

          {/* Tablet & Desktop Grid — Dynamically sized to only populated boards */}
          <div
            className={`hidden md:grid gap-4 ${
              activeBoards.length === 1
                ? 'grid-cols-1'
                : activeBoards.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {activeBoards.map((board, index) => (
              <div
                key={board.id}
                className={activeBoards.length === 3 && index === 2 ? 'md:col-span-2 lg:col-span-1' : ''}
              >
                <QuickTableCard
                  title={board.title}
                  titleEn={board.titleEn}
                  posts={board.posts}
                  accentColor={board.accentColor}
                  onSelectPost={onSelectPost}
                  onViewAll={() => onNavigate(board.route)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Single Compact Fallback Latest Updates Section when no category boards have posts */}
      {!hasAnyContentSection && (
        <section aria-label="Latest Updates" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2 mb-3">
              <span>नवीनतम अपडेट</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Latest Updates</span>
            </h2>
            {publishedPosts.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {publishedPosts.slice(0, 6).map((post) => (
                  <JobCard key={post.id} post={post} onSelect={onSelectPost} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600 py-4">
                वर्तमान में कोई प्रकाशित अपडेट उपलब्ध नहीं है। नई अधिसूचना जारी होते ही यहाँ प्रदर्शित की जाएगी।
              </p>
            )}
          </div>
        </section>
      )}

      {/* =========================================================================
          5. CLOSING SOON VACANCIES (Hidden if empty; no red heading icon accent)
          ========================================================================= */}
      {closingSoonPosts.length > 0 && (
        <section aria-label="Closing Soon Vacancies" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
            <div className="flex items-baseline justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                  <span>अंतिम तिथि निकट</span>
                  <span className="text-[13px] sm:text-sm font-medium text-slate-600">Closing Soon (IST)</span>
                </h2>
              </div>
              <a
                href="/jobs?sort=closing_soon"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('jobs?sort=closing_soon');
                }}
                className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
              >
                सभी देखें →
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {closingSoonPosts.map(({ post, deadline }) => (
                <a
                  key={post.id}
                  href={`/job/${post.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    trackJobCardClick(post, 'home_closing_soon');
                    onSelectPost(post.slug);
                  }}
                  className="h-full p-4 rounded-xl border border-slate-200 hover:border-[#0f2b5b] bg-slate-50/70 hover:bg-white transition-all flex flex-col justify-between gap-3 group"
                >
                  <div>
                    <h3 className="text-base font-bold text-[#0f2b5b] group-hover:underline line-clamp-2 min-h-[2.75rem] leading-snug">
                      {post.titleHindi || post.title}
                    </h3>
                    <p className="text-[13px] text-slate-600 truncate mt-1">
                      {post.organization || 'आधिकारिक भर्ती'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200/80 mt-auto">
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {post.applicationLastDate}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-md whitespace-nowrap ${
                        deadline.status === 'last_day' || deadline.isUrgent
                          ? 'bg-[#b91c1c] text-white'
                          : 'bg-[#b45309] text-white'
                      }`}
                    >
                      <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{deadline.status === 'last_day' ? 'आज अंतिम दिन' : `${deadline.daysLeft} दिन शेष`}</span>
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Top Content Ad Slot (Renders only if real ad code exists) */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4">
        <AdSlot slot={getAd('header_ad') || getAd('top_content_ad')} />
      </div>

      {/* =========================================================================
          6. MP GOVERNMENT JOBS (Strictly hidden when mpJobs has 0 posts)
          ========================================================================= */}
      {homepageSections?.latestPosts !== false && mpJobs.length > 0 && (
        <section aria-label="MP Government Jobs" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>मध्य प्रदेश सरकारी नौकरी</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">MP Govt Jobs</span>
            </h2>
            <a
              href="/mp-jobs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('mp-jobs');
              }}
              className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0"
            >
              <span>सभी MP जॉब्स</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mpJobs.map((post) => (
              <JobCard key={post.id} post={post} onSelect={onSelectPost} />
            ))}
          </div>
        </section>
      )}

      {/* =========================================================================
          7. CENTRAL GOVERNMENT JOBS (Strictly hidden when centralJobs has 0 posts)
          ========================================================================= */}
      {centralJobs.length > 0 && (
        <section aria-label="Central Government Jobs" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>केंद्र सरकार की नौकरियां</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Central Govt Jobs</span>
            </h2>
            <a
              href="/central-jobs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('central-jobs');
              }}
              className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0"
            >
              <span>सभी सेंट्रल जॉब्स</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {centralJobs.map((post) => (
              <JobCard key={post.id} post={post} onSelect={onSelectPost} />
            ))}
          </div>
        </section>
      )}

      {/* Mid-Content Ad Slot */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4">
        <AdSlot slot={getAd('between_posts') || getAd('article_middle')} />
      </div>

      {/* =========================================================================
          8. POPULAR DEPARTMENTS
          ========================================================================= */}
      <section aria-label="Popular Departments" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="flex items-baseline justify-between gap-2 mb-3.5">
          <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
            <span>प्रमुख विभाग एवं भर्ती बोर्ड</span>
            <span className="text-[13px] sm:text-sm font-medium text-slate-600">Popular Departments</span>
          </h2>
          <a
            href="/categories"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('categories');
            }}
            className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
          >
            सभी विभाग →
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3">
          {popularDepartments.map((dept) => (
            <a
              key={dept.name}
              href={dept.href}
              onClick={(e) => {
                e.preventDefault();
                trackFilterClick('department', dept.route, dept.name, 'home_departments', dept.href);
                onNavigate(dept.route);
              }}
              className="bg-white border border-slate-200 hover:border-[#0f2b5b] rounded-xl p-3.5 transition-colors group flex items-start gap-2.5 min-h-[68px]"
            >
              <Building2 className="w-4 h-4 text-[#0f2b5b] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#0f2b5b] group-hover:underline leading-snug">
                  {dept.name}
                </div>
                <div className="text-[12px] text-slate-600 leading-snug mt-0.5">{dept.sub}</div>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* =========================================================================
          9. UPCOMING EXAM CALENDAR (Responsive stacked rows <768px + short headers)
          ========================================================================= */}
      {homepageSections?.examCalendar !== false && calendarPosts.length > 0 && (
        <section aria-label="Upcoming Exam Calendar" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs">
            <div className="flex items-baseline justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <Calendar className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                  <span>आगामी परीक्षा कैलेंडर</span>
                  <span className="text-[13px] sm:text-sm font-medium text-slate-600">Exam Calendar</span>
                </h2>
              </div>
              <a
                href="/exam-calendar"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('exam-calendar');
                }}
                className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
              >
                पूरा कैलेंडर →
              </a>
            </div>

            {/* Mobile Stacked Label-Value Rows (<768px) */}
            <div className="md:hidden divide-y divide-slate-200">
              {calendarPosts.slice(0, 6).map((post) => (
                <a
                  key={post.id}
                  href={`/job/${post.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    trackJobCardClick(post, 'home_exam_calendar');
                    onSelectPost(post.slug);
                  }}
                  className="py-3.5 block group space-y-1.5"
                >
                  <div className="text-[15px] font-bold text-[#0f2b5b] group-hover:underline line-clamp-2">
                    {post.titleHindi || post.title}
                  </div>
                  <dl className="space-y-1 text-[13px]">
                    {post.organization && (
                      <div className="flex items-baseline gap-2">
                        <dt className="min-w-[84px] text-slate-600 shrink-0">विभाग:</dt>
                        <dd className="font-medium text-slate-800 truncate">{post.organization}</dd>
                      </div>
                    )}
                    {post.applicationLastDate && post.postType !== 'admit_card' && post.postType !== 'syllabus' && (
                      <div className="flex items-baseline gap-2">
                        <dt className="min-w-[84px] text-slate-600 shrink-0">अंतिम तिथि:</dt>
                        <dd className="font-bold text-slate-900 tabular-nums">{post.applicationLastDate}</dd>
                      </div>
                    )}
                    {post.examDate && (
                      <div className="flex items-baseline gap-2">
                        <dt className="min-w-[84px] text-slate-600 shrink-0">परीक्षा तिथि:</dt>
                        <dd className="font-bold text-[#0f2b5b] tabular-nums">{post.examDate}</dd>
                      </div>
                    )}
                  </dl>
                </a>
              ))}
            </div>

            {/* Tablet & Desktop Table (Short concise Hindi headers) */}
            <div className="hidden md:block rounded-lg border border-slate-200 table-responsive">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-[#0f2b5b] font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">परीक्षा</th>
                    <th className="py-3 px-4">विभाग</th>
                    <th className="py-3 px-4 whitespace-nowrap">अंतिम तिथि</th>
                    <th className="py-3 px-4 whitespace-nowrap">परीक्षा तिथि</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">लिंक</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {calendarPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900 max-w-xs">
                        <a
                          href={`/job/${post.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            trackJobCardClick(post, 'home_exam_calendar');
                            onSelectPost(post.slug);
                          }}
                          className="text-[#0f2b5b] hover:underline line-clamp-1 block"
                        >
                          {post.titleHindi || post.title}
                        </a>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{post.organization || '—'}</td>
                      <td className="py-3 px-4 font-bold tabular-nums text-slate-900 whitespace-nowrap">
                        {post.postType === 'admit_card' || post.postType === 'syllabus' ? '—' : post.applicationLastDate || '—'}
                      </td>
                      <td className="py-3 px-4 font-semibold tabular-nums text-[#0f2b5b] whitespace-nowrap">
                        {post.examDate || 'घोषित नहीं'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <a
                          href={`/job/${post.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            trackJobCardClick(post, 'home_exam_calendar');
                            onSelectPost(post.slug);
                          }}
                          className="text-[13px] font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap"
                        >
                          देखें →
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          10. ANSWER KEYS & SYLLABUS (Strictly hidden when empty)
          ========================================================================= */}
      {(latestAnswerKeys.length > 0 || syllabusPosts.length > 0) && (
        <section aria-label="Answer Keys and Syllabus" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div
            className={`grid grid-cols-1 gap-5 ${
              latestAnswerKeys.length > 0 && syllabusPosts.length > 0 ? 'lg:grid-cols-2' : ''
            }`}
          >
            {latestAnswerKeys.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
                <div className="flex items-baseline justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <KeyRound className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                    <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                      <span>उत्तर कुंजी</span>
                      <span className="text-[13px] font-medium text-slate-600">Answer Keys</span>
                    </h2>
                  </div>
                  <a
                    href="/answer-keys"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('answer-keys');
                    }}
                    className="text-[13px] font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
                  >
                    सभी देखें →
                  </a>
                </div>

                <div className="divide-y divide-slate-100">
                  {latestAnswerKeys.slice(0, 5).map((post) => (
                    <a
                      key={post.id}
                      href={`/job/${post.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        trackJobCardClick(post, 'home_answer_keys');
                        onSelectPost(post.slug);
                      }}
                      className="py-3 flex items-center justify-between gap-3 group min-h-[44px]"
                    >
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-slate-900 group-hover:text-[#0f2b5b] line-clamp-1">
                          {post.titleHindi || post.title}
                        </div>
                        {post.organization && (
                          <div className="text-[13px] text-slate-600 mt-0.5 truncate">{post.organization}</div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f2b5b] shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {syllabusPosts.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
                <div className="flex items-baseline justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileCheck2 className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                    <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                      <span>परीक्षा पाठ्यक्रम</span>
                      <span className="text-[13px] font-medium text-slate-600">Syllabus</span>
                    </h2>
                  </div>
                  <a
                    href="/category/syllabus"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('category/syllabus');
                    }}
                    className="text-[13px] font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
                  >
                    सभी देखें →
                  </a>
                </div>

                <div className="divide-y divide-slate-100">
                  {syllabusPosts.slice(0, 5).map((post) => (
                    <a
                      key={post.id}
                      href={`/job/${post.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        trackJobCardClick(post, 'home_syllabus');
                        onSelectPost(post.slug);
                      }}
                      className="py-3 flex items-center justify-between gap-3 group min-h-[44px]"
                    >
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-slate-900 group-hover:text-[#0f2b5b] line-clamp-1">
                          {post.titleHindi || post.title}
                        </div>
                        {post.organization && (
                          <div className="text-[13px] text-slate-600 mt-0.5 truncate">{post.organization}</div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f2b5b] shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* =========================================================================
          10B. PREVIOUS YEAR PAPERS LIBRARY SHOWCASE (Internal Linking Boost)
          ========================================================================= */}
      {previousPaperPosts.length > 0 && (
        <section aria-label="Previous Year Question Papers" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                  <span>पिछले वर्ष के प्रश्न पत्र</span>
                  <span className="text-[13px] font-medium text-slate-600">Previous Year Papers</span>
                </h2>
              </div>
              <a
                href="/category/previous-papers"
                onClick={(e) => {
                  e.preventDefault();
                  trackCategoryClick('previous-papers', 'पिछले वर्ष के पेपर', 'home_section_link');
                  onNavigate('category/previous-papers');
                }}
                className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
              >
                सभी {previousPaperPosts.length} पेपर देखें →
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {previousPaperPosts.slice(0, 8).map((post) => (
                <JobCard key={post.id} post={post} onSelect={onSelectPost} compact={true} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          11. QUALIFICATION-BASED JOBS
          ========================================================================= */}
      <section aria-label="Qualification Based Jobs" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs">
          <div className="mb-4">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>योग्यता के अनुसार नौकरी</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Jobs by Qualification</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {qualificationStats.map((q) => (
              <a
                key={q.key}
                href={`/jobs?qualification=${q.key}`}
                onClick={(e) => {
                  e.preventDefault();
                  trackFilterClick(
                    'qualification',
                    q.key,
                    q.shortLabel,
                    'home_qualifications',
                    `/jobs?qualification=${q.key}`
                  );
                  onNavigate(`jobs?qualification=${q.key}`);
                }}
                className="p-3 rounded-xl border border-slate-200 hover:border-[#0f2b5b] bg-slate-50/70 hover:bg-white transition-colors text-center group min-h-[76px] flex flex-col items-center justify-center"
              >
                <div className="text-[14px] font-bold text-[#0f2b5b] group-hover:underline">
                  {q.shortLabel}
                </div>
                <div className="text-[12px] text-slate-600 mt-0.5">{q.labelEnglish}</div>
                {q.count > 0 && (
                  <span className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-full bg-[#0f2b5b] text-white text-[11px] font-bold tabular-nums whitespace-nowrap">
                    {`${q.count} सक्रिय`}
                  </span>
                )}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          12. WHATSAPP & TELEGRAM ALERTS (Rendered ONLY if Real Channels Configured)
          ========================================================================= */}
      {(whatsappUrl || telegramUrl) && (
        <section aria-label="Job Alert Channels" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-[#0f2b5b] text-white rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-[22px] sm:text-[24px] font-bold text-white leading-snug">
                सरकारी नौकरी और रिजल्ट अलर्ट पाएं
              </h2>
              <p className="text-sm text-slate-200 mt-1">
                आधिकारिक नोटिफिकेशन, एडमिट कार्ड और अंतिम तिथि अपडेट सीधे अपने मोबाइल पर प्राप्त करें।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 bg-[#15803d] hover:bg-[#166534] text-white rounded-lg text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp जुड़ें</span>
                </a>
              )}
              {telegramUrl && (
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 bg-white hover:bg-slate-100 text-[#0f2b5b] rounded-lg text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Telegram जुड़ें</span>
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          13. EXAM PREPARATION RESOURCES (OMRWallah & TypingWallah)
          ========================================================================= */}
      <section aria-label="Exam Preparation Resources" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs">
          <div className="mb-4">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>परीक्षा तैयारी एवं अभ्यास संसाधन</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Exam Preparation Resources</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* OMRWallah */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="w-10 h-10 rounded-lg bg-[#0f2b5b] text-white flex items-center justify-center shrink-0">
                    <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#0f2b5b]">OMRWallah</h3>
                    <span className="text-[13px] text-slate-600">omrwallah.in</span>
                  </div>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  MPPSC, MPESB, SSC, Police और अन्य प्रतियोगी परीक्षाओं के लिए ऑनलाइन OMR शीट प्रैक्टिस, प्रिंटेबल OMR शीट्स और समयबद्ध मॉक अभ्यास।
                </p>
              </div>
              <div>
                <a
                  href="https://omrwallah.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackOmrWallahReferral('home_resources', 'https://omrwallah.in/')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0f2b5b] hover:bg-[#163a75] text-white rounded-lg text-sm font-semibold transition-colors"
                >
                  <span>OMR प्रैक्टिस शुरू करें</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* TypingWallah */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="w-10 h-10 rounded-lg bg-[#0f2b5b] text-white flex items-center justify-center shrink-0">
                    <Keyboard className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#0f2b5b]">TypingWallah</h3>
                    <span className="text-[13px] text-slate-600">typingwallah.co.in</span>
                  </div>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  CPCT, MP High Court, Group-4 (सहायक ग्रेड-3), स्टेनो और SSC टाइपिंग टेस्ट के लिए हिंदी (Mangal/Kruti Dev) एवं अंग्रेजी टाइपिंग अभ्यास व स्पीड टेस्ट।
                </p>
              </div>
              <div>
                <a
                  href="https://typingwallah.co.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackTypingWallahReferral('home_resources', 'https://typingwallah.co.in/')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0f2b5b] hover:bg-[#163a75] text-white rounded-lg text-sm font-semibold transition-colors"
                >
                  <span>टाइपिंग टेस्ट अभ्यास करें</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          14. USEFUL SEO & CANDIDATE GUIDE
          ========================================================================= */}
      {homepageSections?.seoContent !== false && (
        <section aria-label="MP Recruitment Guide" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-7 shadow-2xs space-y-5">
            <div>
              <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                <span>मध्य प्रदेश सरकारी भर्ती मार्गदर्शिका</span>
                <span className="text-[13px] sm:text-sm font-medium text-slate-600">Candidate Guide</span>
              </h2>
              <p className="text-base text-slate-700 leading-relaxed mt-2 max-w-[70ch]">
                <strong>MP Exam Updates (mpexamupdates.in)</strong> मध्य प्रदेश एवं केंद्र सरकार की भर्ती परीक्षाओं की तैयारी करने वाले उम्मीदवारों के लिए एक सुव्यवस्थित सूचना पोर्टल है। यहाँ MPPSC, MPESB (व्यापम), एमपी पुलिस, MP High Court, NHM MP, शिक्षक भर्ती (TET), रेलवे, SSC तथा बैंकिंग से संबंधित आधिकारिक विज्ञप्तियों, पात्रता मानदंड, महत्वपूर्ण तिथियों, एडमिट कार्ड और परीक्षा परिणामों की अद्यतन जानकारी उपलब्ध कराई जाती है।
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <h3 className="text-base font-bold text-[#0f2b5b] mb-1.5">
                  MPPSC एवं MPESB (व्यापम) परीक्षाएं
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  राज्य प्रशासनिक सेवा (डिप्टी कलेक्टर, डीएसपी) हेतु MPPSC तथा पुलिस आरक्षक, पटवारी, वनरक्षक, जेल प्रहरी, ग्रुप-2, ग्रुप-4 और शिक्षक पात्रता परीक्षाओं हेतु MPESB द्वारा नियमित भर्ती परीक्षाएं आयोजित की जाती हैं।
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <h3 className="text-base font-bold text-[#0f2b5b] mb-1.5">
                  आवेदन से पूर्व ध्यान रखने योग्य बातें
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  किसी भी भर्ती में ऑनलाइन आवेदन करने से पहले जीवित मध्य प्रदेश रोजगार पंजीयन, MPESB प्रोफाइल ई-केवाईसी, शैक्षणिक प्रमाण पत्र एवं आधिकारिक नियमपुस्तिका में दी गई आयु सीमा व अंतिम तिथि की जांच अवश्य करें।
                </p>
              </div>
            </div>

            {/* Candidate FAQs */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <h3 className="text-base font-bold text-[#0f2b5b] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#0f2b5b]" aria-hidden="true" />
                <span>अक्सर पूछे जाने वाले प्रश्न</span>
                <span className="text-[13px] font-medium text-slate-600">FAQs</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {homepageFaqs.map((faq, idx) => (
                  <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/40">
                    <h4 className="text-sm font-bold text-[#0f2b5b] leading-snug mb-1.5">
                      {faq.question}
                    </h4>
                    <p className="text-[13px] text-slate-700 leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
