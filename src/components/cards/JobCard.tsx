import React, { useState, useEffect } from 'react';
import { Post } from '../../types';
import {
  Calendar,
  Building2,
  GraduationCap,
  Users,
  ArrowRight,
  Clock,
  ExternalLink,
  FileText,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  XCircle,
  CalendarClock
} from 'lucide-react';
import { isJobSaved, toggleJobSaved, BOOKMARKS_EVENT } from '../../utils/bookmarks';
import {
  getDeadlineInfo,
  getPostTypeMeta,
  isValidExternalUrl
} from '../../utils/deadlineStatus';
import {
  trackApplyOnlineClick,
  trackNotificationOrPdfClick,
  trackJobBookmark
} from '../../utils/analytics';

interface Props {
  post: Post;
  onSelect: (slug: string) => void;
  compact?: boolean;
}

export const JobCard: React.FC<Props> = ({ post, onSelect, compact = false }) => {
  const [saved, setSaved] = useState<boolean>(() => isJobSaved(post.slug || post.id));
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setSaved(isJobSaved(post.slug || post.id));
    const handleUpdate = () => setSaved(isJobSaved(post.slug || post.id));
    window.addEventListener(BOOKMARKS_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKMARKS_EVENT, handleUpdate);
  }, [post.id, post.slug]);

  const handleToggleBookmark = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newState = toggleJobSaved({ id: post.id, slug: post.slug });
    setSaved(newState);
    trackJobBookmark(newState ? 'add' : 'remove', 'job_card', post);
  };

  const typeMeta = getPostTypeMeta(post.postType);
  const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);

  const primaryTitle = (post.titleHindi || post.title || '').trim();
  const secondaryTitle =
    post.titleHindi &&
    post.title &&
    post.titleHindi.trim().toLowerCase() !== post.title.trim().toLowerCase()
      ? post.title.trim()
      : '';

  const showDeadlineStatus = post.postType === 'job' || post.postType === 'admission' || Boolean(post.applicationLastDate);

  const statusVisual = (() => {
    switch (deadline.status) {
      case 'last_day':
        return {
          textClass: 'text-red-700 font-bold',
          bgClass: 'bg-red-50',
          icon: <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />,
          label: 'आज अंतिम दिन'
        };
      case 'closing_soon':
        return {
          textClass: deadline.isUrgent ? 'text-red-700 font-bold' : 'text-amber-800 font-semibold',
          bgClass: deadline.isUrgent ? 'bg-red-50' : 'bg-amber-50',
          icon: <Clock className={`w-3.5 h-3.5 shrink-0 ${deadline.isUrgent ? 'text-red-600' : 'text-amber-700'}`} aria-hidden="true" />,
          label: deadline.shortLabel
        };
      case 'upcoming':
        return {
          textClass: 'text-[#1d4ed8] font-semibold',
          bgClass: 'bg-blue-50',
          icon: <CalendarClock className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" aria-hidden="true" />,
          label: deadline.shortLabel
        };
      case 'closed':
        return {
          textClass: 'text-slate-600 font-semibold',
          bgClass: 'bg-slate-100',
          icon: <XCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />,
          label: 'आवेदन बंद'
        };
      case 'active':
        return {
          textClass: 'text-emerald-800 font-semibold',
          bgClass: 'bg-emerald-50',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />,
          label: 'सक्रिय'
        };
      default:
        return {
          textClass: 'text-slate-600 font-medium',
          bgClass: 'bg-slate-100',
          icon: <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />,
          label: 'तिथि घोषित नहीं'
        };
    }
  })();

  const validApplyLink = isValidExternalUrl(post.applyLink) && !deadline.isClosed ? post.applyLink : undefined;
  const rawNotificationUrl = post.notificationPdf || post.notificationLink;
  const validNotificationUrl = isValidExternalUrl(rawNotificationUrl) ? rawNotificationUrl : undefined;
  const validFeaturedImage = !compact && isValidExternalUrl(post.featuredImage) && !imageError ? post.featuredImage : undefined;

  return (
    <article className="group bg-white border border-slate-200 hover:border-[#1d4ed8]/60 rounded-xl shadow-2xs hover:shadow-sm transition-all duration-150 flex flex-col justify-between overflow-hidden">
      {/* Optional Featured Image with clean aspect ratio */}
      {validFeaturedImage && (
        <a
          href={`/job/${post.slug}`}
          onClick={(e) => {
            e.preventDefault();
            onSelect(post.slug);
          }}
          className="block aspect-[16/9] w-full bg-slate-100 overflow-hidden border-b border-slate-100"
        >
          <img
            src={validFeaturedImage}
            alt={primaryTitle}
            loading="lazy"
            decoding="async"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
            referrerPolicy="no-referrer"
          />
        </a>
      )}

      <div className="p-4 flex-1 flex flex-col">
        {/* Top Row: Clean Post Type + Semantic Status + Bookmark (Zero Pill Clutter) */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${typeMeta.accentTextClass}`}>
              {typeMeta.labelHindi}
            </span>
            {showDeadlineStatus && (
              <>
                <span className="text-slate-300" aria-hidden="true">•</span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded ${statusVisual.bgClass} ${statusVisual.textClass}`}
                >
                  {statusVisual.icon}
                  <span>{statusVisual.label}</span>
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-label={saved ? 'बुकमार्क हटाएं' : 'बुकमार्क करें'}
            aria-pressed={saved}
            className={`min-w-[36px] min-h-[36px] -mt-1 -mr-1 flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${
              saved
                ? 'text-[#1d4ed8] bg-blue-50'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
            title={saved ? 'सुरक्षित (Saved)' : 'बाद के लिए सुरक्षित करें'}
          >
            <Bookmark className={`w-4 h-4 ${saved ? 'fill-[#1d4ed8]' : ''}`} aria-hidden="true" />
          </button>
        </div>

        {/* Organization */}
        {post.organization && (
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-1.5 min-w-0">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{post.organization}</span>
          </div>
        )}

        {/* Primary Title */}
        <a
          href={`/job/${post.slug}`}
          onClick={(e) => {
            e.preventDefault();
            onSelect(post.slug);
          }}
          className="block group-hover:text-[#1d4ed8] transition-colors mb-2"
        >
          <h3 className="text-[15px] sm:text-base font-bold text-slate-900 group-hover:text-[#1d4ed8] leading-snug line-clamp-2">
            {primaryTitle}
          </h3>
          {secondaryTitle && (
            <p className="text-xs text-slate-500 line-clamp-1 mt-0.5 font-normal">
              {secondaryTitle}
            </p>
          )}
        </a>

        {/* Concise Metadata Grid (Only renders real populated fields) */}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs pt-2.5 mt-auto border-t border-slate-100">
          {post.vacancy && (
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500 flex items-center gap-1">
                <Users className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                <span>कुल पद</span>
              </dt>
              <dd className="font-bold text-slate-900 tabular-nums truncate mt-0.5">
                {post.vacancy}
              </dd>
            </div>
          )}

          {post.applicationLastDate && (
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                <span>अंतिम तिथि</span>
              </dt>
              <dd
                className={`font-bold tabular-nums truncate mt-0.5 ${
                  deadline.isClosed
                    ? 'text-slate-500 line-through'
                    : deadline.isUrgent
                      ? 'text-red-700'
                      : 'text-slate-900'
                }`}
              >
                {post.applicationLastDate}
              </dd>
            </div>
          )}

          {post.qualification && (
            <div className="col-span-2 min-w-0">
              <dt className="text-[11px] text-slate-500 flex items-center gap-1">
                <GraduationCap className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                <span>योग्यता</span>
              </dt>
              <dd className="font-medium text-slate-800 truncate mt-0.5" title={post.qualification}>
                {post.qualification}
              </dd>
            </div>
          )}

          {post.examDate && !post.qualification && (
            <div className="col-span-2 min-w-0">
              <dt className="text-[11px] text-slate-500 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                <span>परीक्षा तिथि</span>
              </dt>
              <dd className="font-semibold text-[#0f2b5b] tabular-nums truncate mt-0.5">
                {post.examDate}
              </dd>
            </div>
          )}
        </dl>
      </div>

      {/* Card Footer Actions */}
      <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
        <a
          href={`/job/${post.slug}`}
          onClick={(e) => {
            e.preventDefault();
            onSelect(post.slug);
          }}
          className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[#0f2b5b] hover:text-[#1d4ed8] transition-colors py-1"
        >
          <span>{typeMeta.ctaLabel}</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </a>

        <div className="flex items-center gap-1.5 shrink-0">
          {validNotificationUrl && (
            <a
              href={validNotificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                trackNotificationOrPdfClick(post, validNotificationUrl, 'job_card');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
              title="अधिसूचना PDF"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>PDF</span>
            </a>
          )}

          {validApplyLink && post.postType === 'job' && (
            <a
              href={validApplyLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                trackApplyOnlineClick(post, 'job_card');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1d4ed8] hover:bg-[#0f2b5b] text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <span>आवेदन</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
};
