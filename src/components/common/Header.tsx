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

  const primaryNavLinks = [
    { label: 'होम', en: 'Home', route: 'home', href: '/' },
    { label: 'लेटेस्ट जॉब्स', en: 'Latest Jobs', route: 'jobs', href: '/jobs' },
    { label: 'एडमिट कार्ड', en: 'Admit Cards', route: 'admit-cards', href: '/admit-cards' },
    { label: 'रिजल्ट', en: 'Results', route: 'results', href: '/results' },
    { label: 'उत्तर कुंजी', en: 'Answer Keys', route: 'answer-keys', href: '/answer-keys' },
    { label: 'सिलेबस', en: 'Syllabus', route: 'category/syllabus', href: '/category/syllabus' },
    { label: 'एडमिशन', en: 'Admissions', route: 'admissions', href: '/admissions' }
  ];

  const moreNavLinks = [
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
      {/* Main Compact Brand + Search + Saved Bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 h-15 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Mobile / Tablet Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center text-slate-700 hover:text-[#0f2b5b] hover:bg-slate-100 rounded-lg shrink-0 transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Brand Logo */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('home');
            }}
            className="flex items-center gap-2.5 min-w-0 select-none group"
            title={settings.siteName || 'MP Exam Updates'}
          >
            {settings.logoUrl || settings.logo ? (
              <img
                src={settings.logoUrl || settings.logo}
                alt={settings.siteName || 'MP Exam Updates'}
                width={140}
                height={42}
                className="h-9 sm:h-10 w-auto max-w-[140px] sm:max-w-[180px] object-contain rounded-lg shrink-0"
                referrerPolicy="no-referrer"
                decoding="async"
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#0f2b5b] text-white flex items-center justify-center font-extrabold text-sm sm:text-base tracking-tight shrink-0">
                {(settings.siteName || 'MP').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span className="block text-base sm:text-xl font-extrabold text-[#0f2b5b] tracking-tight leading-tight group-hover:text-[#1d4ed8] transition-colors truncate">
                {settings.siteName || 'MP Exam Updates'}
              </span>
              <span className="hidden sm:block text-xs text-slate-500 font-medium leading-tight truncate">
                {settings.siteTagline || 'मध्य प्रदेश सरकारी नौकरी एवं परीक्षा पोर्टल'}
              </span>
            </div>
          </a>
        </div>

        {/* Right Controls: Search + Saved Jobs */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center justify-between gap-2 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg min-h-[40px] px-3 sm:px-3.5 text-xs sm:text-sm text-slate-600 hover:text-slate-900 transition-colors sm:w-56 md:w-72 shrink-0 cursor-pointer whitespace-nowrap"
            aria-label="Search vacancies and exams"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-4 h-4 text-[#1d4ed8] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline truncate">भर्ती, एडमिट कार्ड, रिजल्ट खोजें...</span>
              <span className="sm:hidden font-semibold text-slate-700">खोजें</span>
            </span>
            <kbd className="hidden md:inline-flex items-center gap-0.5 text-[11px] font-medium bg-white text-slate-500 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
              Ctrl K
            </kbd>
          </button>

          <a
            href="/saved-jobs"
            onClick={(e) => {
              e.preventDefault();
              handleNav('saved-jobs');
            }}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors border shrink-0 whitespace-nowrap ${
              currentRoute === 'saved-jobs'
                ? 'bg-[#0f2b5b] text-white border-[#0f2b5b]'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            aria-label={`Saved jobs (${savedCount})`}
          >
            <Bookmark
              className={`w-4 h-4 shrink-0 ${
                currentRoute === 'saved-jobs'
                  ? 'fill-white text-white'
                  : savedCount > 0
                    ? 'fill-[#1d4ed8] text-[#1d4ed8]'
                    : 'text-slate-500'
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">सुरक्षित</span>
            {savedCount > 0 && (
              <span
                className={`text-[11px] font-bold tabular-nums px-1.5 py-0.2 rounded ${
                  currentRoute === 'saved-jobs' ? 'bg-white/20 text-white' : 'bg-blue-100 text-[#1e3a8a]'
                }`}
              >
                {savedCount}
              </span>
            )}
          </a>
        </div>
      </div>

      {/* Desktop Institutional Navy Navigation Strip */}
      <nav aria-label="Primary Navigation" className="hidden lg:block bg-[#0f2b5b] text-white">
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between gap-4">
          <ul className="flex items-center gap-0.5 list-none p-0 m-0">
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
                    className={`px-3.5 py-2.5 text-sm font-semibold transition-colors inline-flex items-center whitespace-nowrap shrink-0 border-b-2 ${
                      active
                        ? 'bg-[#0a1b3a] text-white border-amber-400'
                        : 'text-blue-100 border-transparent hover:bg-[#163a75] hover:text-white'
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
                  className={`px-3.5 py-2.5 text-sm font-semibold transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    moreOpen || isMoreActive
                      ? 'bg-[#0a1b3a] text-white border-amber-400'
                      : 'text-blue-100 border-transparent hover:bg-[#163a75] hover:text-white'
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
                    className="absolute left-0 top-full mt-0.5 w-72 bg-white text-slate-800 rounded-xl shadow-lg border border-slate-200 py-2 z-50"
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
                        className={`flex items-center justify-between px-4 py-2.5 text-sm font-medium transition-colors ${
                          isRouteActive(item.route)
                            ? 'bg-blue-50 text-[#1d4ed8] font-semibold'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-[#0f2b5b]'
                        }`}
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      </a>
                    ))}

                    <div className="my-1.5 border-t border-slate-100" />
                    <div className="px-4 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      परीक्षा अभ्यास संसाधन
                    </div>
                    <a
                      role="menuitem"
                      href="https://omrwallah.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1d4ed8]"
                    >
                      <span>OMRWallah — OMR Sheet Practice</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    </a>
                    <a
                      role="menuitem"
                      href="https://typingwallah.co.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1d4ed8]"
                    >
                      <span>TypingWallah — Typing Speed Test</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            </li>
          </ul>

          {/* Right Quick Links (Only real configured channels) */}
          <div className="flex items-center gap-2 shrink-0">
            {telegramUrl && (
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-100 hover:text-white px-2.5 py-1.5 rounded-md hover:bg-[#163a75] transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Telegram</span>
              </a>
            )}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200 hover:text-white px-2.5 py-1.5 rounded-md hover:bg-[#163a75] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </nav>

      {/* Responsive Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-0 top-15 sm:top-16 bg-slate-950/50 z-30 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Navigation Menu"
            className="relative z-40 lg:hidden bg-white border-b border-slate-200 shadow-xl max-h-[calc(100vh-4rem)] overflow-y-auto"
          >
            <div className="p-4 space-y-4">
              {/* Primary Sections */}
              <div>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1.5">
                  मुख्य विभाग (Main Sections)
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
                            ? 'bg-blue-50 text-[#1d4ed8]'
                            : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span>{link.label}</span>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>

              {/* Additional Portals */}
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1.5">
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
                      className="min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-between transition-colors"
                    >
                      <span>{link.label}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Exam Prep Resources */}
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1.5">
                  परीक्षा अभ्यास संसाधन
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href="https://omrwallah.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2.5 rounded-lg border border-slate-200 hover:border-blue-300 bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-between"
                  >
                    <span>OMRWallah — OMR Practice</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" aria-hidden="true" />
                  </a>
                  <a
                    href="https://typingwallah.co.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2.5 rounded-lg border border-slate-200 hover:border-blue-300 bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-between"
                  >
                    <span>TypingWallah — Typing Test</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#1d4ed8] shrink-0" aria-hidden="true" />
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
                      className="min-h-[44px] flex items-center justify-center gap-1.5 bg-[#0f2b5b] hover:bg-[#163a75] text-white px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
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
                      className="min-h-[44px] flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 rounded-lg text-xs font-semibold transition-colors"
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
