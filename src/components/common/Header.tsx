import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Bookmark,
  Send,
  MessageCircle,
  ExternalLink
} from 'lucide-react';
import { SiteSettings, Category } from '../../types';
import { getSavedJobsCount, BOOKMARKS_EVENT } from '../../utils/bookmarks';
import { isValidExternalUrl } from '../../utils/deadlineStatus';
import { trackCategoryClick } from '../../utils/analytics';

interface Props {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenSearch: () => void;
  settings: SiteSettings;
  categories: Category[];
  isAdminLoggedIn: boolean;
  mobileMenuOpen?: boolean;
  setMobileMenuOpen?: React.Dispatch<React.SetStateAction<boolean>>;
}

export const Header: React.FC<Props> = ({
  currentRoute,
  onNavigate,
  onOpenSearch,
  settings,
  mobileMenuOpen: controlledMobileOpen,
  setMobileMenuOpen: setControlledMobileOpen
}) => {
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);
  const mobileMenuOpen = controlledMobileOpen !== undefined ? controlledMobileOpen : internalMobileOpen;
  const setMobileMenuOpen = setControlledMobileOpen || setInternalMobileOpen;

  const [moreOpen, setMoreOpen] = useState(false);
  const [savedCount, setSavedCount] = useState<number>(() => getSavedJobsCount());
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleUpdate = () => setSavedCount(getSavedJobsCount());
    window.addEventListener(BOOKMARKS_EVENT, handleUpdate);
    return () => window.removeEventListener(BOOKMARKS_EVENT, handleUpdate);
  }, []);

  // Close More dropdown on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [setMobileMenuOpen]);

  const handleNav = (route: string, label?: string) => {
    if (route.startsWith('category/')) {
      const slug = route.replace(/^category\//, '');
      trackCategoryClick(slug, label || slug, 'header_nav');
    }
    onNavigate(route);
    setMoreOpen(false);
    setMobileMenuOpen(false);
  };

  // Single unified search trigger: focuses hero search on Home, opens modal on inner pages
  const handleSearchClick = () => {
    setMobileMenuOpen(false);
    setMoreOpen(false);
    const isHome = currentRoute === 'home' || currentRoute === '';
    if (isHome) {
      const heroInput = document.getElementById('hero-portal-search') as HTMLInputElement | null;
      if (heroInput) {
        heroInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => heroInput.focus(), 180);
        return;
      }
    }
    onOpenSearch();
  };

  const primaryNavLinks = [
    { label: 'होम', route: 'home', href: '/' },
    { label: 'लेटेस्ट जॉब्स', route: 'jobs', href: '/jobs' },
    { label: 'एडमिट कार्ड', route: 'admit-cards', href: '/admit-cards' },
    { label: 'रिजल्ट', route: 'results', href: '/results' },
    { label: 'उत्तर कुंजी', route: 'answer-keys', href: '/answer-keys' }
  ];

  const moreNavLinks = [
    { label: 'सिलेबस (Syllabus)', route: 'category/syllabus', href: '/category/syllabus' },
    { label: 'एडमिशन (Admissions)', route: 'admissions', href: '/admissions' },
    { label: 'एमपी सरकारी नौकरी (MP Govt Jobs)', route: 'mp-jobs', href: '/mp-jobs' },
    { label: 'केंद्र सरकार नौकरी (Central Govt Jobs)', route: 'central-jobs', href: '/central-jobs' },
    { label: 'परीक्षा कैलेंडर (Exam Calendar)', route: 'exam-calendar', href: '/exam-calendar' },
    { label: 'पिछले वर्ष के पेपर (Previous Papers)', route: 'category/previous-papers', href: '/category/previous-papers' },
    { label: 'सरकारी योजनाएं (Govt Schemes)', route: 'category/sarkari-yojana', href: '/category/sarkari-yojana' },
    { label: 'सभी श्रेणियां (All Categories)', route: 'categories', href: '/categories' }
  ];

  const rawTelegram = settings.socialLinks?.telegram || settings.telegramLink;
  const rawWhatsapp = settings.socialLinks?.whatsapp || settings.whatsappLink;
  const telegramUrl = isValidExternalUrl(rawTelegram, true) ? rawTelegram : undefined;
  const whatsappUrl = isValidExternalUrl(rawWhatsapp, true) ? rawWhatsapp : undefined;

  const isRouteActive = (route: string) => {
    if (route === 'home') return currentRoute === 'home' || currentRoute === '';
    return currentRoute === route || currentRoute.startsWith(`${route}/`);
  };

  const isMoreActive = moreNavLinks.some(item => isRouteActive(item.route));

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
      {/* Slim Single-Row Sticky Navigation Bar (56-64px tall) */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4 xl:gap-6 min-w-0">
        {/* Zone 1: Brand + Mobile Menu Button */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center text-[#0f2b5b] hover:bg-slate-100 rounded-lg shrink-0 transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('home');
            }}
            className="flex items-center gap-2.5 min-w-0 select-none group whitespace-nowrap shrink-0"
            title={settings.siteName || 'MP Exam Updates'}
          >
            {settings.logoUrl || settings.logo ? (
              <img
                src={settings.logoUrl || settings.logo}
                alt={settings.siteName || 'MP Exam Updates'}
                width={132}
                height={36}
                className="h-8 sm:h-9 w-auto max-w-[132px] object-contain rounded-md shrink-0"
                referrerPolicy="no-referrer"
                decoding="async"
              />
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0f2b5b] text-white flex items-center justify-center font-extrabold text-sm tracking-tight shrink-0">
                {(settings.siteName || 'MP').slice(0, 2).toUpperCase()}
              </div>
            )}
            <span className="text-base sm:text-lg font-extrabold text-[#0f2b5b] tracking-tight leading-none group-hover:text-[#163a75] transition-colors whitespace-nowrap">
              {settings.siteName || 'MP Exam Updates'}
            </span>
          </a>
        </div>

        {/* Zone 2: Single-Line Desktop Navigation Links */}
        <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-1 min-w-0">
          <ul className="flex items-center gap-1 xl:gap-1.5 list-none p-0 m-0">
            {primaryNavLinks.map((link) => {
              const active = isRouteActive(link.route);
              return (
                <li key={link.route}>
                  <a
                    href={link.href}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav(link.route, link.label);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`px-2.5 xl:px-3 py-2 text-[14px] font-semibold transition-colors inline-flex items-center whitespace-nowrap shrink-0 rounded-md border-b-2 ${
                      active
                        ? 'text-[#0f2b5b] border-[#0f2b5b] bg-slate-50'
                        : 'text-slate-700 border-transparent hover:text-[#0f2b5b] hover:bg-slate-50'
                    }`}
                  >
                    {link.label}
                  </a>
                </li>
              );
            })}

            {/* Accessible More Dropdown */}
            <li className="relative">
              <div ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen(prev => !prev)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  className={`px-2.5 xl:px-3 py-2 text-[14px] font-semibold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border-b-2 cursor-pointer ${
                    moreOpen || isMoreActive
                      ? 'text-[#0f2b5b] border-[#0f2b5b] bg-slate-50'
                      : 'text-slate-700 border-transparent hover:text-[#0f2b5b] hover:bg-slate-50'
                  }`}
                >
                  <span>अधिक</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {moreOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1.5 w-72 bg-white text-slate-800 rounded-xl shadow-lg border border-slate-200 py-2 z-50"
                  >
                    {moreNavLinks.map((item) => (
                      <a
                        key={item.route}
                        role="menuitem"
                        href={item.href}
                        onClick={(e) => {
                          e.preventDefault();
                          handleNav(item.route, item.label);
                        }}
                        className={`flex items-center justify-between px-4 py-2.5 text-[13px] font-medium transition-colors ${
                          isRouteActive(item.route)
                            ? 'bg-slate-100 text-[#0f2b5b] font-bold'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-[#0f2b5b]'
                        }`}
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      </a>
                    ))}

                    <div className="my-1.5 border-t border-slate-100" />
                    <div className="px-4 py-1 text-[11px] font-bold text-slate-500">
                      परीक्षा अभ्यास संसाधन
                    </div>
                    <a
                      role="menuitem"
                      href="https://omrwallah.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 hover:text-[#0f2b5b]"
                    >
                      <span>OMRWallah — OMR Practice</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    </a>
                    <a
                      role="menuitem"
                      href="https://typingwallah.co.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-4 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 hover:text-[#0f2b5b]"
                    >
                      <span>TypingWallah — Typing Test</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            </li>
          </ul>
        </nav>

        {/* Zone 3: Compact Search Icon Button + Saved Jobs Icon */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSearchClick}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#0f2b5b] hover:bg-[#163a75] text-white transition-colors shrink-0 cursor-pointer"
            aria-label="खोजें (Search)"
            title="खोजें (Ctrl+K)"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>

          <a
            href="/saved-jobs"
            onClick={(e) => {
              e.preventDefault();
              handleNav('saved-jobs');
            }}
            className={`relative min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
              currentRoute === 'saved-jobs'
                ? 'bg-[#0f2b5b] text-white border-[#0f2b5b]'
                : 'bg-white hover:bg-slate-100 text-[#0f2b5b] border-slate-200'
            }`}
            aria-label={`सुरक्षित नौकरियां (${savedCount})`}
            title="सुरक्षित नौकरियां (Saved Jobs)"
          >
            <Bookmark
              className={`w-4 h-4 shrink-0 ${
                currentRoute === 'saved-jobs'
                  ? 'fill-white text-white'
                  : savedCount > 0
                    ? 'fill-[#0f2b5b] text-[#0f2b5b]'
                    : 'text-[#0f2b5b]'
              }`}
              aria-hidden="true"
            />
            {savedCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#15803d] text-white text-[10px] font-bold tabular-nums flex items-center justify-center border border-white">
                {savedCount}
              </span>
            )}
          </a>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-0 top-14 sm:top-16 bg-slate-950/50 z-30 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Navigation Menu"
            className="relative z-40 lg:hidden bg-white border-b border-slate-200 shadow-xl max-h-[calc(100vh-4rem)] overflow-y-auto pb-20"
          >
            <div className="p-4 space-y-4">
              {/* Primary Sections */}
              <div>
                <div className="text-[12px] font-bold text-slate-600 px-2 mb-1.5">
                  मुख्य विभाग
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {primaryNavLinks.map((link) => {
                    const active = isRouteActive(link.route);
                    return (
                      <a
                        key={link.route}
                        href={link.href}
                        onClick={(e) => {
                          e.preventDefault();
                          handleNav(link.route, link.label);
                        }}
                        className={`min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-between transition-colors ${
                          active
                            ? 'bg-[#0f2b5b] text-white'
                            : 'text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span>{link.label}</span>
                        <ChevronRight className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>

              {/* Additional Portals */}
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[12px] font-bold text-slate-600 px-2 mb-1.5">
                  अन्य श्रेणियां एवं कैलेंडर
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {moreNavLinks.map((link) => (
                    <a
                      key={link.route}
                      href={link.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav(link.route, link.label);
                      }}
                      className="min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100 flex items-center justify-between transition-colors"
                    >
                      <span>{link.label}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Exam Prep Resources */}
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[12px] font-bold text-slate-600 px-2 mb-1.5">
                  परीक्षा अभ्यास संसाधन
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href="https://omrwallah.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2.5 rounded-lg border border-slate-200 hover:border-[#0f2b5b] bg-slate-50 text-[13px] font-semibold text-slate-800 flex items-center justify-between"
                  >
                    <span>OMRWallah — OMR Practice</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  </a>
                  <a
                    href="https://typingwallah.co.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2.5 rounded-lg border border-slate-200 hover:border-[#0f2b5b] bg-slate-50 text-[13px] font-semibold text-slate-800 flex items-center justify-between"
                  >
                    <span>TypingWallah — Typing Test</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Configured Social Alerts Only */}
              {(telegramUrl || whatsappUrl) && (
                <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                  {telegramUrl && (
                    <a
                      href={telegramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] flex items-center justify-center gap-1.5 bg-[#0f2b5b] hover:bg-[#163a75] text-white px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>Telegram</span>
                    </a>
                  )}
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] flex items-center justify-center gap-1.5 bg-[#15803d] hover:bg-[#166534] text-white px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </header>
  );
};
