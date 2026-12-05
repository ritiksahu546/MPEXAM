import React, { useState, useEffect } from 'react';
import { Home, Briefcase, Award, Bookmark, Menu } from 'lucide-react';
import { getSavedJobsCount, BOOKMARKS_EVENT } from '../../utils/bookmarks';

interface Props {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenSearch?: () => void;
  onToggleMenu?: () => void;
  isMenuOpen?: boolean;
}

export const MobileBottomNav: React.FC<Props> = ({
  currentRoute,
  onNavigate,
  onToggleMenu,
  isMenuOpen = false
}) => {
  const [savedCount, setSavedCount] = useState<number>(() => getSavedJobsCount());

  useEffect(() => {
    const handleUpdate = () => setSavedCount(getSavedJobsCount());
    window.addEventListener(BOOKMARKS_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKMARKS_EVENT, handleUpdate);
  }, []);

  const isHome = currentRoute === 'home' || currentRoute === '';
  const isJobs =
    currentRoute === 'jobs' ||
    currentRoute === 'mp-jobs' ||
    currentRoute === 'central-jobs' ||
    currentRoute.startsWith('category/');
  const isResults = currentRoute === 'results' || currentRoute === 'admit-cards' || currentRoute === 'answer-keys';
  const isSavedJobs = currentRoute === 'saved-jobs';

  const navItems = [
    { id: 'home', label: 'होम', href: '/', route: 'home', icon: Home, isActive: isHome && !isMenuOpen },
    { id: 'jobs', label: 'नौकरी', href: '/jobs', route: 'jobs', icon: Briefcase, isActive: isJobs && !isMenuOpen },
    { id: 'results', label: 'रिजल्ट', href: '/results', route: 'results', icon: Award, isActive: isResults && !isMenuOpen },
    {
      id: 'saved-jobs',
      label: 'सुरक्षित',
      href: '/saved-jobs',
      route: 'saved-jobs',
      icon: Bookmark,
      badgeCount: savedCount,
      isActive: isSavedJobs && !isMenuOpen
    }
  ];

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-sm px-1 pt-1 safe-area-pb flex items-center justify-around"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <a
            key={item.id}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(item.route);
            }}
            aria-current={item.isActive ? 'page' : undefined}
            className={`flex-1 flex flex-col items-center justify-center min-h-[48px] px-1 rounded-lg transition-colors select-none ${
              item.isActive
                ? 'text-[#0f2b5b] font-bold'
                : 'text-slate-600 hover:text-slate-900 font-medium'
            }`}
          >
            <div className="relative">
              <Icon
                className={`w-5 h-5 ${item.isActive ? 'text-[#1d4ed8]' : 'text-slate-500'}`}
                aria-hidden="true"
              />
              {item.badgeCount && item.badgeCount > 0 ? (
                <span className="absolute -top-1.5 -right-2.5 bg-[#1d4ed8] text-white font-bold tabular-nums text-[10px] min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center border border-white">
                  {item.badgeCount}
                </span>
              ) : null}
            </div>
            <span className="text-[11px] leading-tight mt-0.5 truncate max-w-[64px]">
              {item.label}
            </span>
          </a>
        );
      })}

      <button
        type="button"
        onClick={() => {
          if (onToggleMenu) {
            onToggleMenu();
          } else {
            onNavigate('categories');
          }
        }}
        aria-expanded={isMenuOpen}
        className={`flex-1 flex flex-col items-center justify-center min-h-[48px] px-1 rounded-lg transition-colors select-none cursor-pointer ${
          isMenuOpen
            ? 'text-[#0f2b5b] font-bold'
            : 'text-slate-600 hover:text-slate-900 font-medium'
        }`}
      >
        <Menu
          className={`w-5 h-5 ${isMenuOpen ? 'text-[#1d4ed8]' : 'text-slate-500'}`}
          aria-hidden="true"
        />
        <span className="text-[11px] leading-tight mt-0.5 truncate max-w-[64px]">
          मेनू
        </span>
      </button>
    </nav>
  );
};
