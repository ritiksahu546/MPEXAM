import React from 'react';
import { Megaphone, ChevronRight } from 'lucide-react';
import { SiteSettings } from '../../types';

interface Props {
  settings: SiteSettings;
  onNavigate: (route: string) => void;
}

export const AnnouncementBar: React.FC<Props> = ({ settings, onNavigate }) => {
  const isSectionEnabled = settings.homepageSections?.announcementBar !== false;
  const isBarEnabled = (settings.announcement?.enabled ?? settings.tickerEnabled) !== false;
  const text = (settings.announcement?.text || settings.tickerText || '').trim();
  const link = (settings.announcement?.link || settings.tickerLink || '').trim();

  if (!isSectionEnabled || !isBarEnabled || !text) {
    return null;
  }

  const isExternal = link.startsWith('http://') || link.startsWith('https://');

  const handleClick = (e: React.MouseEvent) => {
    if (link && !isExternal) {
      e.preventDefault();
      const cleanPath = link.replace(/^#\/?/, '').replace(/^\//, '');
      onNavigate(cleanPath);
    }
  };

  return (
    <aside
      aria-label="Important announcement"
      className="announcement-bar bg-[#0a1b3a] text-slate-100 border-b border-slate-800 text-[13px] py-2 px-3 sm:px-4"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 bg-amber-600 text-white text-[11px] font-bold px-2 py-0.5 rounded shrink-0 mt-0.5 sm:mt-0 whitespace-nowrap">
            <Megaphone className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>सूचना</span>
          </span>
          <p className="text-slate-100 font-medium leading-snug break-words">
            {text}
          </p>
        </div>

        {link && (
          <a
            href={link}
            onClick={handleClick}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center gap-1 text-white bg-[#15803d] hover:bg-[#166534] font-semibold text-xs px-3 py-1 rounded-md shrink-0 whitespace-nowrap transition-colors"
          >
            <span>देखें</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        )}
      </div>
    </aside>
  );
};
