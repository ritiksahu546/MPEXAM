import React from 'react';
import { SiteSettings, Category, ImportantLink } from '../../types';
import {
  Send,
  MessageCircle,
  Youtube,
  Facebook,
  Mail,
  ExternalLink,
  ArrowUp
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
  onNavigate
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
  const activeCategories = uniqueCategories.slice(0, 7);
  const activeLinks = importantLinks
    .filter(l => l.active !== false && isValidExternalUrl(l.url))
    .slice(0, 5);

  const rawTelegram = settings.socialLinks?.telegram || settings.telegramLink;
  const rawWhatsapp = settings.socialLinks?.whatsapp || settings.whatsappLink;
  const rawYoutube = settings.socialLinks?.youtube || settings.youtubeLink;
  const rawFacebook = settings.socialLinks?.facebook || settings.facebookLink;

  const telegramUrl = isValidExternalUrl(rawTelegram, true) ? rawTelegram : undefined;
  const whatsappUrl = isValidExternalUrl(rawWhatsapp, true) ? rawWhatsapp : undefined;
  const youtubeUrl = isValidExternalUrl(rawYoutube) ? rawYoutube : undefined;
  const facebookUrl = isValidExternalUrl(rawFacebook) ? rawFacebook : undefined;

  return (
    <footer className="bg-[#0a1b3a] text-slate-300 border-t border-slate-800 pt-10 pb-8 mt-10 text-sm">
      <div className="max-w-7xl mx-auto px-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 items-start mb-8">
          {/* Column 1: Portal Overview (top-aligned heading matching sibling columns) */}
          <div className="space-y-3">
            <h3 className="text-white font-bold text-sm mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              {settings.logoUrl || settings.logo ? (
                <img
                  src={settings.logoUrl || settings.logo}
                  alt={settings.siteName || 'MP Exam Updates'}
                  width={24}
                  height={24}
                  loading="lazy"
                  decoding="async"
                  className="h-5 w-auto object-contain rounded"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="w-6 h-6 rounded bg-[#163a75] text-white inline-flex items-center justify-center font-extrabold text-[11px] shrink-0">
                  {(settings.siteName || 'MP').slice(0, 2).toUpperCase()}
                </span>
              )}
              <span>{settings.siteName || 'MP Exam Updates'}</span>
            </h3>

            <p className="text-[13px] text-slate-300 leading-relaxed">
              मध्य प्रदेश व केंद्र सरकार की भर्तियों, एडमिट कार्ड, रिजल्ट और परीक्षा कैलेंडर का विश्वसनीय पोर्टल।
            </p>

            {/* Quick Section Links */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-[13px] text-slate-200">
              <a href="/jobs" onClick={(e) => { e.preventDefault(); onNavigate('jobs'); }} className="hover:text-white underline decoration-slate-600 hover:decoration-white py-1 whitespace-nowrap">
                लेटेस्ट जॉब्स
              </a>
              <a href="/admit-cards" onClick={(e) => { e.preventDefault(); onNavigate('admit-cards'); }} className="hover:text-white underline decoration-slate-600 hover:decoration-white py-1 whitespace-nowrap">
                एडमिट कार्ड
              </a>
              <a href="/results" onClick={(e) => { e.preventDefault(); onNavigate('results'); }} className="hover:text-white underline decoration-slate-600 hover:decoration-white py-1 whitespace-nowrap">
                रिजल्ट
              </a>
              <a href="/answer-keys" onClick={(e) => { e.preventDefault(); onNavigate('answer-keys'); }} className="hover:text-white underline decoration-slate-600 hover:decoration-white py-1 whitespace-nowrap">
                उत्तर कुंजी
              </a>
            </div>

            {/* Social Links — Rendered Only If Configured */}
            {(telegramUrl || whatsappUrl || youtubeUrl || facebookUrl || settings.contactEmail) && (
              <div className="flex items-center gap-2 pt-2">
                {telegramUrl && (
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-[44px] min-h-[44px] rounded-lg bg-slate-800 hover:bg-[#163a75] text-slate-200 hover:text-white flex items-center justify-center transition-colors"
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
                    className="min-w-[44px] min-h-[44px] rounded-lg bg-slate-800 hover:bg-[#15803d] text-slate-200 hover:text-white flex items-center justify-center transition-colors"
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
                    className="min-w-[44px] min-h-[44px] rounded-lg bg-slate-800 hover:bg-[#163a75] text-slate-200 hover:text-white flex items-center justify-center transition-colors"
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
                    className="min-w-[44px] min-h-[44px] rounded-lg bg-slate-800 hover:bg-[#163a75] text-slate-200 hover:text-white flex items-center justify-center transition-colors"
                    aria-label="Facebook Page"
                  >
                    <Facebook className="w-4 h-4" />
                  </a>
                )}
                {settings.contactEmail && (
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="min-w-[44px] min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white flex items-center justify-center transition-colors"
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
            <h3 className="text-white font-bold text-sm mb-3 pb-2 border-b border-slate-800">
              प्रमुख श्रेणियां
            </h3>
            <ul className="space-y-1.5 text-[13px] text-slate-300">
              {activeCategories.map((cat) => (
                <li key={cat.slug}>
                  <a
                    href={`/category/${cat.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      trackCategoryClick(cat.slug, cat.nameHindi || cat.nameEnglish, 'footer_nav');
                      onNavigate(`category/${cat.slug}`);
                    }}
                    className="hover:text-white transition-colors inline-block py-1"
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
                  className="text-white hover:text-blue-200 font-semibold underline decoration-slate-500 hover:decoration-white transition-colors inline-block py-1"
                >
                  सभी श्रेणियां देखें →
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Exam Preparation Resources & Official Portals */}
          <div>
            <h3 className="text-white font-bold text-sm mb-3 pb-2 border-b border-slate-800">
              अभ्यास एवं आधिकारिक पोर्टल
            </h3>
            <ul className="space-y-1.5 text-[13px] text-slate-300">
              <li>
                <a
                  href="https://omrwallah.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white flex items-center justify-between gap-2 py-1 transition-colors"
                >
                  <span className="leading-snug font-medium text-white">OMRWallah — OMR Practice</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href="https://typingwallah.co.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white flex items-center justify-between gap-2 py-1 transition-colors"
                >
                  <span className="leading-snug font-medium text-white">TypingWallah — Typing Test</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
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
                    className="hover:text-white flex items-center justify-between gap-2 py-1 transition-colors"
                  >
                    <span className="leading-snug">{link.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Policies & Legal (No public Admin Panel link) */}
          <div>
            <h3 className="text-white font-bold text-sm mb-3 pb-2 border-b border-slate-800">
              सूचना एवं नीतियां
            </h3>
            <ul className="space-y-1.5 text-[13px] text-slate-300">
              <li>
                <a href="/about" onClick={(e) => { e.preventDefault(); onNavigate('about'); }} className="hover:text-white py-1 inline-block">
                  हमारे बारे में (About Us)
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => { e.preventDefault(); onNavigate('contact'); }} className="hover:text-white py-1 inline-block">
                  संपर्क करें (Contact Us)
                </a>
              </li>
              <li>
                <a href="/privacy-policy" onClick={(e) => { e.preventDefault(); onNavigate('privacy-policy'); }} className="hover:text-white py-1 inline-block">
                  गोपनीयता नीति (Privacy Policy)
                </a>
              </li>
              <li>
                <a href="/terms-and-conditions" onClick={(e) => { e.preventDefault(); onNavigate('terms-and-conditions'); }} className="hover:text-white py-1 inline-block">
                  नियम व शर्तें (Terms)
                </a>
              </li>
              <li>
                <a href="/disclaimer" onClick={(e) => { e.preventDefault(); onNavigate('disclaimer'); }} className="hover:text-white py-1 inline-block">
                  अस्वीकरण (Disclaimer)
                </a>
              </li>
              <li>
                <a href="/advertisement" onClick={(e) => { e.preventDefault(); onNavigate('advertisement'); }} className="hover:text-white py-1 inline-block">
                  विज्ञापन नीति (Advertisement)
                </a>
              </li>
              <li>
                <a href="/sitemap" onClick={(e) => { e.preventDefault(); onNavigate('sitemap'); }} className="hover:text-white py-1 inline-block">
                  साइटमैप (Sitemap)
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openCookiePreferences()}
                  className="hover:text-white text-left py-1 cursor-pointer transition-colors"
                >
                  कुकी सेटिंग्स (Cookie Settings)
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Small-Print Disclaimer & Copyright */}
        <div className="pt-5 border-t border-slate-800 space-y-3">
          <p className="text-[11px] text-slate-400 leading-relaxed">
            <span className="font-semibold text-slate-300">अस्वीकरण:</span> mpexamupdates.in एक स्वतंत्र सूचना पोर्टल है और किसी भी सरकारी विभाग या आयोग से संबद्ध नहीं है। आवेदन से पूर्व सभी तिथियों, शुल्क एवं पात्रता की पुष्टि संबंधित विभाग की आधिकारिक वेबसाइट से अवश्य करें।
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 pt-1">
            <div>
              {((settings.copyrightText || settings.footerText || '').trim()
                ? (settings.copyrightText || settings.footerText || '')
                    .trim()
                    .replace(/©\s*(\d{4})\s*([^\s])/g, '© $1 $2')
                : `© ${new Date().getFullYear()} ${settings.siteName || 'MP Exam Updates'}. सर्वाधिकार सुरक्षित।`)}
            </div>
            <button
              type="button"
              onClick={scrollToTop}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-slate-200 hover:text-white transition-colors cursor-pointer px-3 rounded-lg"
            >
              <span>शीर्ष पर जाएं</span>
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
