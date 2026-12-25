import React, { useEffect, useState, useMemo } from 'react';
import DOMPurify from 'dompurify';
import { Post, Category, AdSlotConfig } from '../../types';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { Disclaimer } from '../common/Disclaimer';
import { ShareButtons } from '../common/ShareButtons';
import { AdSlot } from '../common/AdSlot';
import { SEOHead } from '../common/SEOHead';
import { JobCard } from '../cards/JobCard';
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
  isValidExternalUrl,
  isDistinctExternalUrl,
  nonEmptyRealValue
} from '../../utils/deadlineStatus';
import {
  isEligibleJobPosting,
  isNationalJobPost,
  resolveEmploymentType
} from '../../utils/jobPostingSchema';
import { INITIAL_CATEGORIES } from '../../data/initialData';
import { getRelevantRelatedPosts } from '../../utils/relatedPosts';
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
  trackApplyLinkClick,
  trackAdmitCardClick,
  trackResultClick,
  trackAnswerKeyClick,
  trackNotificationPdfClick,
  trackOfficialNotificationClick,
  trackPdfDownload,
  trackJobBookmark,
  trackCategoryClick,
  trackJobCardClick,
  trackOmrWallahReferral,
  trackTypingWallahReferral,
  JobActionLocation,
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

type PrimaryActionKind = 'apply' | 'admit_card' | 'result' | 'answer_key' | 'pdf' | 'official_website';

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

  const typeMeta = getPostTypeMeta(post.postType);
  const effectiveCategories = categories.length > 0 ? categories : INITIAL_CATEGORIES;
  const matchedCategory =
    effectiveCategories.find(
      c =>
        c.id === post.categoryId ||
        normalizeCategorySlug(c.slug || c.id) === normalizeCategorySlug(post.categoryId || post.category)
    ) || effectiveCategories.find(c => doesPostMatchCategory(post, c, c.slug || c.id));

  const categorySlug =
    normalizeCategorySlug(matchedCategory?.slug || post.categoryId || post.category) || 'sarkari-naukri';
  const categoryDisplayName =
    matchedCategory?.nameHindi?.trim() ||
    matchedCategory?.nameEnglish?.trim() ||
    (post.categoryName || '').trim() ||
    (post.category || '').trim() ||
    typeMeta.labelHindi ||
    'सरकारी भर्ती';

  const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
  const isExpired = deadline.isClosed;
  const isAdmitCard = post.postType === 'admit_card';
  const isResult = post.postType === 'result';
  const isAnswerKey = post.postType === 'answer_key';
  const isPyq = post.postType === 'previous_paper';
  const isSyllabus = post.postType === 'syllabus';
  const isJobOrAdmission = post.postType === 'job' || post.postType === 'admission';
  const isExamCalendarCategory =
    categorySlug === 'exam-calendar' ||
    normalizeCategorySlug(post.categoryId) === 'exam-calendar' ||
    normalizeCategorySlug(post.category) === 'exam-calendar' ||
    (post.categoryName || '').trim() === 'परीक्षा कैलेंडर' ||
    (post.categoryName || '').trim().toLowerCase() === 'exam calendar';

  // Filter placeholder strings ("लागू नहीं", "N/A", "-", etc.) and hide recruitment-only fields on PYQ & Syllabus guide pages
  const realVacancy = isPyq || isSyllabus ? '' : nonEmptyRealValue(post.vacancy);
  const realQualification = nonEmptyRealValue(post.qualification);
  const realAgeLimit = isPyq ? '' : nonEmptyRealValue(post.ageLimit);
  const realAgeRelaxation = isPyq ? '' : nonEmptyRealValue(post.ageRelaxation);
  const realApplicationFee = isPyq ? '' : nonEmptyRealValue(post.applicationFee);
  const realStartDate = isPyq || isSyllabus ? '' : nonEmptyRealValue(post.applicationStartDate);
  const realLastDate = isPyq || isSyllabus ? '' : nonEmptyRealValue(post.applicationLastDate);
  const realExamDate = nonEmptyRealValue(post.examDate);
  const realHowToApply = isPyq ? '' : nonEmptyRealValue(post.howToApply);
  const realLocation = isPyq ? '' : nonEmptyRealValue(post.location);

  // Show salary ONLY when genuinely verified in post data (never on PYQs or placeholder labels)
  const verifiedSalary = useMemo(() => {
    if (isPyq) return '';
    return nonEmptyRealValue(post.salary);
  }, [isPyq, post.salary]);

  // Strictly validate every CTA URL so it can NEVER link back to the current page (hide applyLink on PYQs)
  const validApplyLink =
    !isPyq && isDistinctExternalUrl(post.applyLink, post.slug) ? post.applyLink : undefined;
  const rawNotificationUrl = post.notificationPdf || post.notificationLink;
  const validNotificationUrl = isDistinctExternalUrl(rawNotificationUrl, post.slug)
    ? rawNotificationUrl
    : undefined;
  const validAdmitCardLink = isDistinctExternalUrl(post.admitCardLink, post.slug)
    ? post.admitCardLink
    : undefined;
  const validResultLink = isDistinctExternalUrl(post.resultLink, post.slug)
    ? post.resultLink
    : undefined;
  const validAnswerKeyLink = isDistinctExternalUrl(post.answerKeyLink, post.slug)
    ? post.answerKeyLink
    : undefined;
  const validOfficialWebsite = isDistinctExternalUrl(post.officialWebsite, post.slug)
    ? post.officialWebsite
    : undefined;
  const validOfficialSourceUrl = isDistinctExternalUrl(post.officialSourceUrl, post.slug)
    ? post.officialSourceUrl
    : validOfficialWebsite;
  const validFeaturedImage =
    isValidExternalUrl(post.featuredImage) && !imageError ? post.featuredImage : undefined;

  // Context-aware primary CTA strictly aligned to post type (never links to same page)
  const primaryAction = useMemo<{
    label: string;
    href: string;
    kind: PrimaryActionKind;
  } | null>(() => {
    if (isAdmitCard) {
      const target = validAdmitCardLink || validNotificationUrl || validOfficialWebsite;
      if (target) {
        return {
          label: 'एडमिट कार्ड डाउनलोड करें (Download Admit Card)',
          href: target,
          kind: 'admit_card'
        };
      }
      return null;
    }

    if (isResult) {
      const target = validResultLink || validNotificationUrl || validOfficialWebsite;
      if (target) {
        return {
          label: 'रिजल्ट देखें (Check Result)',
          href: target,
          kind: 'result'
        };
      }
      return null;
    }

    if (isAnswerKey) {
      const target = validAnswerKeyLink || validNotificationUrl || validOfficialWebsite;
      if (target) {
        return {
          label: 'उत्तर कुंजी डाउनलोड करें (Download Answer Key)',
          href: target,
          kind: 'answer_key'
        };
      }
      return null;
    }

    if (isJobOrAdmission && validApplyLink && !isExpired) {
      return {
        label: 'ऑनलाइन आवेदन करें (Apply Online)',
        href: validApplyLink,
        kind: 'apply'
      };
    }

    if (validNotificationUrl) {
      return {
        label: isExamCalendarCategory
          ? 'MPESB परीक्षा कैलेंडर'
          : 'आधिकारिक नोटिफिकेशन डाउनलोड (PDF)',
        href: validNotificationUrl,
        kind: 'pdf'
      };
    }

    if (validOfficialWebsite) {
      return {
        label: 'आधिकारिक वेबसाइट खोलें',
        href: validOfficialWebsite,
        kind: 'official_website'
      };
    }

    return null;
  }, [
    isAdmitCard,
    isResult,
    isAnswerKey,
    isJobOrAdmission,
    isExamCalendarCategory,
    isExpired,
    validAdmitCardLink,
    validResultLink,
    validAnswerKeyLink,
    validApplyLink,
    validNotificationUrl,
    validOfficialWebsite
  ]);

  const secondaryPdfUrl =
    validNotificationUrl && primaryAction?.href !== validNotificationUrl
      ? validNotificationUrl
      : undefined;

  const trackPrimaryActionClick = (
    action: { href: string; kind: PrimaryActionKind; label: string },
    location: JobActionLocation
  ) => {
    if (action.kind === 'apply') {
      trackApplyLinkClick(post, action.href, location, action.label);
    } else if (action.kind === 'admit_card') {
      trackAdmitCardClick(post, action.href, location, action.label);
    } else if (action.kind === 'result') {
      trackResultClick(post, action.href, location, action.label);
    } else if (action.kind === 'answer_key') {
      trackAnswerKeyClick(post, action.href, location, action.label);
    } else if (action.kind === 'pdf') {
      trackNotificationPdfClick(post, action.href, location, action.label);
    } else {
      trackOfficialNotificationClick(post, action.href, 'official_website', location, action.label);
    }
  };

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
  const nextPost =
    currentPostIndex >= 0 && currentPostIndex < allPosts.length - 1
      ? allPosts[currentPostIndex + 1]
      : null;

  // Authoritative Important Dates rows (context-aware labels for Answer Keys vs Jobs vs Admit Cards vs PYQs)
  const importantDateRows = useMemo(() => {
    const rows: Array<{ label: string; value: string; highlight?: boolean }> = [];
    if (isPyq || isSyllabus) {
      if (realExamDate) {
        rows.push({ label: 'परीक्षा तिथि (Exam Date)', value: realExamDate });
      }
      return rows;
    }
    if (isAnswerKey) {
      if (realExamDate) {
        rows.push({ label: 'परीक्षा तिथि (Exam Date)', value: realExamDate });
      }
      if (realStartDate) {
        rows.push({ label: 'आपत्ति प्रारंभ तिथि (Objection Start)', value: realStartDate });
      }
      if (realLastDate) {
        rows.push({
          label: 'आपत्ति अंतिम तिथि (Objection Last Date)',
          value: `${realLastDate}${isExpired ? ' (समाप्त)' : ''}`,
          highlight: !isExpired
        });
      }
      return rows;
    }

    if (!isAdmitCard && realStartDate) {
      rows.push({ label: 'आवेदन प्रारंभ', value: realStartDate });
    }
    if (!isAdmitCard && realLastDate) {
      rows.push({
        label: 'अंतिम तिथि',
        value: `${realLastDate}${isExpired ? ' (समाप्त)' : ''}`,
        highlight: !isExpired
      });
    }
    if (realExamDate) {
      rows.push({ label: 'परीक्षा तिथि', value: realExamDate, highlight: isAdmitCard });
    }
    return rows;
  }, [isPyq, isSyllabus, isAdmitCard, isAnswerKey, realStartDate, realLastDate, realExamDate, isExpired]);

  // Show dedicated Important Dates table only when it won't duplicate a single Admit Card Exam Date already in Quick Summary
  const showImportantDatesTable = isAdmitCard
    ? importantDateRows.length > 1
    : importantDateRows.length > 0;

  // Clean 2-column label/value Quick Summary grid (real category always populated; placeholders & PYQ recruitment fields hidden)
  const quickSummaryRows = useMemo(() => {
    const rows: Array<{ label: string; value: string; accent?: boolean }> = [];
    if (post.organization) rows.push({ label: 'विभाग / बोर्ड', value: post.organization });
    rows.push({ label: 'श्रेणी', value: categoryDisplayName });
    if (isPyq) {
      rows.push({ label: 'सामग्री प्रकार', value: 'पिछले वर्ष का प्रश्न पत्र (PYQ)', accent: true });
      if (realExamDate) rows.push({ label: 'परीक्षा तिथि', value: realExamDate });
      if (realQualification) rows.push({ label: 'परीक्षा स्तर / योग्यता', value: realQualification });
      return rows;
    }
    if (isAdmitCard && realExamDate && !showImportantDatesTable) {
      rows.push({ label: 'परीक्षा तिथि (Exam Date)', value: realExamDate, accent: true });
    }
    if (realVacancy) rows.push({ label: 'कुल पद', value: realVacancy, accent: true });
    if (realQualification) rows.push({ label: 'योग्यता', value: realQualification });
    if (realAgeLimit) rows.push({ label: 'आयु सीमा', value: realAgeLimit });
    if (verifiedSalary) rows.push({ label: 'वेतनमान', value: verifiedSalary });
    if (realLocation) rows.push({ label: 'कार्य स्थल', value: realLocation });
    return rows;
  }, [
    post.organization,
    categoryDisplayName,
    isPyq,
    isAdmitCard,
    realExamDate,
    showImportantDatesTable,
    realVacancy,
    realQualification,
    realAgeLimit,
    verifiedSalary,
    realLocation
  ]);

  const hasAnyLinks = Boolean(
    validApplyLink ||
      validNotificationUrl ||
      validAdmitCardLink ||
      validResultLink ||
      validAnswerKeyLink ||
      validOfficialWebsite
  );

  const hasAgeInfo = Boolean(realAgeLimit || realAgeRelaxation);
  const showHowToApplySection = Boolean(realHowToApply) && !isAnswerKey && !isResult && !isPyq;

  // Build Table of Contents dynamically from real populated sections
  const tocItems = useMemo(() => {
    const list: Array<{ id: string; label: string }> = [];
    if (showImportantDatesTable) list.push({ id: 'dates-heading', label: 'महत्वपूर्ण तिथियां' });
    if (realApplicationFee) list.push({ id: 'fee-heading', label: 'आवेदन शुल्क' });
    if (realVacancy || realQualification) {
      list.push({
        id: 'eligibility-heading',
        label: isPyq ? 'परीक्षा स्तर एवं पात्रता' : isSyllabus ? 'पात्रता विवरण' : 'पद एवं पात्रता'
      });
    }
    if (hasAgeInfo || verifiedSalary) {
      list.push({
        id: 'age-salary-heading',
        label: hasAgeInfo && verifiedSalary ? 'आयु व वेतनमान' : hasAgeInfo ? 'आयु सीमा' : 'वेतनमान'
      });
    }
    if (!isPyq && nonEmptyRealValue(post.selectionProcess)) list.push({ id: 'selection-heading', label: 'चयन प्रक्रिया' });
    if (nonEmptyRealValue(post.examPattern)) list.push({ id: 'pattern-heading', label: 'परीक्षा पैटर्न' });
    if (nonEmptyRealValue(post.syllabus)) list.push({ id: 'syllabus-heading', label: 'पाठ्यक्रम' });
    if (!isPyq && nonEmptyRealValue(post.documentsRequired)) list.push({ id: 'documents-heading', label: 'आवश्यक दस्तावेज' });
    if (post.content) list.push({ id: 'details-heading', label: 'विस्तृत जानकारी' });
    if (showHowToApplySection) list.push({ id: 'apply-instructions-heading', label: 'आवेदन प्रक्रिया' });
    if (hasAnyLinks) list.push({ id: 'important-links-heading', label: 'आधिकारिक लिंक' });
    if (post.faqs && post.faqs.length > 0) list.push({ id: 'faq-heading', label: 'FAQs' });
    return list;
  }, [
    post,
    isPyq,
    isSyllabus,
    realApplicationFee,
    realVacancy,
    realQualification,
    showImportantDatesTable,
    hasAnyLinks,
    hasAgeInfo,
    verifiedSalary,
    showHowToApplySection
  ]);

  // Truly relevant related posts ranked by same postType, exam board/organization, category, and tags
  const sameCategoryRelated = useMemo(() => {
    const source = allPosts.length > 0 ? allPosts : relatedPosts;
    return getRelevantRelatedPosts(post, source, 4);
  }, [allPosts, relatedPosts, post]);

  const isOmrRelevant = useMemo(() => {
    const text = [
      post.title,
      post.titleHindi,
      post.organization,
      post.category,
      post.examPattern,
      ...(post.tags || [])
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return (
      isPyq ||
      /\b(omr|mppsc|mptet|ctet|upsc|nda|cds|police|constable|patwari|ssc|rrb|ntpc|alp|mpesb|vyapam)\b|प्रारंभिक|ओएमआर|लिखित परीक्षा|पुलिस|शिक्षक/.test(
        text
      )
    ) && !isResult && !isAdmitCard;
  }, [post, isPyq, isResult, isAdmitCard]);

  const isTypingRelevant = useMemo(() => {
    const text = [
      post.title,
      post.titleHindi,
      post.qualification,
      post.selectionProcess,
      post.examPattern,
      post.syllabus
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return /typing|cpct|steno|stenographer|clerk|assistant grade|group 4|group-4|high court|data entry|टाइपिंग|स्टेनो|सहायक ग्रेड/.test(
      text
    );
  }, [post]);

  // Unified solid high-contrast status badge
  const statusVisual = (() => {
    if (isPyq) {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        label: 'प्रश्न पत्र (PYQ)'
      };
    }
    if (isSyllabus) {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        label: typeMeta.labelHindi
      };
    }
    if (isAdmitCard) {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        label: 'प्रवेश पत्र उपलब्ध'
      };
    }
    if (isResult) {
      return {
        cls: 'bg-[#15803d] text-white',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        label: 'परिणाम घोषित'
      };
    }
    if (isAnswerKey) {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        label: 'उत्तर कुंजी जारी'
      };
    }

    switch (deadline.status) {
      case 'last_day':
        return {
          cls: 'bg-[#b91c1c] text-white',
          icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: 'आज अंतिम दिन'
        };
      case 'closing_soon':
        return {
          cls: deadline.isUrgent ? 'bg-[#b91c1c] text-white' : 'bg-[#b45309] text-white',
          icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: 'अंतिम तिथि निकट'
        };
      case 'upcoming':
        return {
          cls: 'bg-[#0f2b5b] text-white',
          icon: <CalendarClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: 'आगामी'
        };
      case 'closed':
        return {
          cls: 'bg-slate-600 text-white',
          icon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: 'आवेदन बंद'
        };
      case 'active':
        return {
          cls: 'bg-[#15803d] text-white',
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: 'सक्रिय'
        };
      default:
        return {
          cls: 'bg-slate-700 text-white',
          icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
          label: typeMeta.labelHindi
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
    <div className={`max-w-7xl mx-auto px-3 sm:px-4 space-y-6 ${primaryAction ? 'pb-20 md:pb-0' : ''}`}>
      {/* Dynamic SEO Head & Structured Data */}
      <SEOHead
        title={(post.seoTitle || '').trim() || primaryTitle}
        description={
          (post.metaDescription || '').trim() ||
          (post.seoDescription || '').trim() ||
          (post.excerpt || '').trim() ||
          (isPyq
            ? `${primaryTitle} - परीक्षा पैटर्न, पाठ्यक्रम, महत्वपूर्ण प्रश्न एवं आधिकारिक स्रोत लिंक।`
            : `${primaryTitle} - पात्रता, आयु सीमा, चयन प्रक्रिया, महत्वपूर्ण तिथियां, आवेदन शुल्क एवं आधिकारिक अधिसूचना।`)
        }
        keywords={
          post.focusKeyword
            ? `${post.focusKeyword}, ${post.secondaryKeywords || ''}, ${post.organization || ''}`
            : (post.tags || []).join(', ')
        }
        canonicalUrl={canonicalPathUrl}
        noindex={false}
        ogType="article"
        ogImage={validFeaturedImage || `${DEFAULT_BASE_URL}/og-banner.png`}
        publishedTime={post.publishedAt || post.createdAt}
        modifiedTime={post.updatedAt || post.publishedAt || post.createdAt}
        breadcrumbs={[
          { name: 'होम', item: `${DEFAULT_BASE_URL}/` },
          { name: categoryDisplayName, item: `${DEFAULT_BASE_URL}/category/${categorySlug}` },
          { name: primaryTitle, item: canonicalPathUrl }
        ]}
        faqs={post.faqs}
        jobPosting={
          isEligibleJobPosting(post) && !isExpired
            ? {
                title: post.title || post.titleHindi,
                description: post.excerpt || post.title,
                identifier: post.slug || post.id,
                datePosted: post.publishedAt || post.createdAt,
                validThrough: post.applicationLastDate,
                organization:
                  post.organization ||
                  (isNationalJobPost(post) ? 'Government of India' : 'Government of Madhya Pradesh'),
                officialWebsite: post.officialWebsite,
                location: post.location,
                salary: post.salary,
                employmentType: resolveEmploymentType(post.employmentType, `${post.title || ''} ${post.titleHindi || ''}`),
                isNational: isNationalJobPost(post)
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

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Article Column */}
        <article className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-2xs p-4 sm:p-6 md:p-7 space-y-6 min-w-0">
          {/* Header Block */}
          <header className="border-b border-slate-200 pb-5 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <a
                href={`/category/${categorySlug}`}
                onClick={(e) => {
                  e.preventDefault();
                  trackCategoryClick(categorySlug, categoryDisplayName, 'job_detail_badge');
                  onNavigate(`category/${categorySlug}`);
                }}
                className="font-bold text-[#0f2b5b] hover:underline"
              >
                {categoryDisplayName}
              </a>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold ${statusVisual.cls}`}>
                {statusVisual.icon}
                <span>{statusVisual.label}</span>
              </span>
            </div>

            <h1 className="text-[26px] sm:text-[32px] lg:text-[34px] font-extrabold text-[#0f2b5b] leading-tight">
              {primaryTitle}
            </h1>

            {secondaryTitle && (
              <p className="text-sm sm:text-base text-slate-600 font-medium leading-snug max-w-[70ch]">
                {secondaryTitle}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[13px] text-slate-600">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {post.organization && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                    <Building2 className="w-4 h-4 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                    <span>{post.organization}</span>
                  </span>
                )}
                {formattedUpdatedDate && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    <span>अपडेट: {formattedUpdatedDate}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={toggleBookmark}
                  aria-pressed={isBookmarked}
                  className={`min-h-[44px] px-3.5 rounded-lg text-[13px] font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    isBookmarked
                      ? 'bg-[#0f2b5b] text-white border-[#0f2b5b]'
                      : 'bg-white hover:bg-slate-50 text-[#0f2b5b] border-slate-300'
                  }`}
                >
                  <Bookmark
                    className={`w-4 h-4 ${isBookmarked ? 'fill-white text-white' : 'text-[#0f2b5b]'}`}
                    aria-hidden="true"
                  />
                  <span>{isBookmarked ? 'सुरक्षित' : 'सेव करें'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] px-3.5 bg-white hover:bg-slate-50 text-[#0f2b5b] border border-slate-300 rounded-lg text-[13px] font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#0f2b5b]" aria-hidden="true" />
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

          {/* Context-Aware Primary Top CTA + Secondary Official PDF */}
          {(primaryAction || secondaryPdfUrl) && (
            <div className="flex flex-wrap items-center gap-2.5 no-print">
              {primaryAction && (
                <a
                  href={primaryAction.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackPrimaryActionClick(primaryAction, 'job_detail_top_cta')}
                  className="flex-1 min-w-[210px] min-h-[48px] px-5 py-3 bg-[#15803d] hover:bg-[#166534] text-white font-bold rounded-lg text-sm sm:text-[15px] inline-flex items-center justify-center gap-2 transition-colors shadow-2xs"
                >
                  <span>{primaryAction.label}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              )}
              {secondaryPdfUrl && (
                <a
                  href={secondaryPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-ga-tracked="true"
                  onClick={() =>
                    trackNotificationPdfClick(
                      post,
                      secondaryPdfUrl,
                      'job_detail_top_cta',
                      isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'आधिकारिक नोटिफिकेशन (PDF)'
                    )
                  }
                  className="flex-1 min-w-[190px] min-h-[48px] px-4 py-3 bg-[#0f2b5b] hover:bg-[#163a75] text-white font-semibold rounded-lg text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'आधिकारिक नोटिफिकेशन (PDF)'}</span>
                </a>
              )}
            </div>
          )}

          {/* Closed Application Notice */}
          {isExpired && isJobOrAdmission && (
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 text-sm text-slate-800 flex items-start gap-2.5">
              <XCircle className="w-4 h-4 text-slate-600 shrink-0 mt-1" aria-hidden="true" />
              <p className="max-w-[70ch]">
                <strong>आवेदन प्रक्रिया समाप्त:</strong> ऑनलाइन आवेदन की अंतिम तिथि ({post.applicationLastDate}) समाप्त हो चुकी है। यह पृष्ठ संदर्भ एवं परीक्षा जानकारी के लिए उपलब्ध है।
              </p>
            </div>
          )}

          {/* PYQ Reference Disclosure Notice */}
          {isPyq && (
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-sm text-slate-800 flex items-start gap-2.5">
              <BookOpen className="w-4 h-4 text-[#0f2b5b] shrink-0 mt-1" aria-hidden="true" />
              <p className="max-w-[70ch]">
                <strong>अध्ययन संदर्भ सूचना:</strong> यह पृष्ठ अभ्यर्थियों की तैयारी हेतु पिछले वर्ष के प्रश्न पत्र की संरचना, पाठ्यक्रम एवं परीक्षा पैटर्न प्रदान करता है। आधिकारिक प्रश्न पत्र व उत्तर कुंजी के लिए संबंधित आयोग/बोर्ड की आधिकारिक वेबसाइट देखें। हम किसी तृतीय-पक्ष कॉपीराइट सामग्री की अनधिकृत होस्टिंग नहीं करते।
              </p>
            </div>
          )}

          {/* Excerpt */}
          {post.excerpt && (
            <p className="text-base text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-4 max-w-[70ch]">
              {post.excerpt}
            </p>
          )}

          {/* Quick Summary: Clean 2-Column Label/Value Grid (No awkward wrapping, Exam Date row for Admit Cards) */}
          {quickSummaryRows.length > 0 && (
            <section aria-label="Quick Summary" className="space-y-2.5">
              <h2 className="text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
                <span>संक्षिप्त विवरण</span>
                <span className="text-[13px] font-medium text-slate-600">Quick Summary</span>
              </h2>
              <dl className="grid grid-cols-1 md:grid-cols-2 rounded-xl border border-slate-200 overflow-hidden bg-white">
                {quickSummaryRows.map((row, idx) => (
                  <div
                    key={row.label}
                    className={`flex items-baseline gap-3 px-4 py-3 border-b border-slate-100 ${
                      idx % 2 === 0 ? 'md:border-r md:border-slate-100' : ''
                    }`}
                  >
                    <dt className="min-w-[120px] sm:min-w-[132px] shrink-0 text-[13px] font-semibold text-slate-600">
                      {row.label}
                    </dt>
                    <dd
                      className={`text-sm font-bold tabular-nums leading-snug min-w-0 break-words ${
                        row.accent ? 'text-[#0f2b5b]' : 'text-slate-900'
                      }`}
                    >
                      {row.value}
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
                className="w-full min-h-[44px] flex items-center justify-between text-sm font-bold text-[#0f2b5b] md:cursor-default cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <List className="w-4 h-4 text-[#0f2b5b]" aria-hidden="true" />
                  <span>विषय-सूची</span>
                  <span className="text-[13px] font-medium text-slate-600">Quick Navigation</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-600 md:hidden transition-transform ${tocOpenMobile ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <div className={`${tocOpenMobile ? 'flex' : 'hidden md:flex'} flex-wrap gap-2 mt-2.5 pt-2.5 border-t border-slate-200`}>
                {tocItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="min-h-[38px] inline-flex items-center text-[13px] font-semibold text-[#0f2b5b] hover:bg-[#0f2b5b] hover:text-white bg-white border border-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </nav>
          )}

          {/* Section 1: Single Authoritative Important Dates Table (Stacked <768px) */}
          {showImportantDatesTable && (
            <section aria-labelledby="dates-heading" className="space-y-2.5">
              <h2 id="dates-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>महत्वपूर्ण तिथियां</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Important Dates</span>
              </h2>

              {/* Mobile Stacked Label-Value Rows (<768px) */}
              <dl className="md:hidden rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white overflow-hidden">
                {importantDateRows.map((row) => (
                  <div key={row.label} className="px-4 py-3 flex items-baseline justify-between gap-3">
                    <dt className="text-[13px] font-semibold text-slate-600 shrink-0">{row.label}</dt>
                    <dd
                      className={`text-sm font-bold tabular-nums text-right ${
                        row.highlight ? 'text-[#0f2b5b]' : 'text-slate-900'
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Desktop / Tablet Table */}
              <div className="hidden md:block rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-[#0f2b5b] font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">इवेंट</th>
                      <th className="py-2.5 px-4">तिथि</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importantDateRows.map((row) => (
                      <tr key={row.label} className={row.highlight ? 'bg-slate-50/70' : ''}>
                        <td className="py-3 px-4 font-medium text-slate-700">{row.label}</td>
                        <td
                          className={`py-3 px-4 font-bold tabular-nums ${
                            row.highlight ? 'text-[#0f2b5b]' : 'text-slate-900'
                          }`}
                        >
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 2: Application Fee */}
          {realApplicationFee && (
            <section aria-labelledby="fee-heading" className="space-y-2">
              <h2 id="fee-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <IndianRupee className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>आवेदन शुल्क</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Application Fee</span>
              </h2>
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {realApplicationFee}
              </div>
            </section>
          )}

          {/* Middle Article Ad */}
          <AdSlot slot={getAd('article_middle')} />

          {/* Section 3: Eligibility & Vacancy (Stacked <768px + Short Headers) */}
          {(realVacancy || realQualification) && (
            <section aria-labelledby="eligibility-heading" className="space-y-2.5">
              <h2 id="eligibility-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>{isPyq ? 'परीक्षा स्तर एवं पात्रता' : isSyllabus ? 'पात्रता विवरण' : 'पद एवं पात्रता'}</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">
                  {isPyq ? 'Exam Level & Eligibility' : isSyllabus ? 'Eligibility Details' : 'Vacancy & Eligibility'}
                </span>
              </h2>

              {/* Mobile Stacked Label-Value Rows (<768px) */}
              <dl className="md:hidden rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white overflow-hidden">
                <div className="px-4 py-3 space-y-0.5">
                  <dt className="text-[13px] font-semibold text-slate-600">{isPyq ? 'परीक्षा' : 'पद'}</dt>
                  <dd className="text-sm font-bold text-[#0f2b5b]">{primaryTitle}</dd>
                </div>
                {realVacancy && (
                  <div className="px-4 py-3 flex items-baseline justify-between gap-3">
                    <dt className="text-[13px] font-semibold text-slate-600">कुल पद</dt>
                    <dd className="text-sm font-bold text-[#0f2b5b] tabular-nums">{realVacancy}</dd>
                  </div>
                )}
                {realQualification && (
                  <div className="px-4 py-3 space-y-0.5">
                    <dt className="text-[13px] font-semibold text-slate-600">योग्यता</dt>
                    <dd className="text-sm text-slate-800 leading-relaxed">{realQualification}</dd>
                  </div>
                )}
              </dl>

              {/* Tablet & Desktop Table */}
              <div className="hidden md:block table-responsive rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-[#0f2b5b] font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">{isPyq ? 'परीक्षा' : 'पद'}</th>
                      {realVacancy && <th className="py-2.5 px-4 whitespace-nowrap">कुल पद</th>}
                      {realQualification && <th className="py-2.5 px-4">योग्यता</th>}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-3 px-4 font-semibold text-slate-900">{primaryTitle}</td>
                      {realVacancy && <td className="py-3 px-4 font-bold text-[#0f2b5b] tabular-nums whitespace-nowrap">{realVacancy}</td>}
                      {realQualification && <td className="py-3 px-4 text-slate-800">{realQualification}</td>}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 4: Age Limit & Salary (show salary ONLY when verified in post data; never on PYQs) */}
          {(hasAgeInfo || verifiedSalary) && (
            <section aria-labelledby="age-salary-heading" className="space-y-2.5">
              <h2 id="age-salary-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>
                    {hasAgeInfo && verifiedSalary
                      ? 'आयु सीमा एवं वेतनमान'
                      : hasAgeInfo
                        ? 'आयु सीमा'
                        : 'वेतनमान'}
                  </span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">
                  {hasAgeInfo && verifiedSalary
                    ? 'Age Limit & Salary'
                    : hasAgeInfo
                      ? 'Age Limit'
                      : 'Salary'}
                </span>
              </h2>
              <div className={`grid grid-cols-1 ${hasAgeInfo && verifiedSalary ? 'md:grid-cols-2' : ''} gap-3.5`}>
                {hasAgeInfo && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5">
                    <h3 className="font-bold text-[#0f2b5b] text-base">आयु सीमा</h3>
                    {realAgeLimit && <p className="text-sm sm:text-base text-slate-800 leading-relaxed">{realAgeLimit}</p>}
                    {realAgeRelaxation && (
                      <p className="text-sm text-slate-700 leading-relaxed pt-1 border-t border-slate-200/70">
                        {realAgeRelaxation}
                      </p>
                    )}
                  </div>
                )}
                {verifiedSalary && (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5">
                    <h3 className="font-bold text-[#0f2b5b] text-base">वेतनमान</h3>
                    <p className="text-sm sm:text-base text-slate-800 leading-relaxed">{verifiedSalary}</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Section 5: Selection Process */}
          {!isPyq && nonEmptyRealValue(post.selectionProcess) && (
            <section aria-labelledby="selection-heading" className="space-y-2">
              <h2 id="selection-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>चयन प्रक्रिया</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Selection Process</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {nonEmptyRealValue(post.selectionProcess)}
              </div>
            </section>
          )}

          {/* Section 6: Exam Pattern */}
          {nonEmptyRealValue(post.examPattern) && (
            <section aria-labelledby="pattern-heading" className="space-y-2">
              <h2 id="pattern-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>परीक्षा पैटर्न</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Exam Pattern</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {nonEmptyRealValue(post.examPattern)}
              </div>
            </section>
          )}

          {/* Section 7: Syllabus */}
          {nonEmptyRealValue(post.syllabus) && (
            <section aria-labelledby="syllabus-heading" className="space-y-2">
              <h2 id="syllabus-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>पाठ्यक्रम विवरण</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Syllabus</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {nonEmptyRealValue(post.syllabus)}
              </div>
            </section>
          )}

          {/* Section 8: Documents Required */}
          {!isPyq && nonEmptyRealValue(post.documentsRequired) && (
            <section aria-labelledby="documents-heading" className="space-y-2">
              <h2 id="documents-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>आवश्यक दस्तावेज</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Required Documents</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {nonEmptyRealValue(post.documentsRequired)}
              </div>
            </section>
          )}

          {/* Section 9: Detailed Content (~70ch prose + horizontally scrollable sticky-first-col tables) */}
          {post.content && (
            <section aria-labelledby="details-heading" className="space-y-2.5">
              <h2 id="details-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>विस्तृत जानकारी</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">Detailed Overview</span>
              </h2>
              {post.content.includes('<') ? (
                <div
                  onClick={(e) => {
                    const anchor = (e.target as HTMLElement)?.closest('a');
                    if (anchor && anchor.href && isPdfUrl(anchor.href)) {
                      if (validNotificationUrl && anchor.href === validNotificationUrl) {
                        trackNotificationPdfClick(post, anchor.href, 'job_detail_content', 'Inline Notification PDF');
                      } else {
                        trackPdfDownload(post, anchor.href, 'content_pdf', 'job_detail_content');
                      }
                    }
                  }}
                  className="article-prose table-responsive table-sticky-first text-base text-slate-800 leading-relaxed [&_table]:w-full [&_table]:min-w-[480px] [&_table]:border-collapse [&_table]:border [&_table]:border-slate-300 [&_table]:text-sm [&_th]:bg-slate-50 [&_th]:text-[#0f2b5b] [&_th]:font-bold [&_th]:p-2.5 [&_th]:border [&_th]:border-slate-300 [&_td]:p-2.5 [&_td]:border [&_td]:border-slate-300 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#0f2b5b] [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-[#0f2b5b] [&_h3]:mt-4 [&_h3]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2.5 [&_a]:text-[#0f2b5b] [&_a]:font-semibold [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(post.content) }}
                />
              ) : (
                <div className="text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                  {post.content}
                </div>
              )}
            </section>
          )}

          {/* Section 10: How to Apply (only for jobs/admissions/schemes — hidden on Answer Key & Result pages) */}
          {showHowToApplySection && (
            <section aria-labelledby="apply-instructions-heading" className="space-y-2">
              <h2 id="apply-instructions-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>आवेदन कैसे करें</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">How to Apply</span>
              </h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-base text-slate-800 leading-relaxed whitespace-pre-line max-w-[70ch]">
                {post.howToApply}
              </div>
            </section>
          )}

          {/* Section 11: Official Important Links (Responsive rows, unified navy/green CTA tokens) */}
          {hasAnyLinks && (
            <section aria-labelledby="important-links-heading" className="pt-1">
              <div className="bg-[#0f2b5b] text-white px-4 py-3 rounded-t-xl flex flex-wrap items-baseline gap-x-2">
                <h2 id="important-links-heading" className="anchor-offset text-lg font-bold text-white">
                  महत्वपूर्ण आधिकारिक लिंक
                </h2>
                <span className="text-xs font-medium text-slate-300">Official Links</span>
              </div>
              <div className="rounded-b-xl border border-t-0 border-slate-200 divide-y divide-slate-100 bg-white">
                {validAdmitCardLink && (
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      प्रवेश पत्र डाउनलोड (Admit Card)
                    </span>
                    <a
                      href={validAdmitCardLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackAdmitCardClick(post, validAdmitCardLink, 'job_detail_links_table', 'Download Admit Card')
                      }
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                        isAdmitCard
                          ? 'bg-[#15803d] hover:bg-[#166534] text-white'
                          : 'bg-[#0f2b5b] hover:bg-[#163a75] text-white'
                      }`}
                    >
                      <span>Download Admit Card</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                )}

                {validResultLink && (
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      परीक्षा परिणाम (Result)
                    </span>
                    <a
                      href={validResultLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackResultClick(post, validResultLink, 'job_detail_links_table', 'Check Result')
                      }
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                        isResult
                          ? 'bg-[#15803d] hover:bg-[#166534] text-white'
                          : 'bg-[#0f2b5b] hover:bg-[#163a75] text-white'
                      }`}
                    >
                      <span>Check Result</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                )}

                {validAnswerKeyLink && (
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      उत्तर कुंजी (Answer Key)
                    </span>
                    <a
                      href={validAnswerKeyLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackAnswerKeyClick(post, validAnswerKeyLink, 'job_detail_links_table', 'Download Answer Key')
                      }
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ${
                        isAnswerKey
                          ? 'bg-[#15803d] hover:bg-[#166534] text-white'
                          : 'bg-[#0f2b5b] hover:bg-[#163a75] text-white'
                      }`}
                    >
                      <span>उत्तर कुंजी देखें</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                )}

                {validApplyLink && isJobOrAdmission && (
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      ऑनलाइन आवेदन (Apply Online)
                    </span>
                    {isExpired ? (
                      <span className="inline-flex items-center justify-center gap-1.5 bg-slate-600 text-white font-bold px-3.5 py-2 rounded-lg text-xs">
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>आवेदन बंद (Closed)</span>
                      </span>
                    ) : (
                      <a
                        href={validApplyLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          trackApplyLinkClick(post, validApplyLink, 'job_detail_links_table', 'Apply Online')
                        }
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#15803d] hover:bg-[#166534] text-white font-bold px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap"
                      >
                        <span>Apply Online</span>
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                {validNotificationUrl && (
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      {isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'आधिकारिक नोटिफिकेशन (PDF)'}
                    </span>
                    <a
                      href={validNotificationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-ga-tracked="true"
                      onClick={() =>
                        trackNotificationPdfClick(
                          post,
                          validNotificationUrl,
                          'job_detail_links_table',
                          isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'डाउनलोड PDF'
                        )
                      }
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#0f2b5b] hover:bg-[#163a75] text-white font-semibold px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>{isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'डाउनलोड PDF'}</span>
                    </a>
                  </div>
                )}

                {validOfficialWebsite && (
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      आधिकारिक वेबसाइट (Official Website)
                    </span>
                    <a
                      href={validOfficialWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackOfficialNotificationClick(
                          post,
                          validOfficialWebsite,
                          'official_website',
                          'job_detail_links_table',
                          'Official Website'
                        )
                      }
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-[#0f2b5b] font-bold px-4 py-2 rounded-lg text-sm border border-slate-300 transition-colors whitespace-nowrap"
                    >
                      <span>वेबसाइट खोलें</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Contextual Exam Preparation Resources (shown only when relevant to the post) */}
          {(isOmrRelevant || isTypingRelevant) && (
            <section aria-label="Exam Practice Resources" className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 no-print">
              <h3 className="text-base font-bold text-[#0f2b5b]">
                इस परीक्षा के लिए उपयोगी अभ्यास संसाधन
              </h3>
              <div className={`grid grid-cols-1 ${isOmrRelevant && isTypingRelevant ? 'sm:grid-cols-2' : ''} gap-3`}>
                {isOmrRelevant && (
                  <a
                    href="https://omrwallah.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackOmrWallahReferral('job_detail_resources', 'https://omrwallah.in/', post)}
                    className="p-3.5 bg-white hover:border-[#0f2b5b] border border-slate-200 rounded-lg flex items-start gap-2.5 transition-colors group"
                  >
                    <ClipboardCheck className="w-4 h-4 text-[#0f2b5b] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0f2b5b] group-hover:underline flex items-center gap-1">
                        <span>OMRWallah — OMR Sheet Practice</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </div>
                      <p className="text-[13px] text-slate-600 mt-0.5">
                        ऑनलाइन एवं प्रिंटेबल OMR शीट के साथ समयबद्ध मॉक अभ्यास
                      </p>
                    </div>
                  </a>
                )}
                {isTypingRelevant && (
                  <a
                    href="https://typingwallah.co.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackTypingWallahReferral('job_detail_resources', 'https://typingwallah.co.in/', post)}
                    className="p-3.5 bg-white hover:border-[#0f2b5b] border border-[#0f2b5b] rounded-lg flex items-start gap-2.5 transition-colors group"
                  >
                    <Keyboard className="w-4 h-4 text-[#0f2b5b] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0f2b5b] group-hover:underline flex items-center gap-1">
                        <span>TypingWallah — Typing Speed Test</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </div>
                      <p className="text-[13px] text-slate-600 mt-0.5">
                        हिंदी (Mangal/Kruti Dev) व अंग्रेजी सरकारी टाइपिंग टेस्ट अभ्यास
                      </p>
                    </div>
                  </a>
                )}
              </div>
            </section>
          )}

          {/* FAQs */}
          {post.faqs && post.faqs.length > 0 && (
            <section aria-labelledby="faq-heading" className="space-y-3 pt-4 border-t border-slate-200">
              <h2 id="faq-heading" className="anchor-offset text-[22px] sm:text-[23px] font-bold text-[#0f2b5b] flex flex-wrap items-baseline gap-x-2">
                <span className="inline-flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  <span>अक्सर पूछे जाने वाले प्रश्न</span>
                </span>
                <span className="text-[13px] font-medium text-slate-600">FAQs</span>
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
                        className="w-full min-h-[44px] text-left p-3.5 flex items-center justify-between gap-3 font-semibold text-sm sm:text-base text-[#0f2b5b] cursor-pointer"
                      >
                        <span>Q{index + 1}. {faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-600 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="px-3.5 pb-3.5 text-sm sm:text-base text-slate-800 leading-relaxed border-t border-slate-200/60 pt-2.5 bg-white max-w-[70ch]">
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
            <ShareButtons title={primaryTitle} url={`job/${post.slug}`} postSlug={post.slug} post={post} />
          </div>

          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <div className="text-[13px] font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <TagIcon className="w-3.5 h-3.5 text-[#0f2b5b]" aria-hidden="true" />
                <span>संबंधित विषय:</span>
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
                    className="px-2.5 py-1 bg-slate-100 hover:bg-[#0f2b5b] text-slate-800 hover:text-white rounded-md text-[13px] font-medium border border-slate-200 transition-colors"
                  >
                    #{t}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Official Source Attribution (E-E-A-T & AEO/GEO transparency) */}
          {(validOfficialSourceUrl || post.organization) && (
            <section
              aria-label="Official Source Attribution"
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs sm:text-[13px] text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold text-[#0f2b5b]">
                  आधिकारिक स्रोत (Official Source): {post.organization || 'संबंधित भर्ती बोर्ड / आयोग'}
                </div>
                <div className="text-slate-600">
                  {post.verifiedAt
                    ? `सत्यापन तिथि: ${post.verifiedAt.slice(0, 10)}`
                    : formattedUpdatedDate
                      ? `अंतिम अद्यतन: ${formattedUpdatedDate}`
                      : 'कृपया आवेदन से पूर्व आधिकारिक अधिसूचना अवश्य जांचें।'}
                </div>
              </div>
              {validOfficialSourceUrl && (
                <a
                  href={validOfficialSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-[#0f2b5b] hover:underline shrink-0"
                >
                  <span>आधिकारिक पोर्टल देखें</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </section>
          )}

          {/* Official Disclaimer */}
          <Disclaimer />

          {/* After Article Ad */}
          <AdSlot slot={getAd('article_after')} />
        </article>

        {/* Desktop Sticky Sidebar (Action Card without repeating dates) */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20 no-print">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <h2 className="text-base font-bold text-[#0f2b5b]">त्वरित कार्रवाई</h2>
              {!isSyllabus && (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold ${statusVisual.cls}`}>
                  {statusVisual.icon}
                  <span>{statusVisual.label}</span>
                </span>
              )}
            </div>

            {realVacancy && (
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="text-slate-600 font-medium">कुल पद:</span>
                <span className="font-bold text-[#0f2b5b] tabular-nums">{realVacancy}</span>
              </div>
            )}

            <div className="space-y-2">
              {primaryAction && (
                <a
                  href={primaryAction.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackPrimaryActionClick(primaryAction, 'job_detail_sidebar_cta')}
                  className="w-full min-h-[44px] bg-[#15803d] hover:bg-[#166534] text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2 px-3 py-2.5 transition-colors text-center"
                >
                  <span>{primaryAction.label}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              )}
              {secondaryPdfUrl && (
                <a
                  href={secondaryPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-ga-tracked="true"
                  onClick={() =>
                    trackNotificationPdfClick(
                      post,
                      secondaryPdfUrl,
                      'job_detail_sidebar_cta',
                      isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'नोटिफिकेशन डाउनलोड (PDF)'
                    )
                  }
                  className="w-full min-h-[44px] bg-[#0f2b5b] hover:bg-[#163a75] text-white rounded-lg text-sm font-semibold flex items-center justify-center gap-2 px-3 py-2.5 transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isExamCalendarCategory ? 'MPESB परीक्षा कैलेंडर' : 'नोटिफिकेशन डाउनलोड (PDF)'}</span>
                </a>
              )}
              {!primaryAction && !secondaryPdfUrl && (
                <p className="text-[13px] text-slate-600">
                  आधिकारिक लिंक जारी होते ही यहाँ सक्रिय किया जाएगा।
                </p>
              )}
            </div>
          </div>

          {/* Sidebar Ad */}
          <AdSlot slot={getAd('sidebar_ad')} />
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
                trackJobCardClick(prevPost, 'job_detail_prev_next');
                onSelectPost(prevPost.slug);
              }}
              className="bg-white p-4 rounded-xl border border-slate-200 hover:border-[#0f2b5b] transition-colors block group"
            >
              <span className="text-[12px] font-bold text-slate-600 block mb-1">
                ← पिछला अपडेट
              </span>
              <span className="text-sm font-bold text-[#0f2b5b] group-hover:underline line-clamp-2 block">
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
                trackJobCardClick(nextPost, 'job_detail_prev_next');
                onSelectPost(nextPost.slug);
              }}
              className="bg-white p-4 rounded-xl border border-slate-200 hover:border-[#0f2b5b] transition-colors block sm:text-right group"
            >
              <span className="text-[12px] font-bold text-slate-600 block mb-1">
                अगला अपडेट →
              </span>
              <span className="text-sm font-bold text-[#0f2b5b] group-hover:underline line-clamp-2 block">
                {nextPost.titleHindi || nextPost.title}
              </span>
            </a>
          ) : (
            <div className="hidden sm:block" />
          )}
        </nav>
      )}

      {/* Related Posts Strip at End of Job Detail Page (Same Category, up to 4 posts) */}
      {sameCategoryRelated.length > 0 && (
        <section aria-label="Related Posts" className="space-y-3.5 pt-2 no-print">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[22px] sm:text-[24px] font-bold text-[#0f2b5b] leading-snug flex flex-wrap items-baseline gap-x-2">
              <span>संबंधित पोस्ट</span>
              <span className="text-[13px] sm:text-sm font-medium text-slate-600">Related Posts</span>
            </h2>
            <a
              href={`/category/${categorySlug}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`category/${categorySlug}`);
              }}
              className="text-[13px] sm:text-sm font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] whitespace-nowrap shrink-0"
            >
              सभी देखें →
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sameCategoryRelated.map((rel) => (
              <JobCard key={rel.id} post={rel} onSelect={onSelectPost} compact={true} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Primary Action Bar (Sits cleanly above MobileBottomNav) */}
      {primaryAction && (
        <div className="md:hidden fixed bottom-[60px] left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 shadow-sm no-print">
          <a
            href={primaryAction.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackPrimaryActionClick(primaryAction, 'job_detail_mobile_sticky')}
            className="w-full min-h-[44px] bg-[#15803d] hover:bg-[#166534] text-white font-bold rounded-lg text-sm flex items-center justify-center gap-2 px-3"
          >
            <span className="truncate">{primaryAction.label}</span>
            <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
};
