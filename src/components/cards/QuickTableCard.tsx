import React from 'react';
import { Post } from '../../types';
import { ChevronRight, ArrowRight, Calendar } from 'lucide-react';
import { getDeadlineInfo } from '../../utils/deadlineStatus';
import { trackJobCardClick } from '../../utils/analytics';

interface Props {
  title: string;
  titleEn: string;
  posts: Post[];
  accentColor: 'blue' | 'amber' | 'emerald' | 'purple';
  viewAllHref?: string;
  maxItems?: number;
  onSelectPost: (slug: string) => void;
  onViewAll: () => void;
}

export const QuickTableCard: React.FC<Props> = ({
  title,
  titleEn,
  posts,
  accentColor,
  viewAllHref,
  maxItems = 6,
  onSelectPost,
  onViewAll
}) => {
  const defaultHrefMap = {
    blue: '/jobs',
    amber: '/admit-cards',
    emerald: '/results',
    purple: '/answer-keys'
  };

  const targetHref = viewAllHref || defaultHrefMap[accentColor];

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col h-full">
      {/* Unified Dark Navy Header */}
      <div className="bg-[#0f2b5b] text-white px-4 py-3 flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2">
          <h3 className="font-bold text-base text-white leading-tight truncate">
            {title}
          </h3>
          <span className="text-[12px] text-slate-300 font-medium truncate">
            {titleEn}
          </span>
        </div>
        <a
          href={targetHref}
          onClick={(e) => {
            e.preventDefault();
            onViewAll();
          }}
          className="text-xs font-bold bg-white/15 hover:bg-white/25 text-white px-2.5 py-1.5 rounded-md transition-colors shrink-0 inline-flex items-center gap-0.5 whitespace-nowrap"
        >
          <span>सभी</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Scannable List Rows */}
      <div className="flex-1 divide-y divide-slate-100">
        {posts.slice(0, maxItems).map((post) => {
          const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
          const displayDate =
            post.postType === 'admit_card' || post.postType === 'syllabus'
              ? post.examDate
                ? `परीक्षा: ${post.examDate}`
                : ''
              : post.applicationLastDate
                ? deadline.isClosed
                  ? 'आवेदन बंद'
                  : deadline.status === 'last_day'
                    ? 'आज अंतिम दिन'
                    : post.applicationLastDate
                : '';

          return (
            <a
              key={post.id}
              href={`/job/${post.slug}`}
              onClick={(e) => {
                e.preventDefault();
                trackJobCardClick(post, 'quick_table_card');
                onSelectPost(post.slug);
              }}
              className="px-4 py-3 hover:bg-slate-50 transition-colors group flex items-start justify-between gap-2.5 min-h-[44px]"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold text-slate-900 group-hover:text-[#0f2b5b] transition-colors line-clamp-2 leading-snug">
                  {post.titleHindi || post.title}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[13px] text-slate-600">
                  {post.organization && <span className="truncate max-w-[260px]">{post.organization}</span>}
                  {displayDate && (
                    <span
                      className={`inline-flex items-center gap-1 tabular-nums font-bold ${
                        deadline.isClosed && post.postType === 'job'
                          ? 'text-slate-500'
                          : 'text-[#0f2b5b]'
                      }`}
                    >
                      <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{displayDate}</span>
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-slate-400 group-hover:text-[#0f2b5b] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5"
                aria-hidden="true"
              />
            </a>
          );
        })}
      </div>

      {/* High-Contrast Footer Link */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/80 text-center">
        <a
          href={targetHref}
          onClick={(e) => {
            e.preventDefault();
            onViewAll();
          }}
          className="min-h-[36px] text-[13px] font-bold text-[#0f2b5b] hover:text-[#163a75] underline decoration-slate-300 hover:decoration-[#0f2b5b] inline-flex items-center justify-center gap-1 group"
        >
          <span>सभी {title} देखें</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
};
