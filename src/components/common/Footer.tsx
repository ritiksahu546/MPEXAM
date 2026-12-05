import React from 'react';
import { SiteSettings, Category, ImportantLink } from '../../types';
import {
  ShieldAlert,
  Send,
  MessageCircle,
  Youtube,
  Facebook,
  Mail,
  ExternalLink,
  ArrowUp,
  Lock
} from 'lucide-react';
import { normalizeCategorySlug } from '../../utils/sitemapGenerator';
import { isValidExternalUrl } from '../../utils/deadlineStatus';
import { trackCategoryClick, openCookiePreferences } from '../../utils/analytics';

interface Props {
  settings: SiteSettings;
  categories: Category[];
  importantLinks?: ImportantLink[];
  onNavigate: (route: string) => void;
  isAdminLoggedIn?: boolean;
}

export const Footer: React.FC<Props> = ({
  settings,
  categories,
  importantLinks = [],
  onNavigate,
  isAdminLoggedIn = false
}) => {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Deduplicate active categories by canonical slug
  const uniqueCategories: Category[] = [];
  const seenSlugs = new Set<string>();
  for (const cat of categories) {
    if (!cat || cat.active === false) continue;
    const slug = normalizeCategorySlug(cat.slug);
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    uniqueCategories.push({ ...cat, slug });
  }
  const activeCategories = uniqueCategories.slice(0, 8);
  const activeLinks = importantLinks
    .filter(l => l.active !== false && isValidExternalUrl(l.url))
    .slice(0, 6);

  const rawTelegram = settings.socialLinks?.telegram || settings.telegramLink;
  const rawWhatsapp = settings.socialLinks?.whatsapp || settings.whatsappLink;
  const rawYoutube = settings.socialLinks?.youtube || settings.youtubeLink;
  const rawFacebook = settings.socialLinks?.facebook || settings.facebookLink;

  const telegramUrl = isValidExternalUrl(rawTelegram, true) ? rawTelegram : undefined;
  const whatsappUrl = isValidExternalUrl(rawWhatsapp, true) ? rawWhatsapp : undefined;
  const youtubeUrl = isValidExternalUrl(rawYoutube) ? rawYoutube : undefined;
  const facebookUrl = isValidExternalUrl(rawFacebook) ? rawFacebook : undefined;

  return (
    <footer className="bg-[#0a1b3a] text-slate-300 border-t border-slate-800 pt-10 pb-8 mt-12 text-sm">
      <div className="max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
          {/* Column 1: Portal Overview */}
          <div className="space-y-3.5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-2.5"
            >
              {settings.logoUrl || settings.logo ? (
                <img
                  src={settings.logoUrl || settings.logo}
                  alt={settings.siteName || 'MP Exam Updates'}
                  width={130}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  className="h-9 w-auto max-w-[130px] object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-[#1d4ed8] text-white flex items-center justify-center font-extrabold text-base">
                  {(settings.siteName || 'MP').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <span className="block text-base font-extrabold text-white tracking-tight">
                  {settings.siteName || 'MP Exam Updates'}
                </span>
                <span className="block text-xs text-slate-400">
                  {settings.siteTagline || 'मध्य प्रदेश भर्ती एवं परीक्षा पोर्टल'}
                </span>
              </div>
            </a>

            <p className="text-xs text-slate-400 leading-relaxed">
              {settings.siteDescription ||
                settings.description ||
                'मध्य प्रदेश एवं केंद्र सरकार की नवीनतम सरकारी नौकरियां, एडमिट कार्ड, परीक्षा परिणाम, उत्तर कुंजी और सिलेबस की सटीक व समयबद्ध जानकारी।'}
            </p>

            {/* Quick Section Links */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-slate-300">
              <a href="/jobs" onClick={(e) => { e.preventDefault(); onNavigate('jobs'); }} className="hover:text-white hover:underline">
                लेटेस्ट जॉब्स
              </a>
              <a href="/admit-cards" onClick={(e) => { e.preventDefault(); onNavigate('admit-cards'); }} className="hover:text-white hover:underline">
                एडमिट कार्ड
              </a>
              <a href="/results" onClick={(e) => { e.preventDefault(); onNavigate('results'); }} className="hover:text-white hover:underline">
                रिजल्ट
              </a>
              <a href="/answer-keys" onClick={(e) => { e.preventDefault(); onNavigate('answer-keys'); }} className="hover:text-white hover:underline">
                उत्तर कुंजी
              </a>
              <a href="/admissions" onClick={(e) => { e.preventDefault(); onNavigate('admissions'); }} className="hover:text-white hover:underline">
                एडमिशन
              </a>
            </div>

            {/* Social Links — Rendered Only If Configured */}
            {(telegramUrl || whatsappUrl || youtubeUrl || facebookUrl || settings.contactEmail) && (
              <div className="flex items-center gap-2.5 pt-2">
                {telegramUrl && (
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
                    aria-label="Telegram Channel"
                  >
                    <Send className="w-4 h-4" />
                  </a>
                )}
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
                    aria-label="WhatsApp Channel"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                )}
                {youtubeUrl && (
                  <a
                    href={youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
                    aria-label="YouTube Channel"
                  >
                    <Youtube className="w-4 h-4" />
                  </a>
                )}
                {facebookUrl && (
                  <a
                    href={facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
                    aria-label="Facebook Page"
                  >
                    <Facebook className="w-4 h-4" />
                  </a>
                )}
                {settings.contactEmail && (
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
                    aria-label="Email Support"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Column 2: Popular Categories */}
          <div>
            <h4 className="text-white font-bold text-sm uppercase tracking-wide mb-3 pb-2 border-b border-slate-800">
              प्रमुख श्रेणियां
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              {activeCategories.map((cat) => (
                <li key={cat.slug}>
                  <a
                    href={`/category/${cat.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      trackCategoryClick(cat.slug, cat.nameHindi || cat.nameEnglish, 'footer_nav');
                      onNavigate(`category/${cat.slug}`);
                    }}
                    className="hover:text-white transition-colors inline-block py-0.5"
                  >
                    {cat.nameHindi || cat.nameEnglish}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/categories"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('categories');
                  }}
                  className="text-blue-300 hover:text-white font-semibold transition-colors inline-block py-0.5"
                >
                  सभी श्रेणियां देखें →
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Exam Preparation Resources & Official Portals */}
          <div>
            <h4 className="text-white font-bold text-sm uppercase tracking-wide mb-3 pb-2 border-b border-slate-800">
              अभ्यास एवं महत्वपूर्ण पोर्टल
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <a
                  href="https://omrwallah.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white flex items-center justify-between gap-2 py-0.5 transition-colors"
                >
                  <span className="truncate font-medium text-slate-200">OMRWallah — OMR Sheet Practice</span>
                  <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href="https://typingwallah.co.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white flex items-center justify-between gap-2 py-0.5 transition-colors"
                >
                  <span className="truncate font-medium text-slate-200">TypingWallah — Typing Practice</span>
                  <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                </a>
              </li>
              {(activeLinks.length > 0
                ? activeLinks
                : [
                    { id: '1', title: 'MPPSC Official Portal', url: 'https://mppsc.mp.gov.in' },
                    { id: '2', title: 'MPESB (Vyapam) Bhopal', url: 'https://esb.mp.gov.in' },
                    { id: '3', title: 'MP Online Portal', url: 'https://www.mponline.gov.in' },
                    { id: '4', title: 'MP Rojgar Panjiyan', url: 'https://mprojgar.gov.in' },
                    { id: '5', title: 'MP High Court Jabalpur', url: 'https://mphc.gov.in' }
                  ]
              ).map((link) => (
                <li key={link.id}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white flex items-center justify-between gap-2 py-0.5 transition-colors"
                  >
                    <span className="truncate">{link.title}</span>
                    <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Policies & Secondary Links */}
          <div>
            <h4 className="text-white font-bold text-sm uppercase tracking-wide mb-3 pb-2 border-b border-slate-800">
              सूचना एवं नीतियां
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <a href="/about" onClick={(e) => { e.preventDefault(); onNavigate('about'); }} className="hover:text-white py-0.5 inline-block">
                  हमारे बारे में (About Us)
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => { e.preventDefault(); onNavigate('contact'); }} className="hover:text-white py-0.5 inline-block">
                  संपर्क करें (Contact Us)
                </a>
              </li>
              <li>
                <a href="/privacy-policy" onClick={(e) => { e.preventDefault(); onNavigate('privacy-policy'); }} className="hover:text-white py-0.5 inline-block">
                  गोपनीयता नीति (Privacy Policy)
                </a>
              </li>
              <li>
                <a href="/terms-and-conditions" onClick={(e) => { e.preventDefault(); onNavigate('terms-and-conditions'); }} className="hover:text-white py-0.5 inline-block">
                  नियम व शर्तें (Terms &amp; Conditions)
                </a>
              </li>
              <li>
                <a href="/disclaimer" onClick={(e) => { e.preventDefault(); onNavigate('disclaimer'); }} className="hover:text-white py-0.5 inline-block">
                  अस्वीकरण (Disclaimer)
                </a>
              </li>
              <li>
                <a href="/advertisement" onClick={(e) => { e.preventDefault(); onNavigate('advertisement'); }} className="hover:text-white py-0.5 inline-block">
                  विज्ञापन नीति (Advertisement)
                </a>
              </li>
              <li>
                <a href="/sitemap" onClick={(e) => { e.preventDefault(); onNavigate('sitemap'); }} className="hover:text-white py-0.5 inline-block">
                  साइटमैप (Sitemap)
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openCookiePreferences()}
                  className="hover:text-white text-left py-0.5 cursor-pointer transition-colors"
                >
                  कुकी सेटिंग्स (Cookie Preferences)
                </button>
              </li>
              <li className="pt-1 border-t border-slate-800/80">
                <a
                  href="/admin"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('admin');
                  }}
                  className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white py-0.5 transition-colors"
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  <span>{isAdminLoggedIn ? 'एडमिन डैशबोर्ड (Admin Panel)' : 'एडमिन लॉगिन (Admin Login)'}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Independent Portal Disclaimer */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-400 mb-6 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="text-slate-200">अस्वीकरण (Disclaimer):</strong> mpexamupdates.in एक स्वतंत्र शैक्षणिक एवं सूचना पोर्टल है और किसी भी सरकारी विभाग, आयोग या संस्था से संबद्ध नहीं है। सभी तिथियां, शुल्क एवं पात्रता की पुष्टि आवेदन करने से पहले संबंधित विभाग की आधिकारिक वेबसाइट एवं विज्ञापन से अवश्य करें।
          </p>
        </div>

        {/* Bottom Copyright & Back to Top */}
        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div>
            {settings.copyrightText || settings.footerText || (
              <>© {new Date().getFullYear()} {settings.siteName || 'MP Exam Updates'}. सर्वाधिकार सुरक्षित।</>
            )}
          </div>
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer py-1 px-2 rounded"
          >
            <span>शीर्ष पर जाएं</span>
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
};
