import React, { useState, useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import {
  getCookieConsent,
  setCookieConsent,
  isExcludedAnalyticsRoute,
  OPEN_COOKIE_PREFERENCES_EVENT,
  CookieConsentStatus
} from '../../utils/analytics';

interface Props {
  currentRoute: string;
  onNavigate: (route: string) => void;
}

export const CookieConsentBanner: React.FC<Props> = ({ currentRoute, onNavigate }) => {
  const [consent, setConsent] = useState<CookieConsentStatus>(() => getCookieConsent());
  const [isVisible, setIsVisible] = useState<boolean>(false);

  const isExcluded = isExcludedAnalyticsRoute(currentRoute);

  useEffect(() => {
    if (isExcluded) {
      setIsVisible(false);
      return;
    }

    const stored = getCookieConsent();
    setConsent(stored);
    if (!stored) {
      // Slight delay so initial LCP paint is completely unaffected
      const timer = window.setTimeout(() => setIsVisible(true), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [isExcluded]);

  useEffect(() => {
    const handleOpenPreferences = () => {
      if (!isExcluded) {
        setConsent(getCookieConsent());
        setIsVisible(true);
      }
    };
    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpenPreferences);
    return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpenPreferences);
  }, [isExcluded]);

  if (isExcluded || !isVisible) return null;

  const handleAccept = () => {
    setCookieConsent('accepted');
    setConsent('accepted');
    setIsVisible(false);
  };

  const handleDecline = () => {
    setCookieConsent('declined');
    setConsent('declined');
    setIsVisible(false);
  };

  return (
    <aside
      role="dialog"
      aria-label="Cookie and Analytics Consent"
      className="fixed bottom-20 md:bottom-4 left-3 right-3 md:left-auto md:right-4 md:max-w-md z-50 bg-white border border-slate-200 rounded-xl shadow-xl p-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 border border-blue-100">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900">
              कुकी एवं गोपनीयता सेटिंग्स (Cookie Preferences)
            </h2>
            {consent !== null && (
              <button
                type="button"
                onClick={() => setIsVisible(false)}
                aria-label="Close cookie preferences"
                className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
            हम साइट ट्रैफिक समझने व उपयोगकर्ता अनुभव सुधारने के लिए बिना किसी व्यक्तिगत डेटा (PII) के <strong>Google Analytics 4</strong> का उपयोग केवल आपकी अनुमति के बाद करते हैं। आप कभी भी एनालिटिक्स कुकीज़ बंद कर सकते हैं।{' '}
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                setIsVisible(false);
                onNavigate('privacy-policy');
              }}
              className="text-blue-700 font-semibold hover:underline"
            >
              गोपनीयता नीति पढ़ें
            </a>
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleAccept}
              className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              स्वीकार करें (Accept)
            </button>
            <button
              type="button"
              onClick={handleDecline}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors cursor-pointer"
            >
              अस्वीकार करें (Decline)
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
