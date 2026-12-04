import React, { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { Post, Category, AdSlotConfig } from '../../types';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { Disclaimer } from '../common/Disclaimer';
import { ShareButtons } from '../common/ShareButtons';
import { AdSlot } from '../common/AdSlot';
import { SEOHead, isJobDateExpired } from '../common/SEOHead';
import { findAdSlot } from '../../utils/adSlots';
import { DEFAULT_BASE_URL, normalizeCanonicalUrl, normalizeCategorySlug, doesPostMatchCategory } from '../../utils/sitemapGenerator';
import { 
  Calendar, 
  Building, 
  Users, 
  GraduationCap, 
  DollarSign, 
  CheckCircle2, 
  Download, 
  ExternalLink, 
  HelpCircle, 
  Clock, 
  FileText, 
  Sparkles,
  ChevronDown,
  BookOpen,
  ClipboardList,
  Tag as TagIcon,
  MapPin,
  Check,
  Printer,
  Bookmark,
  Send,
  MessageCircle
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
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(() => isJobSaved(post.slug || post.id));
  const lastViewedPostRef = React.useRef<string>('');

  const matchedCategory = categories.find(
    c => c.id === post.categoryId || normalizeCategorySlug(c.slug) === normalizeCategorySlug(post.category || post.categoryId)
  ) || categories.find(c => doesPostMatchCategory(post, c, c.slug));

  const categorySlug = normalizeCategorySlug(matchedCategory?.slug || post.category || post.categoryId) || 'sarkari-naukri';
  const categoryDisplayName = matchedCategory?.nameHindi || post.categoryName || 'मध्य प्रदेश भर्ती';
  const isExpired = isJobDateExpired(post.applicationLastDate);
  const notificationUrl = post.notificationPdf || post.notificationLink;

  useEffect(() => {
    window.scrollTo(0, 0);
    setIsBookmarked(isJobSaved(post.slug || post.id));

    const viewKey = post.id || post.slug;
    if (viewKey && lastViewedPostRef.current !== viewKey) {
      lastViewedPostRef.current = viewKey;
      trackJobDetailView(post, categorySlug, isExpired);
    }

    const handleUpdate = () => {
      setIsBookmarked(isJobSaved(post.slug || post.id));
    };

    window.addEventListener(BOOKMARKS_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKMARKS_EVENT, handleUpdate);
  }, [post.id, post.slug, categorySlug, isExpired]);

  const toggleBookmark = () => {
    const newState = toggleJobSaved({ id: post.id, slug: post.slug });
    setIsBookmarked(newState);
    trackJobBookmark(newState ? 'add' : 'remove', 'job_detail', post);
  };

  const handlePrint = () => {
    window.print();
  };

  const getAd = (key: string) => findAdSlot(adSlots, key);

  const canonicalPathUrl = normalizeCanonicalUrl(
    (post.canonicalUrl && !post.canonicalUrl.includes('#'))
      ? post.canonicalUrl
      : `${DEFAULT_BASE_URL}/job/${post.slug}`
  );

  // Determine previous and next recruitment updates for internal linking
  const currentPostIndex = allPosts.findIndex(p => p.id === post.id || p.slug === post.slug);
  const prevPost = currentPostIndex > 0 ? allPosts[currentPostIndex - 1] : null;
  const nextPost = currentPostIndex >= 0 && currentPostIndex < allPosts.length - 1 ? allPosts[currentPostIndex + 1] : null;

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4 animate-fade-in space-y-6">
      
      {/* Dynamic SEO Head & Structured Data */}
      <SEOHead
        title={post.seoTitle || post.titleHindi || post.title}
        description={post.seoDescription || post.excerpt || `${post.titleHindi || post.title} - पात्रता, आयु सीमा, चयन प्रक्रिया, महत्वपूर्ण तिथियां, आवेदन शुल्क एवं आधिकारिक अधिसूचना।`}
        keywords={post.focusKeyword ? `${post.focusKeyword}, ${post.secondaryKeywords || ''}, MP Jobs 2026, ${post.organization}` : (post.tags || []).join(', ')}
        canonicalUrl={canonicalPathUrl}
        ogType="article"
        ogImage={post.featuredImage}
        publishedTime={post.publishedAt || post.createdAt}
        modifiedTime={post.updatedAt || post.publishedAt || post.createdAt}
        breadcrumbs={[
          { name: 'होम', item: `${DEFAULT_BASE_URL}/` },
          { name: categoryDisplayName, item: `${DEFAULT_BASE_URL}/category/${categorySlug}` },
          { name: post.titleHindi || post.title, item: canonicalPathUrl }
        ]}
        faqs={post.faqs}
        jobPosting={(post.postType === 'job' && !isExpired) ? {
          title: post.title,
          description: post.excerpt || post.title,
          datePosted: post.publishedAt || post.createdAt,
          validThrough: post.applicationLastDate,
          organization: post.organization || 'Government of Madhya Pradesh',
          officialWebsite: post.officialWebsite,
          location: post.location,
          salary: post.salary,
          employmentType: post.employmentType
        } : undefined}
      />

      {/* Breadcrumbs */}
      <Breadcrumbs
        items={[
          { label: categoryDisplayName, href: `category/${categorySlug}` },
          { label: post.titleHindi || post.title }
        ]}
        onNavigate={onNavigate}
      />

      {/* Ad Before Content */}
      <AdSlot slot={getAd('article_before')} />

      {/* Main Post Article Card */}
      <article className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-7 space-y-6">
        
        {/* Header Title Section */}
        <div className="border-b border-slate-200 pb-5">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <a
              href={`/category/${categorySlug}`}
              onClick={(e) => {
                e.preventDefault();
                trackCategoryClick(categorySlug, categoryDisplayName, 'job_detail_badge');
                onNavigate(`category/${categorySlug}`);
              }}
              className="bg-blue-100 hover:bg-blue-200 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-md border border-blue-200 transition-colors"
            >
              {categoryDisplayName}
            </a>
            <span className="bg-slate-100 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-md flex items-center gap-1">
              <Building className="w-3.5 h-3.5 text-slate-500" />
              <span>{post.organization}</span>
            </span>
            {post.vacancy && (
              <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-md border border-emerald-200">
                कुल पद: {post.vacancy}
              </span>
            )}
            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${
              isExpired
                ? 'bg-slate-100 text-slate-600 border-slate-300'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}>
              {isExpired ? 'आवेदन बंद (Application Closed)' : 'सक्रिय (Active)'}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 leading-snug">
            {post.titleHindi || post.title}
          </h1>

          {post.title && post.titleHindi && (
            <h2 className="text-sm sm:text-base text-slate-600 font-medium mt-2">
              {post.title}
            </h2>
          )}

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-4 pt-3 border-t border-slate-100">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              अपडेट: {new Date(post.updatedAt || post.createdAt).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            {post.viewCount ? (
              <span>• {post.viewCount.toLocaleString()} उम्मीदवारों ने देखा</span>
            ) : null}
          </div>
        </div>

        {/* Short Introduction / Excerpt */}
        {post.excerpt && (
          <div className="bg-blue-50/70 border border-blue-150 rounded-xl p-4 text-sm sm:text-base text-slate-800 leading-relaxed">
            {post.excerpt}
          </div>
        )}

        {/* Candidate Utility Actions (Share, Bookmark, Print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="flex-1 min-w-[200px]">
            <ShareButtons
              title={post.titleHindi || post.title}
              url={`job/${post.slug}`}
              postSlug={post.slug}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleBookmark}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                isBookmarked
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-500 text-amber-500' : 'text-slate-500'}`} />
              <span>{isBookmarked ? 'सुरक्षित (Saved)' : 'बुकमार्क करें'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>प्रिंट (Print)</span>
            </button>
          </div>
        </div>

        {/* Community Alert Callout */}
        <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm border border-emerald-700/40">
          <div className="text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-bold text-emerald-300 uppercase tracking-wider mb-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>मध्य प्रदेश भर्ती अलर्ट सेवा</span>
            </div>
            <p className="font-extrabold text-sm sm:text-base text-white">
              इस भर्ती का एडमिट कार्ड व रिजल्ट सीधे अपने फोन पर पाएं!
            </p>
            <p className="text-xs text-emerald-100/80 mt-0.5">
              50,000+ अभ्यर्थी जुड़े हैं। समय पर आधिकारिक सूचना पाएं।
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="https://whatsapp.com"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-emerald-200" />
              <span>WhatsApp चैनल</span>
            </a>
            <a
              href="https://t.me"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Send className="w-4 h-4 text-sky-200" />
              <span>Telegram ग्रुप</span>
            </a>
          </div>
        </div>

        {/* Key Quick Highlight Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
            <span className="text-[11px] font-semibold text-slate-500 uppercase block">कुल रिक्तियां</span>
            <strong className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 block">{post.vacancy || 'विज्ञप्ति अनुसार'}</strong>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
            <span className="text-[11px] font-semibold text-slate-500 uppercase block">शैक्षणिक योग्यता</span>
            <strong className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 block truncate" title={post.qualification}>{post.qualification || 'विवरण देखें'}</strong>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
            <span className="text-[11px] font-semibold text-slate-500 uppercase block">आवेदन अंतिम तिथि</span>
            <strong className="text-xs sm:text-sm font-bold text-red-600 mt-0.5 block">{post.applicationLastDate || 'शीघ्र उपलब्ध'}</strong>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
            <span className="text-[11px] font-semibold text-slate-500 uppercase block">कार्य स्थल</span>
            <strong className="text-sm font-bold text-slate-900 mt-0.5 block">मध्य प्रदेश (MP)</strong>
          </div>
        </div>

        {/* Prominent Quick Action CTAs */}
        {(post.applyLink || notificationUrl) && (
          <div className="flex flex-wrap items-center gap-3 p-3.5 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl">
            {post.applyLink && (
              <a
                href={post.applyLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackApplyOnlineClick(post, 'job_detail_top_cta')}
                className="flex-1 min-w-[160px] py-3 px-4 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                <span>ऑनलाइन आवेदन करें (Apply Online)</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            {notificationUrl && (
              <a
                href={notificationUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackNotificationOrPdfClick(post, notificationUrl, 'job_detail_top_cta')}
                className="flex-1 min-w-[160px] py-3 px-4 bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>नोटिफिकेशन डाउनलोड (PDF)</span>
              </a>
            )}
          </div>
        )}

        {/* Table 1: Important Dates (महत्वपूर्ण तिथियां) */}
        <section aria-labelledby="dates-heading" className="space-y-2">
          <h3 id="dates-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-700" />
            <span>महत्वपूर्ण तिथियां (Important Dates)</span>
          </h3>
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">घटनाक्रम (Event)</th>
                  <th className="py-2.5 px-4">तिथि (Dates)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150">
                <tr className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4 font-medium text-slate-700">आवेदन प्रारंभ होने की तिथि (Apply Online Start)</td>
                  <td className="py-2.5 px-4 font-bold text-slate-900">{post.applicationStartDate || 'विज्ञप्ति अनुसार'}</td>
                </tr>
                <tr className="hover:bg-slate-50/60 bg-red-50/40">
                  <td className="py-2.5 px-4 font-medium text-slate-700">ऑनलाइन आवेदन की अंतिम तिथि (Last Date)</td>
                  <td className="py-2.5 px-4 font-bold text-red-600">{post.applicationLastDate || 'विज्ञप्ति अनुसार'}</td>
                </tr>
                {post.examDate && (
                  <tr className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-medium text-slate-700">परीक्षा तिथि (Exam Date)</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{post.examDate}</td>
                  </tr>
                )}
                <tr className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4 font-medium text-slate-700">प्रवेश पत्र (Admit Card Release Date)</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-700">परीक्षा से 7 से 10 दिन पूर्व</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Table 2: Application Fee (आवेदन शुल्क) */}
        {post.applicationFee && (
          <section aria-labelledby="fee-heading" className="space-y-2">
            <h3 id="fee-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" />
              <span>आवेदन शुल्क (Application Fee)</span>
            </h3>
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {post.applicationFee}
              <div className="mt-2 text-xs text-slate-500 pt-2 border-t border-slate-200">
                * शुल्क भुगतान नेट बैंकिंग, डेबिट/क्रेडिट कार्ड, यूपीआई अथवा एमपीऑनलाइन अधिकृत कियोस्क के माध्यम से कर सकते हैं।
              </div>
            </div>
          </section>
        )}

        {/* Middle Article Ad Slot */}
        <AdSlot slot={getAd('article_middle')} />

        {/* Table 3: Vacancy & Eligibility (पद विवरण एवं पात्रता) */}
        <section aria-labelledby="eligibility-heading" className="space-y-2">
          <h3 id="eligibility-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-purple-700" />
            <span>पद विवरण, शैक्षणिक योग्यता एवं पात्रता (Eligibility Details)</span>
          </h3>
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">पद का नाम (Post Name)</th>
                  <th className="py-2.5 px-4">कुल पद</th>
                  <th className="py-2.5 px-4">न्यूनतम शैक्षणिक योग्यता</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">{post.titleHindi || post.title}</td>
                  <td className="py-3 px-4 font-bold text-blue-700">{post.vacancy || '-'}</td>
                  <td className="py-3 px-4 text-slate-700">{post.qualification || 'विस्तृत नियमपुस्तिका देखें'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Age Limit & Salary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {post.ageLimit && (
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <h4 className="font-bold text-slate-900 text-sm mb-1.5 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-700" />
                <span>आयु सीमा (Age Limit)</span>
              </h4>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {post.ageLimit}
              </p>
            </div>
          )}

          {post.salary && (
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <h4 className="font-bold text-slate-900 text-sm mb-1.5 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <span>वेतनमान (Salary / Pay Scale)</span>
              </h4>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {post.salary}
              </p>
            </div>
          )}
        </div>

        {/* Selection Process */}
        {post.selectionProcess && (
          <section aria-labelledby="selection-heading" className="space-y-2">
            <h3 id="selection-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              <span>चयन प्रक्रिया (Selection Process)</span>
            </h3>
            <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {post.selectionProcess}
            </div>
          </section>
        )}

        {/* Exam Pattern */}
        {post.examPattern && (
          <section aria-labelledby="pattern-heading" className="space-y-2">
            <h3 id="pattern-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-700" />
              <span>परीक्षा पैटर्न एवं अंक योजना (Exam Pattern)</span>
            </h3>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {post.examPattern}
            </div>
          </section>
        )}

        {/* Syllabus Details */}
        {post.syllabus && (
          <section aria-labelledby="syllabus-heading" className="space-y-2">
            <h3 id="syllabus-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-700" />
              <span>पाठ्यक्रम विवरण (Syllabus Details)</span>
            </h3>
            <div className="bg-blue-50/40 p-4 rounded-xl border border-blue-150 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {post.syllabus}
            </div>
          </section>
        )}

        {/* Documents Required */}
        {post.documentsRequired && (
          <section aria-labelledby="documents-heading" className="space-y-2">
            <h3 id="documents-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-amber-700" />
              <span>आवश्यक दस्तावेज (Required Documents)</span>
            </h3>
            <div className="bg-amber-50/40 p-4 rounded-xl border border-amber-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {post.documentsRequired}
            </div>
          </section>
        )}

        {/* Detailed Content / Rules Overview */}
        {post.content && (
          <section aria-labelledby="details-heading" className="space-y-2">
            <h3 id="details-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-slate-700" />
              <span>विस्तृत जानकारी (Full Overview)</span>
            </h3>
            {post.content.includes('<') ? (
              <div 
                onClick={(e) => {
                  const anchor = (e.target as HTMLElement)?.closest('a');
                  if (anchor && anchor.href && isPdfUrl(anchor.href)) {
                    trackPdfDownload(post, anchor.href, 'content_pdf', 'job_detail_content');
                  }
                }}
                className="text-xs sm:text-sm text-slate-800 leading-relaxed overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_table]:border [&_table]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2.5 [&_th]:border [&_th]:border-slate-300 [&_td]:p-2.5 [&_td]:border [&_td]:border-slate-300 [&_h2]:text-base [&_h2]:font-bold [&_h2]:my-2 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_a]:text-blue-700 [&_a]:underline"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(post.content) }}
              />
            ) : (
              <div className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {post.content}
              </div>
            )}
          </section>
        )}

        {/* How to Apply Step-by-Step in Hindi */}
        {post.howToApply && (
          <section aria-labelledby="apply-instructions-heading" className="space-y-2">
            <h3 id="apply-instructions-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-indigo-700" />
              <span>ऑनलाइन आवेदन कैसे करें? (How to Apply Online)</span>
            </h3>
            <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-150 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {post.howToApply}
            </div>
          </section>
        )}

        {/* Prominent Action Buttons & Important Links Table */}
        <section aria-labelledby="important-links-heading" className="pt-2">
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-4 rounded-t-xl">
            <h3 id="important-links-heading" className="text-base sm:text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <span>महत्वपूर्ण आधिकारिक लिंक (Important Links)</span>
            </h3>
            <p className="text-xs text-blue-200">
              फॉर्म भरने, नोटिफिकेशन डाउनलोड करने एवं आधिकारिक पोर्टल के सीधे लिंक
            </p>
          </div>

          <div className="rounded-b-xl border border-t-0 border-slate-200 overflow-hidden bg-white shadow-xs">
            <table className="w-full text-left text-xs sm:text-sm">
              <tbody className="divide-y divide-slate-150">
                {post.applyLink && (
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      ऑनलाइन आवेदन करें (Apply Online)
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={post.applyLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackApplyOnlineClick(post, 'job_detail_links_table')}
                        className="inline-flex items-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white font-bold px-4 py-2 rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        <span>यहाँ क्लिक करें (Apply)</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                )}

                {notificationUrl && (
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      आधिकारिक नोटिफिकेशन डाउनलोड करें (Download Notification PDF)
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={notificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackNotificationOrPdfClick(post, notificationUrl, 'job_detail_links_table')}
                        className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 py-2 rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>डाउनलोड (PDF)</span>
                      </a>
                    </td>
                  </tr>
                )}

                {post.admitCardLink && (
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      प्रवेश पत्र डाउनलोड करें (Download Admit Card)
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={post.admitCardLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (isPdfUrl(post.admitCardLink)) {
                            trackPdfDownload(post, post.admitCardLink!, 'admit_card_pdf', 'job_detail_links_table');
                          } else {
                            trackOfficialNotificationClick(post, post.admitCardLink!, 'admit_card', 'job_detail_links_table');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        <span>एडमिट कार्ड लिंक</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                )}

                {post.resultLink && (
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      परीक्षा परिणाम देखें (Check Result)
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={post.resultLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (isPdfUrl(post.resultLink)) {
                            trackPdfDownload(post, post.resultLink!, 'result_pdf', 'job_detail_links_table');
                          } else {
                            trackOfficialNotificationClick(post, post.resultLink!, 'result', 'job_detail_links_table');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 py-2 rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        <span>रिजल्ट देखें</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                )}

                {post.answerKeyLink && (
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      उत्तर कुंजी डाउनलोड करें (Download Answer Key)
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={post.answerKeyLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (isPdfUrl(post.answerKeyLink)) {
                            trackPdfDownload(post, post.answerKeyLink!, 'answer_key_pdf', 'job_detail_links_table');
                          } else {
                            trackOfficialNotificationClick(post, post.answerKeyLink!, 'answer_key', 'job_detail_links_table');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 bg-purple-700 hover:bg-purple-800 text-white font-bold px-4 py-2 rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        <span>उत्तर कुंजी लिंक</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                )}

                {post.officialWebsite && (
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      विभाग की आधिकारिक वेबसाइट (Official Website)
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={post.officialWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackOfficialNotificationClick(post, post.officialWebsite!, 'official_website', 'job_detail_links_table')}
                        className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3 py-1.5 rounded-lg text-xs border border-slate-300 transition-colors cursor-pointer"
                      >
                        <span>आधिकारिक वेबसाइट</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQs Section */}
        {post.faqs && post.faqs.length > 0 && (
          <section aria-labelledby="faq-heading" className="space-y-3 pt-4 border-t border-slate-200">
            <h3 id="faq-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-blue-700" />
              <span>अक्सर पूछे जाने वाले प्रश्न (Frequently Asked Questions - FAQ)</span>
            </h3>
            <div className="space-y-2">
              {post.faqs.map((faq, index) => {
                const isOpen = openFaqIndex === index;
                return (
                  <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleFaq(index)}
                      className="w-full text-left p-3.5 flex items-center justify-between gap-3 font-bold text-xs sm:text-sm text-slate-900 hover:text-blue-700 cursor-pointer"
                    >
                      <span>Q{index + 1}: {faq.question}</span>
                      <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
                    </button>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-200/60 pt-2 bg-white">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Post Tags (Clickable for Filtering) */}
        {post.tags && post.tags.length > 0 && (
          <div className="pt-4 pb-2 border-t border-slate-200">
            <span className="text-xs font-bold text-slate-700 block mb-2 flex items-center gap-1.5">
              <TagIcon className="w-3.5 h-3.5 text-blue-700" />
              <span>संबंधित विषय एवं टैग्स (Tags):</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {post.tags.map((t) => (
                <a
                  key={t}
                  href={`/tag/${encodeURIComponent(t)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`tag/${encodeURIComponent(t)}`);
                  }}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-800 rounded-lg text-xs font-semibold border border-blue-200 transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>#{t}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Mandatory Official Disclaimer */}
        <Disclaimer />

        {/* Ad After Content */}
        <AdSlot slot={getAd('article_after')} />

      </article>

      {/* Previous & Upcoming Recruitment Updates Navigation */}
      {(prevPost || nextPost) && (
        <nav aria-label="Previous and Upcoming Recruitment Updates" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {prevPost ? (
            <a
              href={`/job/${prevPost.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectPost(prevPost.slug);
              }}
              className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 transition-all shadow-2xs block group"
            >
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                ← पिछली भर्ती अपडेट (Previous Recruitment Update)
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-blue-700 line-clamp-2 block">
                {prevPost.titleHindi || prevPost.title}
              </span>
            </a>
          ) : <div className="hidden sm:block" />}

          {nextPost ? (
            <a
              href={`/job/${nextPost.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onSelectPost(nextPost.slug);
              }}
              className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 transition-all shadow-2xs block sm:text-right group"
            >
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                आगामी भर्ती अपडेट (Next Recruitment Update) →
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-blue-700 line-clamp-2 block">
                {nextPost.titleHindi || nextPost.title}
              </span>
            </a>
          ) : <div className="hidden sm:block" />}
        </nav>
      )}

      {/* Related Posts Section */}
      {relatedPosts.length > 0 && (
        <section aria-labelledby="related-heading" className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="related-heading" className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-700" />
              <span>संबंधित अन्य महत्वपूर्ण भर्तियां (Related Jobs & Exams)</span>
            </h2>
            <a
              href={`/category/${categorySlug}`}
              onClick={(e) => {
                e.preventDefault();
                trackCategoryClick(categorySlug, categoryDisplayName, 'job_detail_explore');
                onNavigate(`category/${categorySlug}`);
              }}
              className="text-xs font-bold text-blue-700 hover:underline"
            >
              {categoryDisplayName} की सभी भर्तियां देखें →
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {relatedPosts.slice(0, 4).map((rel) => (
              <a
                key={rel.id}
                href={`/job/${rel.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectPost(rel.slug);
                }}
                className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer transition-all flex flex-col justify-between block group"
              >
                <div>
                  <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">{rel.categoryName || rel.organization}</span>
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 leading-snug line-clamp-2 mt-1 group-hover:text-blue-700 transition-colors">
                    {rel.titleHindi || rel.title}
                  </h3>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2.5 pt-2 border-t border-slate-150">
                  <span>{rel.vacancy || 'विवरण देखें'}</span>
                  <span className="text-blue-700 font-bold">भर्ती विवरण देखें →</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Explore Categories & Hub Internal Links */}
      <section aria-label="Explore Recruitment Categories" className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            प्रमुख भर्ती श्रेणियां एवं परीक्षा पोर्टल लिंक
          </h2>
          <a
            href="/categories"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('categories');
            }}
            className="text-xs font-bold text-blue-700 hover:underline"
          >
            समस्त श्रेणियां →
          </a>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/jobs"
            onClick={(e) => { e.preventDefault(); onNavigate('jobs'); }}
            className="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-800 rounded-lg text-xs font-semibold border border-slate-200 transition-colors"
          >
            सभी नवीनतम सरकारी नौकरियां
          </a>
          <a
            href="/admit-cards"
            onClick={(e) => { e.preventDefault(); onNavigate('admit-cards'); }}
            className="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-800 rounded-lg text-xs font-semibold border border-slate-200 transition-colors"
          >
            मध्य प्रदेश एडमिट कार्ड 2026
          </a>
          <a
            href="/results"
            onClick={(e) => { e.preventDefault(); onNavigate('results'); }}
            className="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-800 rounded-lg text-xs font-semibold border border-slate-200 transition-colors"
          >
            सरकारी परीक्षा परिणाम
          </a>
          <a
            href="/answer-keys"
            onClick={(e) => { e.preventDefault(); onNavigate('answer-keys'); }}
            className="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-800 rounded-lg text-xs font-semibold border border-slate-200 transition-colors"
          >
            परीक्षा उत्तर कुंजी
          </a>
          {categories.filter(c => c.active !== false).slice(0, 8).map(cat => {
            const cSlug = normalizeCategorySlug(cat.slug);
            return (
              <a
                key={cat.id}
                href={`/category/${cSlug}`}
                onClick={(e) => {
                  e.preventDefault();
                  trackCategoryClick(cSlug, cat.nameHindi || cat.nameEnglish, 'job_detail_explore');
                  onNavigate(`category/${cSlug}`);
                }}
                className="px-3 py-1.5 bg-blue-50/70 hover:bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold border border-blue-200 transition-colors"
              >
                {cat.nameHindi}
              </a>
            );
          })}
        </div>
      </section>

    </div>
  );
};
