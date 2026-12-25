import React, { useState, useEffect } from 'react';
import { Post } from '../../types';
import {
  Calendar,
  Building2,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Clock,
  CalendarClock,
  BookOpen
} from 'lucide-react';
import { isJobSaved, toggleJobSaved, BOOKMARKS_EVENT } from '../../utils/bookmarks';
import {
  getDeadlineInfo,
  getPostTypeMeta,
  isValidExternalUrl
} from '../../utils/deadlineStatus';
import { trackJobBookmark, trackJobCardClick } from '../../utils/analytics';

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
  const validFeaturedImage =
    !compact && isValidExternalUrl(post.featuredImage) && !imageError ? post.featuredImage : undefined;

  const isSyllabus = post.postType === 'syllabus';

  // Single concise one-line metadata string
  const metaParts: string[] = [typeMeta.labelHindi];
  if (!isSyllabus && post.vacancy) metaParts.push(`पद: ${post.vacancy}`);
  if (post.qualification) metaParts.push(post.qualification);
  const oneLineMeta = metaParts.join(' · ');

  // Context-aware prominent footer date (never overload Last Date for Admit Cards)
  const footerDate = (() => {
    if (post.postType === 'admit_card') {
      if (post.examDate) return { label: 'परीक्षा तिथि', value: post.examDate };
      if (post.publishedAt || post.createdAt) {
        const d = new Date(post.publishedAt || post.createdAt);
        if (!isNaN(d.getTime())) {
          return {
            label: 'जारी तिथि',
            value: d.toLocaleDateString('hi-IN', { day: 'numeric', month: 'short', year: 'numeric' })
          };
        }
      }
      return { label: 'अपडेट', value: 'प्रवेश पत्र जारी' };
    }

    if (post.postType === 'result' || post.postType === 'answer_key') {
      if (post.examDate) return { label: 'परीक्षा तिथि', value: post.examDate };
      if (post.publishedAt || post.createdAt) {
        const d = new Date(post.publishedAt || post.createdAt);
        if (!isNaN(d.getTime())) {
          return {
            label: 'अपडेट तिथि',
            value: d.toLocaleDateString('hi-IN', { day: 'numeric', month: 'short', year: 'numeric' })
          };
        }
      }
      return { label: 'स्थिति', value: typeMeta.labelHindi };
    }

    if (isSyllabus) {
      if (post.examDate) return { label: 'परीक्षा तिथि', value: post.examDate };
      if (post.publishedAt || post.createdAt) {
        const d = new Date(post.publishedAt || post.createdAt);
        if (!isNaN(d.getTime())) {
          return {
            label: 'अपडेट तिथि',
            value: d.toLocaleDateString('hi-IN', { day: 'numeric', month: 'short', year: 'numeric' })
          };
        }
      }
      return { label: 'प्रकार', value: typeMeta.labelHindi };
    }

    if (post.applicationLastDate) {
      return { label: 'अंतिम तिथि', value: post.applicationLastDate };
    }
    if (post.examDate) {
      return { label: 'परीक्षा तिथि', value: post.examDate };
    }
    return { label: 'स्थिति', value: 'तिथि घोषित नहीं' };
  })();

  // Solid high-contrast status badge (unified badge system)
  const statusBadge = (() => {
    if (post.postType === 'admit_card') {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />,
        label: 'एडमिट कार्ड'
      };
    }
    if (post.postType === 'result') {
      return {
        cls: 'bg-[#15803d] text-white',
        icon: <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />,
        label: 'परिणाम जारी'
      };
    }
    if (post.postType === 'answer_key') {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />,
        label: 'उत्तर कुंजी'
      };
    }
    if (isSyllabus) {
      return {
        cls: 'bg-[#0f2b5b] text-white',
        icon: <BookOpen className="w-3 h-3 shrink-0" aria-hidden="true" />,
        label: typeMeta.labelHindi
      };
    }

    switch (deadline.status) {
      case 'last_day':
        return {
          cls: 'bg-[#b91c1c] text-white',
          icon: <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'आज अंतिम दिन'
        };
      case 'closing_soon':
        return {
          cls: deadline.isUrgent ? 'bg-[#b91c1c] text-white' : 'bg-[#b45309] text-white',
          icon: <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'अंतिम तिथि निकट'
        };
      case 'upcoming':
        return {
          cls: 'bg-[#0f2b5b] text-white',
          icon: <CalendarClock className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'आगामी'
        };
      case 'closed':
        return {
          cls: 'bg-slate-600 text-white',
          icon: <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'आवेदन बंद'
        };
      case 'active':
        return {
          cls: 'bg-[#15803d] text-white',
          icon: <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: 'सक्रिय'
        };
      default:
        return {
          cls: 'bg-slate-700 text-white',
          icon: <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />,
          label: typeMeta.labelHindi
        };
    }
  })();

  return (
    <article className="group h-full bg-white border border-slate-200 hover:border-[#0f2b5b] rounded-xl shadow-2xs hover:shadow-sm transition-all duration-150 flex flex-col overflow-hidden">
      {/* Optional Featured Image */}
      {validFeaturedImage && (
        <a
          href={`/job/${post.slug}`}
          onClick={(e) => {
            e.preventDefault();
            trackJobCardClick(post, 'job_card');
            onSelect(post.slug);
          }}
          className="block aspect-[16/9] w-full bg-slate-100 overflow-hidden border-b border-slate-100 shrink-0"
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

      {/* Fixed-Structure Body */}
      <div className="p-4 flex-1 flex flex-col gap-2 min-w-0">
        {/* 1. Title (max 2 lines with ellipsis) + Bookmark */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <a
            href={`/job/${post.slug}`}
            onClick={(e) => {
              e.preventDefault();
              trackJobCardClick(post, 'job_card');
              onSelect(post.slug);
            }}
            className="block flex-1 min-w-0"
          >
            <h3 className="text-base font-bold text-[#0f2b5b] group-hover:text-[#1d4ed8] leading-snug line-clamp-2 min-h-[2.75rem]">
              {primaryTitle}
            </h3>
          </a>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-label={saved ? 'बुकमार्क हटाएं' : 'बुकमार्क करें'}
            aria-pressed={saved}
            className={`min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-lg transition-colors cursor-pointer shrink-0 ${
              saved
                ? 'text-[#0f2b5b] bg-slate-100'
                : 'text-slate-500 hover:text-[#0f2b5b] hover:bg-slate-100'
            }`}
            title={saved ? 'सुरक्षित (Saved)' : 'बाद के लिए सुरक्षित करें'}
          >
            <Bookmark className={`w-4 h-4 ${saved ? 'fill-[#0f2b5b]' : ''}`} aria-hidden="true" />
          </button>
        </div>

        {/* 2. Organization (single line) */}
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 min-w-0">
          <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          <span className="truncate">{post.organization || post.categoryName || 'आधिकारिक विभाग'}</span>
        </div>

        {/* 3. One-Line Meta */}
        <p className="text-[13px] text-slate-600 truncate" title={oneLineMeta}>
          {oneLineMeta}
        </p>
      </div>

      {/* 4. Pinned Bottom Footer: Prominent Bold Date + Solid Status Badge */}
      <a
        href={`/job/${post.slug}`}
        onClick={(e) => {
          e.preventDefault();
          trackJobCardClick(post, 'job_card');
          onSelect(post.slug);
        }}
        className="mt-auto px-4 py-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 min-h-[52px] group-hover:bg-slate-100/70 transition-colors"
      >
        <div className="min-w-0">
          <span className="block text-[11px] font-semibold text-slate-600 leading-none">
            {footerDate.label}
          </span>
          <span
            className={`mt-1 inline-flex items-center gap-1 text-sm font-extrabold tabular-nums truncate max-w-full ${
              deadline.isClosed && post.postType === 'job'
                ? 'text-slate-500 line-through'
                : 'text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
            <span className="truncate">{footerDate.value}</span>
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold shrink-0 whitespace-nowrap ${statusBadge.cls}`}
        >
          {statusBadge.icon}
          <span>{statusBadge.label}</span>
        </span>
      </a>
    </article>
  );
};
