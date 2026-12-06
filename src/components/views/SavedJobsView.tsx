import React, { useState, useEffect } from 'react';
import { Post, Category, AdSlotConfig } from '../../types';
import { JobCard } from '../cards/JobCard';
import { AdSlot } from '../common/AdSlot';
import { SEOHead } from '../common/SEOHead';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { findAdSlot } from '../../utils/adSlots';
import { Bookmark, Trash2, Briefcase, FileText } from 'lucide-react';
import { getSavedJobIds, clearAllSavedJobs, BOOKMARKS_EVENT } from '../../utils/bookmarks';
import { trackJobBookmark } from '../../utils/analytics';
import { DEFAULT_BASE_URL } from '../../utils/sitemapGenerator';

interface Props {
  posts: Post[];
  categories: Category[];
  adSlots: AdSlotConfig[];
  onNavigate: (route: string) => void;
  onSelectPost: (slug: string) => void;
}

export const SavedJobsView: React.FC<Props> = ({
  posts,
  adSlots,
  onNavigate,
  onSelectPost
}) => {
  const [savedIds, setSavedIds] = useState<string[]>(() => getSavedJobIds());
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  useEffect(() => {
    const handleUpdate = () => setSavedIds(getSavedJobIds());
    window.addEventListener(BOOKMARKS_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKMARKS_EVENT, handleUpdate);
  }, []);

  const savedPosts = posts.filter(post => {
    const id = post.id?.trim().toLowerCase();
    const slug = post.slug?.trim().toLowerCase();
    return savedIds.some(saved => {
      const clean = saved.trim().toLowerCase();
      return (id && clean === id) || (slug && clean === slug);
    });
  });

  const handleConfirmClearAll = () => {
    const removedCount = savedPosts.length;
    clearAllSavedJobs();
    setSavedIds([]);
    setConfirmClear(false);
    trackJobBookmark('clear_all', 'saved_jobs_page', undefined, removedCount);
  };

  const getAd = (slotKey: string) => findAdSlot(adSlots, slotKey);

  return (
    <div className="space-y-5 max-w-7xl mx-auto px-3 sm:px-4">
      <SEOHead
        title="मेरी सुरक्षित नौकरियां एवं परीक्षा अपडेट (Saved Jobs)"
        description="आपके द्वारा बुकमार्क की गई सभी मध्य प्रदेश सरकारी भर्तियां, एडमिट कार्ड एवं परीक्षा अपडेट।"
        canonicalUrl={`${DEFAULT_BASE_URL}/saved-jobs`}
        noindex={true}
      />

      <Breadcrumbs items={[{ label: 'सुरक्षित नौकरियां (Saved Jobs)' }]} onNavigate={onNavigate} />

      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#0f2b5b] flex items-center justify-center shrink-0">
            <Bookmark className="w-5 h-5 fill-[#0f2b5b] text-[#0f2b5b]" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] sm:text-[32px] font-extrabold text-[#0f2b5b] leading-tight">
                सुरक्षित नौकरियां
              </h1>
              <span className="text-xs font-bold tabular-nums text-white bg-[#0f2b5b] px-2.5 py-0.5 rounded-full whitespace-nowrap">
                {`${savedPosts.length} ${savedPosts.length === 1 ? 'result' : 'results'}`}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-0.5">
              आपके द्वारा बुकमार्क की गई सभी सरकारी भर्तियां और परीक्षा अपडेट
            </p>
          </div>
        </div>

        {savedPosts.length > 0 && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#b91c1c] hover:bg-red-800 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>सभी हटाएं</span>
          </button>
        )}

        {confirmClear && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs">
            <span className="font-semibold text-red-900">सभी सेव पोस्ट हटाएं?</span>
            <button
              type="button"
              onClick={handleConfirmClearAll}
              className="px-2.5 py-1 bg-red-700 hover:bg-red-800 text-white rounded font-semibold cursor-pointer"
            >
              हाँ, हटाएं
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-2.5 py-1 bg-white text-slate-700 border border-slate-200 rounded font-semibold cursor-pointer"
            >
              रद्द करें
            </button>
          </div>
        )}
      </div>

      <AdSlot slot={getAd('top_content_ad') || getAd('header_ad')} />

      {savedPosts.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedPosts.map(post => (
            <JobCard key={post.id} post={post} onSelect={onSelectPost} />
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-2xs space-y-4">
          <div className="w-14 h-14 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <Bookmark className="w-7 h-7" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">कोई सुरक्षित नौकरी नहीं मिली</h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1.5">
              किसी भी भर्ती कार्ड या विवरण पृष्ठ पर बुकमार्क आइकन पर क्लिक करके आप उसे बाद में पढ़ने के लिए सुरक्षित कर सकते हैं।
            </p>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="min-h-[42px] px-5 py-2 bg-[#0f2b5b] hover:bg-[#1d4ed8] text-white rounded-lg text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <Briefcase className="w-4 h-4" aria-hidden="true" />
              <span>नवीनतम नौकरियां देखें</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admit-cards')}
              className="min-h-[42px] px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#1d4ed8]" aria-hidden="true" />
              <span>एडमिट कार्ड देखें</span>
            </button>
          </div>
        </div>
      )}

      <AdSlot slot={getAd('footer_ad') || getAd('between_posts')} />
    </div>
  );
};
