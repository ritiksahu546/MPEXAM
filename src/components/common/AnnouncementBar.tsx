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
      className="announcement-bar bg-[#0a1b3a] text-slate-100 border-b border-slate-800 text-xs sm:text-[13px] py-2 px-3 sm:px-4"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-1.5 font-semibold text-amber-300 shrink-0 whitespace-nowrap">
          <Megaphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>सूचना</span>
        </div>

        <div className="flex-1 min-w-0 truncate">
          {link ? (
            <a
              href={link}
              onClick={handleClick}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className="hover:text-amber-200 hover:underline inline-flex items-center gap-1 font-medium max-w-full truncate transition-colors"
            >
              <span className="truncate">{text}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
            </a>
          ) : (
            <span className="font-medium truncate block">{text}</span>
          )}
        </div>
      </div>
    </aside>
  );
};
