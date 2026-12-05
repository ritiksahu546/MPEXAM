import React, { useEffect, useState, useMemo } from 'react';
import DOMPurify from 'dompurify';
import { Post, Category, AdSlotConfig } from '../../types';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { Disclaimer } from '../common/Disclaimer';
import { ShareButtons } from '../common/ShareButtons';
import { AdSlot } from '../common/AdSlot';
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
  getPostTypeMeta,
  isValidExternalUrl
} from '../../utils/deadlineStatus';
import {
  Calendar,
  Building2,
  Users,
  GraduationCap,
  IndianRupee,
  CheckCircle2,
  Download,
  ExternalLink,
  HelpCircle,
  Clock,
  FileText,
  ChevronDown,
  BookOpen,
  ClipboardList,
  Tag as TagIcon,
  Printer,
  Bookmark,
  AlertCircle,
  XCircle,
  CalendarClock,
  List,
  ClipboardCheck,
  Keyboard
} from 'lucide-react';
import { isJobSaved, toggleJobSaved, BOOKMARKS_EVENT } from '../../utils/bookmarks';
import {
  trackJobDetailView,
  trackApplyOnlineClick,
  trackNotificationOrPdfClick,
  trackOfficialNotificationClick,
  trackPdfDownload,
  trackJobBookmark,
  trackCategoryClick,
  isPdfUrl
} from '../../utils/analytics';

interface Props {
  post: Post;
  relatedPosts: Post[];
  allPosts?: Post[];
  categories: Category[];
  adSlots: AdSlotConfig[];
  onNavigate: (route: string) => void;
  onSelectPost: (slug: string) => void;
}

export const JobDetailView: React.FC<Props> = ({
  post,
  relatedPosts,
  allPosts = [],
  categories,
  adSlots,
  onNavigate,
  onSelectPost
}) => {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [tocOpenMobile, setTocOpenMobile] = useState<boolean>(false);
  const [imageError, setImageError] = useState<boolean>(false);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(() => isJobSaved(post.slug || post.id));
  const lastViewedPostRef = React.useRef<string>('');

  const matchedCategory =
    categories.find(
      c =>
        c.id === post.categoryId ||
        normalizeCategorySlug(c.slug) === normalizeCategorySlug(post.category || post.categoryId)
    ) || categories.find(c => doesPostMatchCategory(post, c, c.slug));

  const categorySlug =
    normalizeCategorySlug(matchedCategory?.slug || post.category || post.categoryId) || 'sarkari-naukri';
  const categoryDisplayName = matchedCategory?.nameHindi || post.categoryName || 'सरकारी भर्ती';

  const typeMeta = getPostTypeMeta(post.postType);
  const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
  const isExpired = deadline.isClosed;

  const validApplyLink = isValidExternalUrl(post.applyLink) ? post.applyLink : undefined;
  const rawNotificationUrl = post.notificationPdf || post.notificationLink;
  const validNotificationUrl = isValidExternalUrl(rawNotificationUrl) ? rawNotificationUrl : undefined;
  const validAdmitCardLink = isValidExternalUrl(post.admitCardLink) ? post.admitCardLink : undefined;
  const validResultLink = isValidExternalUrl(post.resultLink) ? post.resultLink : undefined;
  const validAnswerKeyLink = isValidExternalUrl(post.answerKeyLink) ? post.answerKeyLink : undefined;
  const validOfficialWebsite = isValidExternalUrl(post.officialWebsite) ? post.officialWebsite : undefined;
  const validFeaturedImage = isValidExternalUrl(post.featuredImage) && !imageError ? post.featuredImage : undefined;

  // Determine the single best primary mobile action CTA (never active apply link when closed)
  const primaryMobileCta = useMemo(() => {
    if (post.postType === 'admit_card' && validAdmitCardLink) {
      return { label: 'एडमिट कार्ड डाउनलोड करें', href: validAdmitCardLink, kind: 'admit_card' as const };
    }
    if (post.postType === 'result' && validResultLink) {
      return { label: 'रिजल्ट देखें', href: validResultLink, kind: 'result' as const };
    }
    if (post.postType === 'answer_key' && validAnswerKeyLink) {
      return { label: 'उत्तर कुंजी डाउनलोड करें', href: validAnswerKeyLink, kind: 'answer_key' as const };
    }
    if (validApplyLink && !isExpired) {
      return { label: 'ऑनलाइन आवेदन करें (Apply Online)', href: validApplyLink, kind: 'apply' as const };
    }
    if (validNotificationUrl) {
      return { label: 'नोटिफिकेशन डाउनलोड करें (PDF)', href: validNotificationUrl, kind: 'pdf' as const };
    }
    return null;
  }, [post.postType, validAdmitCardLink, validResultLink, validAnswerKeyLink, validApplyLink, validNotificationUrl, isExpired]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setImageError(false);
    setIsBookmarked(isJobSaved(post.slug || post.id));

    const viewKey = post.id || post.slug;
    if (viewKey && lastViewedPostRef.current !== viewKey) {
      lastViewedPostRef.current = viewKey;
      trackJobDetailView(post, categorySlug, isExpired);
    }

    const handleUpdate = () => setIsBookmarked(isJobSaved(post.slug || post.id));
    window.addEventListener(BOOKMARKS_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKMARKS_EVENT, handleUpdate);
  }, [post, categorySlug, isExpired]);

  const toggleBookmark = () => {
    const newState = toggleJobSaved({ id: post.id, slug: post.slug });
    setIsBookmarked(newState);
    trackJobBookmark(newState ? 'add' : 'remove', 'job_detail', post);
  };

  const getAd = (key: string) => findAdSlot(adSlots, key);

  const canonicalPathUrl = normalizeCanonicalUrl(
    post.canonicalUrl && !post.canonicalUrl.includes('#')
      ? post.canonicalUrl
      : `${DEFAULT_BASE_URL}/job/${post.slug}`
  );

  const primaryTitle = (post.titleHindi || post.title || '').trim();
  const secondaryTitle =
    post.titleHindi &&
    post.title &&
    post.titleHindi.trim().toLowerCase() !== post.title.trim().toLowerCase()
      ? post.title.trim()
      : '';

  const currentPostIndex = allPosts.findIndex(p => p.id === post.id || p.slug === post.slug);
  const prevPost = currentPostIndex > 0 ? allPosts[currentPostIndex - 1] : null;
  const nextPost = currentPostIndex >= 0 && currentPostIndex < allPosts.length - 1 ? allPosts[currentPostIndex + 1] : null;

  // Compact Overview fields — only populated values
  const overviewItems = useMemo(() => {
    const items: Array<{ label: string; value: string; highlight?: 'danger' | 'primary' }> = [];
    if (post.organization) items.push({ label: 'विभाग / संस्था', value: post.organization });
    if (post.vacancy) items.push({ label: 'कुल पद (Vacancy)', value: post.vacancy, highlight: 'primary' });
    if (post.qualification) items.push({ label: 'शैक्षणिक योग्यता', value: post.qualification });
    if (post.ageLimit) items.push({ label: 'आयु सीमा', value: post.ageLimit });
    if (post.salary) items.push({ label: 'वेतनमान (Salary)', value: post.salary });
    if (post.applicationLastDate) {
      items.push({
        label: 'आवेदन अंतिम तिथि',
        value: post.applicationLastDate,
        highlight: isExpired ? undefined : 'danger'
      });
    }
    if (post.examDate) items.push({ label: 'परीक्षा तिथि', value: post.examDate });
    if (post.location) items.push({ label: 'कार्य स्थल', value: post.location });
    return items;
  }, [post, isExpired]);

  const hasAnyDates = Boolean(post.applicationStartDate || post.applicationLastDate || post.examDate);
  const hasAnyLinks = Boolean(
    validApplyLink ||
      validNotificationUrl ||
      validAdmitCardLink ||
      validResultLink ||
      validAnswerKeyLink ||
      validOfficialWebsite
  );

  // Build Table of Contents dynamically from real populated sections
  const tocItems = useMemo(() => {
    const list: Array<{ id: string; label: string }> = [];
    if (hasAnyDates) list.push({ id: 'dates-heading', label: 'महत्वपूर्ण तिथियां' });
    if (post.applicationFee) list.push({ id: 'fee-heading', label: 'आवेदन शुल्क' });
    if (post.vacancy || post.qualification) list.push({ id: 'eligibility-heading', label: 'पद एवं पात्रता' });
    if (post.ageLimit || post.salary) list.push({ id: 'age-salary-heading', label: 'आयु सीमा व वेतनमान' });
    if (post.selectionProcess) list.push({ id: 'selection-heading', label: 'चयन प्रक्रिया' });
    if (post.examPattern) list.push({ id: 'pattern-heading', label: 'परीक्षा पैटर्न' });
    if (post.syllabus) list.push({ id: 'syllabus-heading', label: 'पाठ्यक्रम (Syllabus)' });
    if (post.documentsRequired) list.push({ id: 'documents-heading', label: 'आवश्यक दस्तावेज' });
    if (post.content) list.push({ id: 'details-heading', label: 'विस्तृत जानकारी' });
    if (post.howToApply) list.push({ id: 'apply-instructions-heading', label: 'आवेदन कैसे करें' });
    if (hasAnyLinks) list.push({ id: 'important-links-heading', label: 'आधिकारिक लिंक' });
    if (post.faqs && post.faqs.length > 0) list.push({ id: 'faq-heading', label: 'FAQs' });
    return list;
  }, [post, hasAnyDates, hasAnyLinks]);

  // Contextually detect if typing practice is especially relevant
  const isTypingRelevant = useMemo(() => {
    const text = [post.title, post.titleHindi, post.qualification, post.selectionProcess, post.examPattern, post.syllabus]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return /typing|cpct|steno|stenographer|clerk|assistant grade|group 4|group-4|high court|data entry|टाइपिंग|स्टेनो|सहायक ग्रेड/.test(
      text
    );
  }, [post]);

  const statusVisual = (() => {
    switch (deadline.status) {
      case 'last_day':
        return {
          cls: 'bg-red-50 text-red-800 border-red-200',
          icon: <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />,
          label: 'आज अंतिम दिन (Last Day)'
        };
      case 'closing_soon':
        return {
          cls: deadline.isUrgent ? 'bg-red-50 text-red-800 border-red-200' : 'bg-amber-50 text-amber-900 border-amber-200',
          icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: deadline.labelHindi
        };
      case 'upcoming':
        return {
          cls: 'bg-blue-50 text-[#0f2b5b] border-blue-200',
          icon: <CalendarClock className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" aria-hidden="true" />,
          label: deadline.labelHindi
        };
      case 'closed':
        return {
          cls: 'bg-slate-100 text-slate-700 border-slate-300',
          icon: <XCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />,
          label: 'आवेदन बंद (Closed)'
        };
      case 'active':
        return {
          cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />,
          label: 'सक्रिय (Active)'
        };
      default:
        return {
          cls: 'bg-slate-100 text-slate-700 border-slate-200',
          icon: <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />,
          label: 'तिथि घोषित नहीं'
        };
    }
  })();

  const formattedUpdatedDate = (() => {
    const raw = post.updatedAt || post.publishedAt || post.createdAt;
    if (!raw) return '';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  })();

  return (
    <div className={`max-w-7xl mx-auto px-3 sm:px-4 space-y-5 ${primaryMobileCta ? 'pb-16 md:pb-0' : ''}`}>
      {/* Dynamic SEO Head & Structured Data (Never emits JobPosting for expired vacancies) */}
      <SEOHead
        title={post.seoTitle || primaryTitle}
        description={
          post.seoDescription ||
          post.excerpt ||
          `${primaryTitle} - पात्रता, आयु सीमा, चयन प्रक्रिया, महत्वपूर्ण तिथियां, आवेदन शुल्क एवं आधिकारिक अधिसूचना।`
        }
        keywords={
          post.focusKeyword
            ? `${post.focusKeyword}, ${post.secondaryKeywords || ''}, ${post.organization || ''}`
            : (post.tags || []).join(', ')
        }
        canonicalUrl={canonicalPathUrl}
        ogType="article"
        ogImage={post.featuredImage}
        publishedTime={post.publishedAt || post.createdAt}
        modifiedTime={post.updatedAt || post.publishedAt || post.createdAt}
        breadcrumbs={[
          { name: 'होम', item: `${DEFAULT_BASE_URL}/` },
          { name: categoryDisplayName, item: `${DEFAULT_BASE_URL}/category/${categorySlug}` },
          { name: primaryTitle, item: canonicalPathUrl }
        ]}
        faqs={post.faqs}
        jobPosting={
          post.postType === 'job' && !isExpired
            ? {
                title: post.title,
                description: post.excerpt || post.title,
                datePosted: post.publishedAt || post.createdAt,
                validThrough: post.applicationLastDate,
                organization: post.organization || 'Government of Madhya Pradesh',
                officialWebsite: post.officialWebsite,
                location: post.location,
                salary: post.salary,
                employmentType: post.employmentType
              }
            : undefined
        }
      />

      {/* Breadcrumbs */}
      <Breadcrumbs
        items={[
          { label: categoryDisplayName, href: `category/${categorySlug}` },
          { label: primaryTitle }
        ]}
        onNavigate={onNavigate}
      />

      {/* Top Article Ad */}
      <AdSlot slot={getAd('article_before')} />

      {/* Main 2-Column Institutional Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Article Column */}
        <article className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-2xs p-4 sm:p-6 md:p-7 space-y-6 min-w-0">
          {/* Header Block */}
          <header className="border-b border-slate-200 pb-5 space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
              <a
                href={`/category/${categorySlug}`}
                onClick={(e) => {
                  e.preventDefault();
                  trackCategoryClick(categorySlug, categoryDisplayName, 'job_detail_badge');
                  onNavigate(`category/${categorySlug}`);
                }}
                className="font-bold uppercase tracking-wider text-[#1d4ed8] hover:underline"
              >
                {categoryDisplayName}
              </a>
              <span className="text-slate-300" aria-hidden="true">•</span>
              <span className={`font-semibold ${typeMeta.accentTextClass}`}>{typeMeta.labelHindi}</span>
              {(post.postType === 'job' || post.postType === 'admission' || post.applicationLastDate) && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-semibold ${statusVisual.cls}`}
                >
                  {statusVisual.icon}
                  <span>{statusVisual.label}</span>
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 leading-snug">
              {primaryTitle}
            </h1>

            {secondaryTitle && (
              <p className="text-sm sm:text-base text-slate-600 font-medium leading-snug">
                {secondaryTitle}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {post.organization && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>{post.organization}</span>
                  </span>
                )}
                {formattedUpdatedDate && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>अपडेट: {formattedUpdatedDate}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={toggleBookmark}
                  aria-pressed={isBookmarked}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    isBookmarked
                      ? 'bg-[#0f2b5b] text-white border-[#0f2b5b]'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-white text-white' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span>{isBookmarked ? 'सुरक्षित' : 'सेव करें'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[36px] px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span className="hidden sm:inline">प्रिंट</span>
                </button>
              </div>
            </div>
          </header>

          {/* Featured Image (Only if valid URL) */}
          {validFeaturedImage && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/9]">
              <img
                src={validFeaturedImage}
                alt={primaryTitle}
                onError={() => setImageError(true)}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* Excerpt */}
          {post.excerpt && (
            <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-4">
              {post.excerpt}
            </p>
          )}

          {/* Closed Application Notice */}
          {isExpired && (post.postType === 'job' || post.postType === 'admission') && (
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 text-xs sm:text-sm text-slate-700 flex items-start gap-2.5">
              <XCircle className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong>आवेदन प्रक्रिया समाप्त (Application Closed):</strong> इस भर्ती के लिए ऑनलाइन आवेदन की अंतिम तिथि ({post.applicationLastDate}) समाप्त हो चुकी है। यह पृष्ठ केवल संदर्भ, सिलेबस और परीक्षा जानकारी के लिए उपलब्ध है।
              </p>
            </div>
          )}

          {/* Compact Overview Definition Grid (Meaningful Fields Only) */}
          {overviewItems.length > 0 && (
            <section aria-label="Recruitment Overview" className="bg-slate-50 rounded-xl border border-slate-200 p-4">
              <h2 className="text-sm font-bold text-slate-900 mb-3">संक्षिप्त विवरण (Key Highlights)</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                {overviewItems.map((item) => (
                  <div key={item.label} className="bg-white rounded-lg border border-slate-200/80 p-3">
                    <dt className="text-[11px] font-semibold text-slate-500">{item.label}</dt>
                    <dd
                      className={`font-bold mt-0.5 tabular-nums leading-snug ${
                        item.highlight === 'danger'
                          ? 'text-red-700'
                          : item.highlight === 'primary'
                            ? 'text-[#0f2b5b]'
                            : 'text-slate-900'
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Collapsible / Quick Table of Contents */}
          {tocItems.length >= 3 && (
            <nav aria-label="Table of Contents" className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 no-print">
              <button
                type="button"
                onClick={() => setTocOpenMobile(prev => !prev)}
                aria-expanded={tocOpenMobile}
                className="w-full flex items-center justify-between text-xs sm:text-sm font-bold text-slate-900 md:cursor-default cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <List className="w-4 h-4 text-[#1d4ed8]" aria-hidden="true" />
                  <span>इस पृष्ठ की विषय-सूची (Quick Navigation)</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 md:hidden transition-transform ${tocOpenMobile ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <div className={`${tocOpenMobile ? 'flex' : 'hidden md:flex'} flex-wrap gap-2 mt-3 pt-2.5 border-t border-slate-200`}>
                {tocItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="text-xs font-medium text-[#0f2b5b] hover:text-[#1d4ed8] bg-white hover:bg-blue-50 border border-slate-200 px-2.5 py-1.5 rounded-lg transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </nav>
          )}

          {/* Primary Top Action Buttons (Valid Links Only; Respects Closed Status) */}
          {((validApplyLink && !isExpired) || validNotificationUrl || validAdmitCardLink || validResultLink) && (
            <div className="flex flex-wrap items-center gap-2.5 no-print">
              {validApplyLink && !isExpired && (
                <a
                  href={validApplyLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackApplyOnlineClick(post, 'job_detail_top_cta')}
                  className="flex-1 min-w-[180px] min-h-[44px] px-4 py-2.5 bg-[#0f2b5b] hover:bg-[#1d4ed8] text-white font-semibold rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>ऑनलाइन आवेदन करें (Apply Online)</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              )}
              {validNotificationUrl && (
                <a
                  href={validNotificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackNotificationOrPdfClick(post, validNotificationUrl, 'job_detail_top_cta')}
                  className="flex-1 min-w-[180px] min-h-[44px] px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 font-semibold rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                  <span>आधिकारिक नोटिफिकेशन (PDF)</span>
                </a>
              )}
            </div>
          )}

          {/* Section 1: Important Dates */}
          {hasAnyDates && (
            <section aria-labelledby="dates-heading" className="space-y-2.5">
              <h2 id="dates-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>महत्वपूर्ण तिथियां (Important Dates)</span>
              </h2>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">विवरण (Event)</th>
                      <th className="py-2.5 px-4">तिथि (Date)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {post.applicationStartDate && (
                      <tr>
                        <td className="py-2.5 px-4 text-slate-700">आवेदन प्रारंभ तिथि (Start Date)</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900 tabular-nums">{post.applicationStartDate}</td>
                      </tr>
                    )}
                    {post.applicationLastDate && (
                      <tr className={isExpired ? 'bg-slate-50' : 'bg-red-50/40'}>
                        <td className="py-2.5 px-4 text-slate-700">आवेदन अंतिम तिथि (Last Date)</td>
                        <td className={`py-2.5 px-4 font-bold tabular-nums ${isExpired ? 'text-slate-600' : 'text-red-700'}`}>
                          {post.applicationLastDate} {isExpired ? '(समाप्त)' : ''}
                        </td>
                      </tr>
                    )}
                    {post.examDate && (
                      <tr>
                        <td className="py-2.5 px-4 text-slate-700">परीक्षा तिथि (Exam Date)</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900 tabular-nums">{post.examDate}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 2: Application Fee */}
          {post.applicationFee && (
            <section aria-labelledby="fee-heading" className="space-y-2">
              <h2 id="fee-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>आवेदन शुल्क (Application Fee)</span>
              </h2>
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.applicationFee}
              </div>
            </section>
          )}

          {/* Middle Article Ad */}
          <AdSlot slot={getAd('article_middle')} />

          {/* Section 3: Eligibility & Vacancy */}
          {(post.vacancy || post.qualification) && (
            <section aria-labelledby="eligibility-heading" className="space-y-2.5">
              <h2 id="eligibility-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>पद विवरण एवं शैक्षणिक योग्यता (Vacancy &amp; Eligibility)</span>
              </h2>
              <div className="table-responsive rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">पद / परीक्षा</th>
                      {post.vacancy && <th className="py-2.5 px-4">कुल पद</th>}
                      {post.qualification && <th className="py-2.5 px-4">न्यूनतम योग्यता</th>}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-slate-900">{primaryTitle}</td>
                      {post.vacancy && <td className="py-3 px-4 font-bold text-[#0f2b5b] tabular-nums">{post.vacancy}</td>}
                      {post.qualification && <td className="py-3 px-4 text-slate-700">{post.qualification}</td>}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 4: Age Limit & Salary */}
          {(post.ageLimit || post.ageRelaxation || post.salary) && (
            <section aria-labelledby="age-salary-heading" className="space-y-2.5">
              <h2 id="age-salary-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>आयु सीमा एवं वेतनमान (Age Limit &amp; Salary)</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {(post.ageLimit || post.ageRelaxation) && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5">
                    <h3 className="font-bold text-slate-900 text-sm">आयु सीमा (Age Limit)</h3>
                    {post.ageLimit && <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{post.ageLimit}</p>}
                    {post.ageRelaxation && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200/70">
                        {post.ageRelaxation}
                      </p>
                    )}
                  </div>
                )}
                {post.salary && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5">
                    <h3 className="font-bold text-slate-900 text-sm">वेतनमान (Pay Scale)</h3>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{post.salary}</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Section 5: Selection Process */}
          {post.selectionProcess && (
            <section aria-labelledby="selection-heading" className="space-y-2">
              <h2 id="selection-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>चयन प्रक्रिया (Selection Process)</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.selectionProcess}
              </div>
            </section>
          )}

          {/* Section 6: Exam Pattern */}
          {post.examPattern && (
            <section aria-labelledby="pattern-heading" className="space-y-2">
              <h2 id="pattern-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>परीक्षा पैटर्न (Exam Pattern)</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.examPattern}
              </div>
            </section>
          )}

          {/* Section 7: Syllabus */}
          {post.syllabus && (
            <section aria-labelledby="syllabus-heading" className="space-y-2">
              <h2 id="syllabus-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>पाठ्यक्रम विवरण (Syllabus)</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.syllabus}
              </div>
            </section>
          )}

          {/* Section 8: Documents Required */}
          {post.documentsRequired && (
            <section aria-labelledby="documents-heading" className="space-y-2">
              <h2 id="documents-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>आवश्यक दस्तावेज (Required Documents)</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.documentsRequired}
              </div>
            </section>
          )}

          {/* Section 9: Detailed Content */}
          {post.content && (
            <section aria-labelledby="details-heading" className="space-y-2.5">
              <h2 id="details-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>विस्तृत जानकारी (Detailed Overview)</span>
              </h2>
              {post.content.includes('<') ? (
                <div
                  onClick={(e) => {
                    const anchor = (e.target as HTMLElement)?.closest('a');
                    if (anchor && anchor.href && isPdfUrl(anchor.href)) {
                      trackPdfDownload(post, anchor.href, 'content_pdf', 'job_detail_content');
                    }
                  }}
                  className="text-sm text-slate-800 leading-relaxed overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_table]:border [&_table]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2.5 [&_th]:border [&_th]:border-slate-300 [&_td]:p-2.5 [&_td]:border [&_td]:border-slate-300 [&_h2]:text-base [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_a]:text-[#1d4ed8] [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(post.content) }}
                />
              ) : (
                <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {post.content}
                </div>
              )}
            </section>
          )}

          {/* Section 10: How to Apply */}
          {post.howToApply && (
            <section aria-labelledby="apply-instructions-heading" className="space-y-2">
              <h2 id="apply-instructions-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>ऑनलाइन आवेदन कैसे करें (How to Apply)</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.howToApply}
              </div>
            </section>
          )}

          {/* Section 11: Official Important Links Table */}
          {hasAnyLinks && (
            <section aria-labelledby="important-links-heading" className="pt-1">
              <div className="bg-[#0f2b5b] text-white px-4 py-3 rounded-t-xl">
                <h2 id="important-links-heading" className="anchor-offset text-base font-bold text-white">
                  महत्वपूर्ण आधिकारिक लिंक (Important Official Links)
                </h2>
              </div>
              <div className="rounded-b-xl border border-t-0 border-slate-200 overflow-hidden bg-white">
                <table className="w-full text-left text-xs sm:text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {validApplyLink && (
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          ऑनलाइन आवेदन (Apply Online)
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isExpired ? (
                            <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-600 font-semibold px-3 py-1.5 rounded-lg text-xs border border-slate-200">
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>आवेदन बंद (Closed)</span>
                            </span>
                          ) : (
                            <a
                              href={validApplyLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackApplyOnlineClick(post, 'job_detail_links_table')}
                              className="inline-flex items-center gap-1.5 bg-[#0f2b5b] hover:bg-[#1d4ed8] text-white font-semibold px-3.5 py-2 rounded-lg text-xs transition-colors whitespace-nowrap"
                            >
                              <span>आवेदन करें</span>
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </td>
                      </tr>
                    )}

                    {validNotificationUrl && (
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          आधिकारिक नोटिफिकेशन (Notification PDF)
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={validNotificationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => trackNotificationOrPdfClick(post, validNotificationUrl, 'job_detail_links_table')}
                            className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3.5 py-2 rounded-lg text-xs transition-colors whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>डाउनलोड PDF</span>
                          </a>
                        </td>
                      </tr>
                    )}

                    {validAdmitCardLink && (
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          प्रवेश पत्र डाउनलोड (Admit Card)
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={validAdmitCardLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (isPdfUrl(validAdmitCardLink)) {
                                trackPdfDownload(post, validAdmitCardLink, 'admit_card_pdf', 'job_detail_links_table');
                              } else {
                                trackOfficialNotificationClick(post, validAdmitCardLink, 'admit_card', 'job_detail_links_table');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white font-semibold px-3.5 py-2 rounded-lg text-xs transition-colors whitespace-nowrap"
                          >
                            <span>एडमिट कार्ड</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </td>
                      </tr>
                    )}

                    {validResultLink && (
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          परीक्षा परिणाम (Result)
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={validResultLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (isPdfUrl(validResultLink)) {
                                trackPdfDownload(post, validResultLink, 'result_pdf', 'job_detail_links_table');
                              } else {
                                trackOfficialNotificationClick(post, validResultLink, 'result', 'job_detail_links_table');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3.5 py-2 rounded-lg text-xs transition-colors whitespace-nowrap"
                          >
                            <span>रिजल्ट देखें</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </td>
                      </tr>
                    )}

                    {validAnswerKeyLink && (
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          उत्तर कुंजी (Answer Key)
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={validAnswerKeyLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (isPdfUrl(validAnswerKeyLink)) {
                                trackPdfDownload(post, validAnswerKeyLink, 'answer_key_pdf', 'job_detail_links_table');
                              } else {
                                trackOfficialNotificationClick(post, validAnswerKeyLink, 'answer_key', 'job_detail_links_table');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white font-semibold px-3.5 py-2 rounded-lg text-xs transition-colors whitespace-nowrap"
                          >
                            <span>उत्तर कुंजी</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </td>
                      </tr>
                    )}

                    {validOfficialWebsite && (
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          आधिकारिक वेबसाइट (Official Website)
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={validOfficialWebsite}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              trackOfficialNotificationClick(post, validOfficialWebsite, 'official_website', 'job_detail_links_table')
                            }
                            className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3.5 py-2 rounded-lg text-xs border border-slate-200 transition-colors whitespace-nowrap"
                          >
                            <span>वेबसाइट खोलें</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Contextual Exam Preparation Resources (OMRWallah & TypingWallah) */}
          <section aria-label="Exam Practice Resources" className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 no-print">
            <h3 className="text-sm font-bold text-slate-900">
              इस परीक्षा की तैयारी के लिए उपयोगी अभ्यास संसाधन
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href="https://omrwallah.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 bg-white hover:border-[#1d4ed8] border border-slate-200 rounded-lg flex items-start gap-2.5 transition-colors group"
              >
                <ClipboardCheck className="w-4 h-4 text-[#0f2b5b] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 group-hover:text-[#1d4ed8] flex items-center gap-1">
                    <span>OMRWallah — OMR Sheet Practice</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ऑनलाइन एवं प्रिंटेबल OMR शीट अभ्यास
                  </p>
                </div>
              </a>
              <a
                href="https://typingwallah.co.in/"
                target="_blank"
                rel="noopener noreferrer"
                className={`p-3 bg-white hover:border-[#1d4ed8] border rounded-lg flex items-start gap-2.5 transition-colors group ${
                  isTypingRelevant ? 'border-[#1d4ed8]/50' : 'border-slate-200'
                }`}
              >
                <Keyboard className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 group-hover:text-[#1d4ed8] flex items-center gap-1">
                    <span>TypingWallah — Typing Speed Test</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    हिंदी व अंग्रेजी सरकारी टाइपिंग टेस्ट अभ्यास
                  </p>
                </div>
              </a>
            </div>
          </section>

          {/* FAQs */}
          {post.faqs && post.faqs.length > 0 && (
            <section aria-labelledby="faq-heading" className="space-y-3 pt-4 border-t border-slate-200">
              <h2 id="faq-heading" className="anchor-offset text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                <span>अक्सर पूछे जाने वाले प्रश्न (FAQs)</span>
              </h2>
              <div className="space-y-2">
                {post.faqs.map((faq, index) => {
                  const isOpen = openFaqIndex === index;
                  return (
                    <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                        className="w-full text-left p-3.5 flex items-center justify-between gap-3 font-semibold text-xs sm:text-sm text-slate-900 hover:text-[#1d4ed8] cursor-pointer"
                      >
                        <span>Q{index + 1}. {faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-[#1d4ed8]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="px-3.5 pb-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-200/60 pt-2.5 bg-white">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Share Buttons */}
          <div className="no-print">
            <ShareButtons title={primaryTitle} url={`job/${post.slug}`} postSlug={post.slug} />
          </div>

          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <TagIcon className="w-3.5 h-3.5 text-[#1d4ed8]" aria-hidden="true" />
                <span>संबंधित विषय (Tags):</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {post.tags.map((t) => (
                  <a
                    key={t}
                    href={`/tag/${encodeURIComponent(t)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`tag/${encodeURIComponent(t)}`);
                    }}
                    className="px-2.5 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1d4ed8] rounded-lg text-xs font-medium border border-slate-200 transition-colors"
                  >
                    #{t}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Official Disclaimer */}
          <Disclaimer />

          {/* After Article Ad */}
          <AdSlot slot={getAd('article_after')} />
        </article>

        {/* Desktop Sticky Sidebar */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 no-print">
          {/* Quick Action Summary Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              त्वरित सारांश (Quick Summary)
            </h2>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">स्थिति:</dt>
                <dd className="font-semibold text-slate-900">{statusVisual.label}</dd>
              </div>
              {post.applicationLastDate && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">अंतिम तिथि:</dt>
                  <dd className={`font-bold tabular-nums ${isExpired ? 'text-slate-600' : 'text-red-700'}`}>
                    {post.applicationLastDate}
                  </dd>
                </div>
              )}
              {post.vacancy && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">कुल पद:</dt>
                  <dd className="font-bold text-[#0f2b5b] tabular-nums">{post.vacancy}</dd>
                </div>
              )}
            </dl>
            <div className="space-y-2 pt-2">
              {validApplyLink && !isExpired && (
                <a
                  href={validApplyLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackApplyOnlineClick(post, 'job_detail_top_cta')}
                  className="w-full min-h-[40px] bg-[#0f2b5b] hover:bg-[#1d4ed8] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>ऑनलाइन आवेदन करें</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
              {validNotificationUrl && (
                <a
                  href={validNotificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackNotificationOrPdfClick(post, validNotificationUrl, 'job_detail_top_cta')}
                  className="w-full min-h-[40px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>नोटिफिकेशन डाउनलोड (PDF)</span>
                </a>
              )}
            </div>
          </div>

          {/* Sidebar Ad */}
          <AdSlot slot={getAd('sidebar_ad')} />

          {/* Related Updates in Sidebar */}
          {relatedPosts.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">संबंधित भर्तियां एवं अपडेट</h2>
                <a
                  href={`/category/${categorySlug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`category/${categorySlug}`);
                  }}
                  className="text-xs font-semibold text-[#1d4ed8] hover:underline"
                >
                  सभी →
                </a>
              </div>
              <div className="divide-y divide-slate-100">
                {relatedPosts.slice(0, 5).map((rel) => (
                  <a
                    key={rel.id}
                    href={`/job/${rel.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectPost(rel.slug);
                    }}
                    className="py-2.5 block group"
                  >
                    <div className="text-xs font-semibold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-2 leading-snug">
                      {rel.titleHindi || rel.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {rel.organization || rel.categoryName}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Previous & Next Navigation */}
      {(prevPost || nextPost) && (
        <nav aria-label="Previous and Next Updates" className="grid grid-cols-1 sm:grid-cols-2 gap-3 no-print">
          {prevPost ? (
            <a
              href={`/job/${prevPost.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectPost(prevPost.slug);
              }}
              className="bg-white p-4 rounded-xl border border-slate-200 hover:border-[#1d4ed8] transition-colors block group"
            >
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                ← पिछला अपडेट
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-2 block">
                {prevPost.titleHindi || prevPost.title}
              </span>
            </a>
          ) : (
            <div className="hidden sm:block" />
          )}

          {nextPost ? (
            <a
              href={`/job/${nextPost.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectPost(nextPost.slug);
              }}
              className="bg-white p-4 rounded-xl border border-slate-200 hover:border-[#1d4ed8] transition-colors block sm:text-right group"
            >
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                अगला अपडेट →
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#1d4ed8] line-clamp-2 block">
                {nextPost.titleHindi || nextPost.title}
              </span>
            </a>
          ) : (
            <div className="hidden sm:block" />
          )}
        </nav>
      )}

      {/* Mobile Sticky Primary Action Bar (Sits cleanly above MobileBottomNav without overlap) */}
      {primaryMobileCta && (
        <div className="md:hidden fixed bottom-[58px] left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 shadow-sm no-print">
          <a
            href={primaryMobileCta.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (primaryMobileCta.kind === 'apply') {
                trackApplyOnlineClick(post, 'job_detail_top_cta');
              } else if (primaryMobileCta.kind === 'pdf') {
                trackNotificationOrPdfClick(post, primaryMobileCta.href, 'job_detail_top_cta');
              } else {
                trackOfficialNotificationClick(post, primaryMobileCta.href, primaryMobileCta.kind, 'job_detail_top_cta');
              }
            }}
            className="w-full min-h-[42px] bg-[#0f2b5b] hover:bg-[#1d4ed8] text-white font-semibold rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2"
          >
            <span>{primaryMobileCta.label}</span>
            <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
};
