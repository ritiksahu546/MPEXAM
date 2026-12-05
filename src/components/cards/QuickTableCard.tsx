import React from 'react';
import { Post } from '../../types';
import { ChevronRight, ArrowRight, Calendar } from 'lucide-react';
import { getDeadlineInfo } from '../../utils/deadlineStatus';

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
  const themeMap = {
    blue: {
      header: 'bg-[#0f2b5b] text-white',
      defaultHref: '/jobs'
    },
    amber: {
      header: 'bg-[#163a75] text-white',
      defaultHref: '/admit-cards'
    },
    emerald: {
      header: 'bg-[#0f2b5b] text-white',
      defaultHref: '/results'
    },
    purple: {
      header: 'bg-slate-800 text-white',
      defaultHref: '/answer-keys'
    }
  };

  const theme = themeMap[accentColor];
  const targetHref = viewAllHref || theme.defaultHref;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col h-full">
      {/* Institutional Navy Header */}
      <div className={`${theme.header} px-4 py-3 flex items-center justify-between gap-2 min-w-0`}>
        <div className="min-w-0">
          <h3 className="font-bold text-sm sm:text-base text-white leading-tight truncate">
            {title}
          </h3>
          <span className="text-[11px] text-blue-200 font-medium block truncate mt-0.5">
            {titleEn}
          </span>
        </div>
        <a
          href={targetHref}
          onClick={(e) => {
            e.preventDefault();
            onViewAll();
          }}
          className="text-xs font-semibold bg-white/15 hover:bg-white/25 text-white px-2.5 py-1.5 rounded-md transition-colors shrink-0 inline-flex items-center gap-0.5 whitespace-nowrap"
        >
          <span>सभी</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Scannable List Rows */}
      <div className="flex-1 divide-y divide-slate-100">
        {posts.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-500">
            वर्तमान में कोई नया अपडेट उपलब्ध नहीं है।
          </div>
        ) : (
          posts.slice(0, maxItems).map((post) => {
            const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
            return (
              <a
                key={post.id}
                href={`/job/${post.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectPost(post.slug);
                }}
                className="px-4 py-3 hover:bg-slate-50 transition-colors group flex items-start justify-between gap-2.5 block"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-[13px] font-semibold text-slate-900 group-hover:text-[#1d4ed8] transition-colors line-clamp-2 leading-snug">
                    {post.titleHindi || post.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-slate-500">
                    {post.organization && <span className="truncate max-w-[180px]">{post.organization}</span>}
                    {post.applicationLastDate && (
                      <span
                        className={`inline-flex items-center gap-1 tabular-nums font-medium ${
                          deadline.isClosed
                            ? 'text-slate-400'
                            : deadline.isUrgent
                              ? 'text-red-700 font-semibold'
                              : 'text-slate-600'
                        }`}
                      >
                        <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          {deadline.isClosed
                            ? 'आवेदन बंद'
                            : deadline.status === 'last_day'
                              ? 'आज अंतिम दिन'
                              : post.applicationLastDate}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-slate-300 group-hover:text-[#1d4ed8] group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              </a>
            );
          })
        )}
      </div>

      {/* Footer Link */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-center">
        <a
          href={targetHref}
          onClick={(e) => {
            e.preventDefault();
            onViewAll();
          }}
          className="text-xs font-bold text-[#1d4ed8] hover:text-[#0f2b5b] inline-flex items-center gap-1 group"
        >
          <span>सभी {title} देखें</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
};
