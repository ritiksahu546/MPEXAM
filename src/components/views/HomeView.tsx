import React, { useMemo, useState } from 'react';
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
import { trackSiteSearch, trackCategoryClick } from '../../utils/analytics';
import {
  Search,
  ChevronRight,
  ArrowRight,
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

export const HomeView: React.FC<Props> = ({
  posts,
  categories,
  adSlots,
  settings,
  homepageSections,
  onNavigate,
  onSelectPost
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileBoardTab, setMobileBoardTab] = useState<'jobs' | 'admit_cards' | 'results'>('jobs');

  const publishedPosts = useMemo(
    () =>
      posts
        .filter(p => p.status === 'published')
        .sort(
          (a, b) =>
            new Date(b.publishedAt || b.createdAt || 0).getTime() -
            new Date(a.publishedAt || a.createdAt || 0).getTime()
        ),
    [posts]
  );

  const latestJobs = useMemo(
    () => publishedPosts.filter(p => p.postType === 'job'),
    [publishedPosts]
  );
  const latestAdmitCards = useMemo(
    () => publishedPosts.filter(p => p.postType === 'admit_card'),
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
  const featuredPosts = useMemo(
    () => publishedPosts.filter(p => p.featured).slice(0, 4),
    [publishedPosts]
  );

  // Closing Soon: strictly valid Asia/Kolkata deadlines >= 0 and <= 15 days, sorted by nearest deadline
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

  // Upcoming Exam Calendar: only posts with a real examDate or applicationLastDate
  const calendarPosts = useMemo(
    () =>
      publishedPosts
        .filter(p => Boolean((p.examDate || '').trim() || (p.applicationLastDate || '').trim()))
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

  const getAd = (key: string) => findAdSlot(adSlots, key);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      trackSiteSearch(trimmed, 'hero_search');
      onNavigate(`search?q=${encodeURIComponent(trimmed)}`);
    } else {
      onNavigate('jobs');
    }
  };

  const quickSearchSuggestions = [
    'MP Police',
    'MPPSC',
    'MPESB Vyapam',
    'Patwari',
    'Shikshak Varg 3',
    'SSC',
    'Railway'
  ];

  const primaryQuickCategories = [
    { label: 'लेटेस्ट जॉब्स', en: 'Latest Jobs', route: 'jobs', href: '/jobs', icon: Briefcase, count: latestJobs.length },
    { label: 'एडमिट कार्ड', en: 'Admit Cards', route: 'admit-cards', href: '/admit-cards', icon: CreditCard, count: latestAdmitCards.length },
    { label: 'परीक्षा परिणाम', en: 'Results', route: 'results', href: '/results', icon: Award, count: latestResults.length },
    { label: 'उत्तर कुंजी', en: 'Answer Keys', route: 'answer-keys', href: '/answer-keys', icon: KeyRound, count: latestAnswerKeys.length },
    { label: 'सिलेबस', en: 'Syllabus', route: 'category/syllabus', href: '/category/syllabus', icon: BookOpen, count: syllabusPosts.length },
    { label: 'एडमिशन', en: 'Admissions', route: 'admissions', href: '/admissions', icon: GraduationCap, count: publishedPosts.filter(p => p.postType === 'admission').length }
  ];

  const popularDepartments = [
    { name: 'MPESB (व्यापम)', sub: 'Employee Selection Board', route: 'category/mpesb', href: '/category/mpesb' },
    { name: 'MPPSC इंदौर', sub: 'State Civil Services', route: 'category/mppsc', href: '/category/mppsc' },
    { name: 'MP Police', sub: 'Constable & SI', route: 'category/mp-police', href: '/category/mp-police' },
    { name: 'MP High Court', sub: 'Jabalpur Recruitment', route: 'search?q=High+Court', href: '/search?q=High+Court' },
    { name: 'NHM MP', sub: 'Health & CHO', route: 'search?q=NHM', href: '/search?q=NHM' },
    { name: 'शिक्षक भर्ती (TET)', sub: 'Varg 1, 2 & 3', route: 'category/mp-teacher', href: '/category/mp-teacher' },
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
    <div className="space-y-8 sm:space-y-10">
      {/* Dynamic SEO Head & Structured Data */}
      <SEOHead
        title={`${settings.siteName || 'MP Exam Updates'} - मध्य प्रदेश सरकारी नौकरी, MPPSC, MPESB, एडमिट कार्ड, रिजल्ट`}
        description={
          settings.siteDescription ||
          'मध्य प्रदेश एवं केंद्र सरकार की नवीनतम सरकारी नौकरियां (MP Govt Jobs), MPPSC, MPESB (व्यापम), एमपी पुलिस, शिक्षक भर्ती, एडमिट कार्ड, रिजल्ट एवं उत्तर कुंजी की सटीक जानकारी।'
        }
        canonicalUrl="https://mpexamupdates.in/"
        ogType="website"
        faqs={homepageFaqs}
      />

      {/* =========================================================================
          1. COMPACT INSTITUTIONAL HERO + SEARCH
          ========================================================================= */}
      <section aria-label="Portal Search Hero" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="bg-[#0f2b5b] text-white rounded-2xl px-4 py-7 sm:px-8 sm:py-10 border border-[#163a75] shadow-sm">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-snug">
              Madhya Pradesh Government Jobs &amp; Exam Updates
            </h1>
            <p className="text-sm sm:text-base text-blue-100 mt-2 leading-relaxed max-w-2xl mx-auto">
              मध्य प्रदेश एवं केंद्र सरकार की नवीनतम भर्तियां, एडमिट कार्ड, रिजल्ट, उत्तर कुंजी और परीक्षा कैलेंडर — एक विश्वसनीय स्थान पर।
            </p>

            {/* Search Form */}
            <form onSubmit={handleHeroSearch} className="mt-5 max-w-2xl mx-auto">
              <div className="flex items-center bg-white rounded-xl p-1.5 shadow-sm border border-slate-200 focus-within:ring-2 focus-within:ring-amber-400">
                <Search className="w-5 h-5 text-slate-400 ml-3 mr-2 shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="खोजें: MPPSC, MP Police, MPESB, Patwari, Admit Card, Result..."
                  aria-label="Search government jobs and exam updates"
                  className="w-full min-h-[40px] py-1.5 px-1 text-sm sm:text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden bg-transparent"
                />
                <button
                  type="submit"
                  className="shrink-0 min-h-[40px] bg-[#1d4ed8] hover:bg-[#0f2b5b] text-white font-semibold px-4 sm:px-6 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  खोजें
                </button>
              </div>
            </form>

            {/* Quick Search Suggestions */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3.5 text-xs">
              <span className="text-blue-200 font-medium mr-1">लोकप्रिय खोज:</span>
              {quickSearchSuggestions.map((keyword) => (
                <button
                  key={keyword}
                  type="button"
                  onClick={() => {
                    trackSiteSearch(keyword, 'hero_trending_chip');
                    onNavigate(`search?q=${encodeURIComponent(keyword)}`);
                  }}
                  className="bg-[#163a75] hover:bg-[#1e4b94] text-blue-50 px-2.5 py-1 rounded-md border border-blue-400/20 transition-colors cursor-pointer"
                >
                  {keyword}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. SIX PRIMARY QUICK CATEGORIES + VIEW ALL
          ========================================================================= */}
      {homepageSections?.quickCategoryGrid !== false && (
        <section aria-label="Quick Categories" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              प्रमुख श्रेणियां (Quick Categories)
            </h2>
            <a
              href="/categories"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('categories');
              }}
              className="text-xs sm:text-sm font-semibold text-[#1d4ed8] hover:text-[#0f2b5b] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>सभी श्रेणियां देखें</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
            {primaryQuickCategories.map((item) => {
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
                  className="bg-white border border-slate-200 hover:border-[#1d4ed8] rounded-xl p-3.5 transition-all hover:shadow-2xs flex flex-col justify-between group min-h-[84px]"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#0f2b5b] group-hover:bg-[#0f2b5b] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    {item.count > 0 && (
                      <span className="text-xs font-bold tabular-nums text-slate-500">
                        {item.count}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] leading-tight">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.en}</div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* =========================================================================
          3. LATEST IMPORTANT ANNOUNCEMENTS (Featured / Priority Updates)
          ========================================================================= */}
      {homepageSections?.featuredPosts !== false && featuredPosts.length > 0 && (
        <section aria-label="Important Announcements" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                महत्वपूर्ण घोषणाएं (Important Announcements)
              </h2>
              <a
                href="/jobs"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('jobs');
                }}
                className="text-xs font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
              >
                सभी देखें →
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {featuredPosts.map((post) => {
                const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
                return (
                  <a
                    key={post.id}
                    href={`/job/${post.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectPost(post.slug);
                    }}
                    className="p-3 rounded-lg bg-slate-50 hover:bg-blue-50/50 border border-slate-200 hover:border-[#1d4ed8]/50 transition-colors flex items-start justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-2 leading-snug">
                        {post.titleHindi || post.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-1">
                        {post.organization && <span>{post.organization}</span>}
                        {post.applicationLastDate && (
                          <span className={`tabular-nums font-semibold ${deadline.isUrgent ? 'text-red-700' : 'text-slate-600'}`}>
                            • अंतिम तिथि: {post.applicationLastDate}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1d4ed8] shrink-0 mt-0.5" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          4. LATEST JOBS / ADMIT CARDS / RESULTS (3-Col Desktop, Tabs Mobile)
          ========================================================================= */}
      <section aria-label="Latest Jobs Admit Cards Results Board" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              ताज़ा भर्ती, एडमिट कार्ड एवं रिजल्ट
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest Jobs, Admit Cards &amp; Examination Results at a glance
            </p>
          </div>
        </div>

        {/* Mobile Compact Tabs (< md) */}
        <div className="md:hidden space-y-3">
          <div
            role="tablist"
            aria-label="Exam updates categories"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-xl"
          >
            {[
              { id: 'jobs' as const, label: 'लेटेस्ट जॉब्स' },
              { id: 'admit_cards' as const, label: 'एडमिट कार्ड' },
              { id: 'results' as const, label: 'रिजल्ट' }
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={mobileBoardTab === tab.id}
                onClick={() => setMobileBoardTab(tab.id)}
                className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mobileBoardTab === tab.id
                    ? 'bg-[#0f2b5b] text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mobileBoardTab === 'jobs' && (
            <QuickTableCard
              title="नवीनतम सरकारी नौकरी"
              titleEn="Latest Jobs"
              posts={latestJobs}
              accentColor="blue"
              onSelectPost={onSelectPost}
              onViewAll={() => onNavigate('jobs')}
            />
          )}
          {mobileBoardTab === 'admit_cards' && (
            <QuickTableCard
              title="एडमिट कार्ड"
              titleEn="Admit Cards"
              posts={latestAdmitCards}
              accentColor="amber"
              onSelectPost={onSelectPost}
              onViewAll={() => onNavigate('admit-cards')}
            />
          )}
          {mobileBoardTab === 'results' && (
            <QuickTableCard
              title="परीक्षा परिणाम"
              titleEn="Results"
              posts={latestResults}
              accentColor="emerald"
              onSelectPost={onSelectPost}
              onViewAll={() => onNavigate('results')}
            />
          )}
        </div>

        {/* Tablet (2-col) & Desktop (3-col) */}
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          <QuickTableCard
            title="नवीनतम सरकारी नौकरी"
            titleEn="Latest Jobs"
            posts={latestJobs}
            accentColor="blue"
            onSelectPost={onSelectPost}
            onViewAll={() => onNavigate('jobs')}
          />
          <QuickTableCard
            title="एडमिट कार्ड"
            titleEn="Admit Cards"
            posts={latestAdmitCards}
            accentColor="amber"
            onSelectPost={onSelectPost}
            onViewAll={() => onNavigate('admit-cards')}
          />
          <div className="md:col-span-2 lg:col-span-1">
            <QuickTableCard
              title="परीक्षा परिणाम"
              titleEn="Results"
              posts={latestResults}
              accentColor="emerald"
              onSelectPost={onSelectPost}
              onViewAll={() => onNavigate('results')}
            />
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. CLOSING SOON VACANCIES (Asia/Kolkata, Auto-Excludes Expired)
          ========================================================================= */}
      {closingSoonPosts.length > 0 && (
        <section aria-label="Closing Soon Vacancies" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    अंतिम तिथि निकट (Closing Soon Vacancies)
                  </h2>
                  <p className="text-xs text-slate-500">
                    नजदीकी अंतिम तिथि के अनुसार क्रमबद्ध सक्रिय भर्तियां (IST)
                  </p>
                </div>
              </div>
              <a
                href="/jobs?sort=closing_soon"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('jobs?sort=closing_soon');
                }}
                className="text-xs sm:text-sm font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
              >
                सभी देखें →
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {closingSoonPosts.map(({ post, deadline }) => (
                <a
                  key={post.id}
                  href={`/job/${post.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectPost(post.slug);
                  }}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-red-300 bg-slate-50/70 hover:bg-white transition-all flex flex-col justify-between gap-2 group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded ${
                          deadline.status === 'last_day' || deadline.isUrgent
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{deadline.status === 'last_day' ? 'आज अंतिम दिन (Last Day)' : `${deadline.daysLeft} दिन शेष`}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                        {post.applicationLastDate}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-2 leading-snug">
                      {post.titleHindi || post.title}
                    </h3>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200/70">
                    <span className="truncate">{post.organization || 'आधिकारिक भर्ती'}</span>
                    <span className="font-semibold text-[#1d4ed8] shrink-0 ml-2">विवरण →</span>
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
          6. MP GOVERNMENT JOBS (Latest Cards)
          ========================================================================= */}
      {homepageSections?.latestPosts !== false && (
        <section aria-label="MP Government Jobs" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                मध्य प्रदेश सरकारी नौकरी (MP Govt Jobs)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                मध्य प्रदेश शासन, MPPSC, MPESB एवं राज्य विभागों की नवीनतम विज्ञप्तियां
              </p>
            </div>
            <a
              href="/mp-jobs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('mp-jobs');
              }}
              className="text-xs sm:text-sm font-semibold text-[#1d4ed8] hover:text-[#0f2b5b] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>सभी MP जॉब्स</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          {mpJobs.length > 0 || latestJobs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(mpJobs.length > 0 ? mpJobs : latestJobs.slice(0, 6)).map((post) => (
                <JobCard key={post.id} post={post} onSelect={onSelectPost} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
              वर्तमान में कोई प्रकाशित सरकारी नौकरी उपलब्ध नहीं है। नई विज्ञप्ति जारी होते ही यहाँ दिखाई देगी।
            </div>
          )}
        </section>
      )}

      {/* =========================================================================
          7. CENTRAL GOVERNMENT JOBS
          ========================================================================= */}
      {centralJobs.length > 0 && (
        <section aria-label="Central Government Jobs" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                केंद्र सरकार की नौकरियां (Central Govt Jobs)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                SSC, Railway, Banking, UPSC एवं अखिल भारतीय भर्ती अपडेट
              </p>
            </div>
            <a
              href="/central-jobs"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('central-jobs');
              }}
              className="text-xs sm:text-sm font-semibold text-[#1d4ed8] hover:text-[#0f2b5b] inline-flex items-center gap-1 whitespace-nowrap"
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
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              प्रमुख विभाग एवं भर्ती बोर्ड (Popular Departments)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              विभाग के अनुसार भर्ती अधिसूचनाएं और परीक्षा अपडेट देखें
            </p>
          </div>
          <a
            href="/categories"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('categories');
            }}
            className="text-xs sm:text-sm font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
          >
            सभी विभाग →
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {popularDepartments.map((dept) => (
            <a
              key={dept.name}
              href={dept.href}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(dept.route);
              }}
              className="bg-white border border-slate-200 hover:border-[#1d4ed8] rounded-xl p-3.5 transition-colors group flex items-start gap-2.5"
            >
              <Building2 className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] truncate">
                  {dept.name}
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">{dept.sub}</div>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* =========================================================================
          9. UPCOMING EXAM CALENDAR
          ========================================================================= */}
      {homepageSections?.examCalendar !== false && calendarPosts.length > 0 && (
        <section aria-label="Upcoming Exam Calendar" className="max-w-7xl mx-auto px-3 sm:px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    आगामी परीक्षा कैलेंडर (Upcoming Exam Calendar)
                  </h2>
                  <p className="text-xs text-slate-500">
                    आवेदन अंतिम तिथि एवं परीक्षा कार्यक्रम एक नज़र में
                  </p>
                </div>
              </div>
              <a
                href="/exam-calendar"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('exam-calendar');
                }}
                className="text-xs sm:text-sm font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
              >
                पूरा कैलेंडर →
              </a>
            </div>

            {/* Mobile Stacked Calendar Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {calendarPosts.slice(0, 6).map((post) => (
                <a
                  key={post.id}
                  href={`/job/${post.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectPost(post.slug);
                  }}
                  className="py-3 block group"
                >
                  <div className="text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-2">
                    {post.titleHindi || post.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">{post.organization}</div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs tabular-nums">
                    {post.applicationLastDate && (
                      <span className="text-slate-700">
                        अंतिम तिथि: <strong className="text-red-700">{post.applicationLastDate}</strong>
                      </span>
                    )}
                    {post.examDate && (
                      <span className="text-slate-700">
                        परीक्षा: <strong className="text-[#0f2b5b]">{post.examDate}</strong>
                      </span>
                    )}
                  </div>
                </a>
              ))}
            </div>

            {/* Tablet & Desktop Table */}
            <div className="hidden md:block rounded-lg border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">भर्ती / परीक्षा का नाम</th>
                    <th className="py-2.5 px-4">विभाग / आयोग</th>
                    <th className="py-2.5 px-4">अंतिम तिथि</th>
                    <th className="py-2.5 px-4">परीक्षा तिथि</th>
                    <th className="py-2.5 px-4 text-right">विवरण</th>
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
                            onSelectPost(post.slug);
                          }}
                          className="hover:text-[#1d4ed8] line-clamp-1 block"
                        >
                          {post.titleHindi || post.title}
                        </a>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{post.organization || '—'}</td>
                      <td className="py-3 px-4 font-semibold tabular-nums text-red-700">
                        {post.applicationLastDate || '—'}
                      </td>
                      <td className="py-3 px-4 font-medium tabular-nums text-slate-800">
                        {post.examDate || 'घोषित नहीं'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <a
                          href={`/job/${post.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onSelectPost(post.slug);
                          }}
                          className="text-xs font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
                        >
                          विवरण →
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
          10. ANSWER KEYS & SYLLABUS
          ========================================================================= */}
      <section aria-label="Answer Keys and Syllabus" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Answer Keys */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900">उत्तर कुंजी (Answer Keys)</h2>
                </div>
                <a
                  href="/answer-keys"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('answer-keys');
                  }}
                  className="text-xs font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
                >
                  सभी देखें →
                </a>
              </div>

              {latestAnswerKeys.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {latestAnswerKeys.slice(0, 5).map((post) => (
                    <a
                      key={post.id}
                      href={`/job/${post.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectPost(post.slug);
                      }}
                      className="py-2.5 flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-1">
                          {post.titleHindi || post.title}
                        </div>
                        {post.organization && (
                          <div className="text-xs text-slate-500 mt-0.5 truncate">{post.organization}</div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1d4ed8] shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-xs sm:text-sm text-slate-500 text-center">
                  नई उत्तर कुंजी जारी होते ही यहाँ प्रकाशित की जाएगी।
                </p>
              )}
            </div>
          </div>

          {/* Syllabus */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900">परीक्षा पाठ्यक्रम (Syllabus &amp; Pattern)</h2>
                </div>
                <a
                  href="/category/syllabus"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('category/syllabus');
                  }}
                  className="text-xs font-semibold text-[#1d4ed8] hover:underline whitespace-nowrap"
                >
                  सभी देखें →
                </a>
              </div>

              {syllabusPosts.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {syllabusPosts.slice(0, 5).map((post) => (
                    <a
                      key={post.id}
                      href={`/job/${post.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectPost(post.slug);
                      }}
                      className="py-2.5 flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-1">
                          {post.titleHindi || post.title}
                        </div>
                        {post.organization && (
                          <div className="text-xs text-slate-500 mt-0.5 truncate">{post.organization}</div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#1d4ed8] shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-xs sm:text-sm text-slate-500 text-center">
                  परीक्षा पाठ्यक्रम अपडेट होते ही यहाँ उपलब्ध होंगे।
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          11. QUALIFICATION-BASED JOBS (Strictly Derived from Real Post Qualifications)
          ========================================================================= */}
      <section aria-label="Qualification Based Jobs" className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                योग्यता के अनुसार नौकरी खोजें (Jobs by Qualification)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                अपनी शैक्षणिक योग्यता चुनकर उपयुक्त सरकारी भर्तियां देखें
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {qualificationStats.map((q) => (
              <a
                key={q.key}
                href={`/jobs?qualification=${q.key}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`jobs?qualification=${q.key}`);
                }}
                className="p-3 rounded-xl border border-slate-200 hover:border-[#1d4ed8] bg-slate-50/70 hover:bg-blue-50/40 transition-colors text-center group"
              >
                <div className="text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8]">
                  {q.shortLabel}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{q.labelEnglish}</div>
                {q.count > 0 && (
                  <div className="text-[11px] font-semibold text-[#0f2b5b] tabular-nums mt-1.5">
                    {q.count} सक्रिय
                  </div>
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
              <h2 className="text-base sm:text-lg font-bold text-white">
                तुरंत सरकारी नौकरी और रिजल्ट अलर्ट पाएं
              </h2>
              <p className="text-xs sm:text-sm text-blue-100 mt-1">
                आधिकारिक नोटिफिकेशन, एडमिट कार्ड और अंतिम तिथि रिमाइंडर सीधे अपने मोबाइल पर प्राप्त करें।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp चैनल जुड़ें</span>
                </a>
              )}
              {telegramUrl && (
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Telegram चैनल जुड़ें</span>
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
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              परीक्षा तैयारी एवं अभ्यास संसाधन (Exam Preparation Resources)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              प्रतियोगी परीक्षाओं के लिए ओएमआर शीट अभ्यास एवं हिंदी-अंग्रेजी टाइपिंग स्पीड टेस्ट प्लेटफॉर्म
            </p>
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
                    <h3 className="text-base font-bold text-slate-900">OMRWallah</h3>
                    <span className="text-xs text-slate-500">omrwallah.in</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  MPPSC, MPESB, SSC, Police और अन्य प्रतियोगी परीक्षाओं के लिए ऑनलाइन OMR शीट प्रैक्टिस, प्रिंटेबल OMR शीट्स और समयबद्ध मॉक अभ्यास।
                </p>
              </div>
              <div>
                <a
                  href="https://omrwallah.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-[#0f2b5b] hover:bg-[#1d4ed8] text-white rounded-lg text-xs sm:text-sm font-semibold transition-colors"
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
                  <div className="w-10 h-10 rounded-lg bg-[#1d4ed8] text-white flex items-center justify-center shrink-0">
                    <Keyboard className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">TypingWallah</h3>
                    <span className="text-xs text-slate-500">typingwallah.co.in</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  CPCT, MP High Court, Group-4 (सहायक ग्रेड-3), स्टेनो और SSC टाइपिंग टेस्ट के लिए हिंदी (Mangal/Kruti Dev) एवं अंग्रेजी टाइपिंग अभ्यास व स्पीड टेस्ट।
                </p>
              </div>
              <div>
                <a
                  href="https://typingwallah.co.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-[#1d4ed8] hover:bg-[#0f2b5b] text-white rounded-lg text-xs sm:text-sm font-semibold transition-colors"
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
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                मध्य प्रदेश सरकारी नौकरी एवं भर्ती परीक्षाएं: महत्वपूर्ण मार्गदर्शिका
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-2">
                <strong>MP Exam Updates (mpexamupdates.in)</strong> मध्य प्रदेश एवं केंद्र सरकार की भर्ती परीक्षाओं की तैयारी करने वाले उम्मीदवारों के लिए एक स्वच्छ और सुव्यवस्थित सूचना पोर्टल है। यहाँ MPPSC, MPESB (व्यापम), एमपी पुलिस, MP High Court, NHM MP, शिक्षक भर्ती (TET), रेलवे, SSC तथा बैंकिंग से संबंधित आधिकारिक विज्ञप्तियों, पात्रता मानदंड, महत्वपूर्ण तिथियों, एडमिट कार्ड और परीक्षा परिणामों की अद्यतन जानकारी उपलब्ध कराई जाती है।
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <h3 className="text-sm font-bold text-slate-900 mb-1.5">
                  MPPSC एवं MPESB (व्यापम) परीक्षाएं
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  राज्य प्रशासनिक सेवा (डिप्टी कलेक्टर, डीएसपी) हेतु MPPSC तथा पुलिस आरक्षक, पटवारी, वनरक्षक, जेल प्रहरी, ग्रुप-2, ग्रुप-4 और शिक्षक पात्रता परीक्षाओं हेतु MPESB द्वारा नियमित भर्ती परीक्षाएं आयोजित की जाती हैं।
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <h3 className="text-sm font-bold text-slate-900 mb-1.5">
                  आवेदन से पूर्व ध्यान रखने योग्य बातें
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  किसी भी भर्ती में ऑनलाइन आवेदन करने से पहले जीवित मध्य प्रदेश रोजगार पंजीयन, MPESB प्रोफाइल ई-केवाईसी, शैक्षणिक प्रमाण पत्र एवं आधिकारिक नियमपुस्तिका में दी गई आयु सीमा व अंतिम तिथि की जांच अवश्य करें।
                </p>
              </div>
            </div>

            {/* Candidate FAQs */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#1d4ed8]" aria-hidden="true" />
                <span>अक्सर पूछे जाने वाले प्रश्न (FAQs)</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {homepageFaqs.map((faq, idx) => (
                  <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/40">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug mb-1.5">
                      {faq.question}
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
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
