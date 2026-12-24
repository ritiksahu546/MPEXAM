import { Post, PostType } from '../types';

export type ApplicationStatusCode =
  | 'upcoming'
  | 'last_day'
  | 'closing_soon'
  | 'active'
  | 'closed'
  | 'not_announced';

export interface DeadlineInfo {
  status: ApplicationStatusCode;
  labelHindi: string;
  labelEnglish: string;
  shortLabel: string;
  daysLeft: number | null;
  daysUntilStart: number | null;
  lastDateIso: string | null;
  startDateIso: string | null;
  isClosed: boolean;
  isUrgent: boolean;
}

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1, 'जनवरी': 1,
  feb: 2, february: 2, 'फरवरी': 2, 'फ़रवरी': 2,
  mar: 3, march: 3, 'मार्च': 3,
  apr: 4, april: 4, 'अप्रैल': 4,
  may: 5, 'मई': 5,
  jun: 6, june: 6, 'जून': 6,
  jul: 7, july: 7, 'जुलाई': 7,
  aug: 8, august: 8, 'अगस्त': 8,
  sep: 9, sept: 9, september: 9, 'सितंबर': 9, 'सितम्बर': 9,
  oct: 10, october: 10, 'अक्टूबर': 10, 'अक्तूबर': 10,
  nov: 11, november: 11, 'नवंबर': 11, 'नवम्बर': 11,
  dec: 12, december: 12, 'दिसंबर': 12, 'दिसम्बर': 12
};

function normalizeDigits(input: string): string {
  return input.replace(/[०-९]/g, ch => DEVANAGARI_DIGITS[ch] || ch);
}

/**
 * Returns today's calendar date (YYYY-MM-DD) strictly in Asia/Kolkata (IST) timezone.
 */
export function getTodayIstIso(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = formatter.formatToParts(new Date());
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC+5:30 calculation
  }
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return nowIst.toISOString().slice(0, 10);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Safely parses ISO, DD-MM-YYYY, DD/MM/YYYY, English month, or Hindi month dates into YYYY-MM-DD.
 * Never guesses or fabricates dates when input is "Soon", "TBA", or unparseable.
 */
export function parsePortalDateToIso(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = normalizeDigits(raw).trim();
  if (!cleaned) return null;

  // Reject obvious non-date placeholders
  if (/^(soon|tba|tbd|coming soon|not announced|शीघ्र|जल्द|घोषित नहीं|विज्ञप्ति अनुसार|n\/a|-+)$/i.test(cleaned)) {
    return null;
  }

  // 1. YYYY-MM-DD (or ISO datetime)
  const isoMatch = cleaned.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    return toIsoDate(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10), parseInt(isoMatch[3], 10));
  }

  // 2. DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
  const dmyMatch = cleaned.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
  if (dmyMatch) {
    return toIsoDate(parseInt(dmyMatch[3], 10), parseInt(dmyMatch[2], 10), parseInt(dmyMatch[1], 10));
  }

  // 3. DD Month YYYY (English or Hindi)
  const dMonthY = cleaned.match(/(\d{1,2})\s+([a-zA-Z\u0900-\u097F]+)[,\s]+(\d{4})/);
  if (dMonthY) {
    const monthNum = MONTH_MAP[dMonthY[2].toLowerCase()];
    if (monthNum) {
      return toIsoDate(parseInt(dMonthY[3], 10), monthNum, parseInt(dMonthY[1], 10));
    }
  }

  // 4. Month DD, YYYY (English or Hindi)
  const monthDY = cleaned.match(/([a-zA-Z\u0900-\u097F]+)\s+(\d{1,2})[,\s]+(\d{4})/);
  if (monthDY) {
    const monthNum = MONTH_MAP[monthDY[1].toLowerCase()];
    if (monthNum) {
      return toIsoDate(parseInt(monthDY[3], 10), monthNum, parseInt(monthDY[2], 10));
    }
  }

  return null;
}

function diffDaysIso(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const baseMs = Date.UTC(by, bm - 1, bd);
  return Math.round((targetMs - baseMs) / (1000 * 60 * 60 * 24));
}

/**
 * Computes consistent application status & deadline countdown in Asia/Kolkata timezone.
 */
export function getDeadlineInfo(
  applicationLastDate?: string,
  applicationStartDate?: string
): DeadlineInfo {
  const todayIso = getTodayIstIso();
  const lastDateIso = parsePortalDateToIso(applicationLastDate);
  const startDateIso = parsePortalDateToIso(applicationStartDate);

  const daysUntilStart = startDateIso ? diffDaysIso(startDateIso, todayIso) : null;
  const daysLeft = lastDateIso ? diffDaysIso(lastDateIso, todayIso) : null;

  // Upcoming if start date is explicitly in the future (and not already closed)
  if (daysUntilStart !== null && daysUntilStart > 0 && (daysLeft === null || daysLeft >= 0)) {
    return {
      status: 'upcoming',
      labelHindi: 'आगामी (Upcoming)',
      labelEnglish: 'Upcoming',
      shortLabel: `आगामी (${daysUntilStart} दिन में)`,
      daysLeft,
      daysUntilStart,
      lastDateIso,
      startDateIso,
      isClosed: false,
      isUrgent: false
    };
  }

  if (daysLeft === null) {
    return {
      status: 'not_announced',
      labelHindi: 'तिथि घोषित नहीं',
      labelEnglish: 'Date Not Announced',
      shortLabel: 'तिथि घोषित नहीं',
      daysLeft: null,
      daysUntilStart,
      lastDateIso: null,
      startDateIso,
      isClosed: false,
      isUrgent: false
    };
  }

  if (daysLeft < 0) {
    return {
      status: 'closed',
      labelHindi: 'आवेदन बंद (Closed)',
      labelEnglish: 'Closed',
      shortLabel: 'आवेदन बंद',
      daysLeft,
      daysUntilStart,
      lastDateIso,
      startDateIso,
      isClosed: true,
      isUrgent: false
    };
  }

  if (daysLeft === 0) {
    return {
      status: 'last_day',
      labelHindi: 'आज अंतिम दिन (Last Day)',
      labelEnglish: 'Last Day',
      shortLabel: 'आज अंतिम दिन',
      daysLeft: 0,
      daysUntilStart,
      lastDateIso,
      startDateIso,
      isClosed: false,
      isUrgent: true
    };
  }

  if (daysLeft <= 7) {
    return {
      status: 'closing_soon',
      labelHindi: `अंतिम तिथि निकट (${daysLeft} दिन शेष)`,
      labelEnglish: `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`,
      shortLabel: `${daysLeft} दिन शेष`,
      daysLeft,
      daysUntilStart,
      lastDateIso,
      startDateIso,
      isClosed: false,
      isUrgent: daysLeft <= 3
    };
  }

  return {
    status: 'active',
    labelHindi: 'सक्रिय (Active)',
    labelEnglish: 'Active',
    shortLabel: 'सक्रिय',
    daysLeft,
    daysUntilStart,
    lastDateIso,
    startDateIso,
    isClosed: false,
    isUrgent: false
  };
}

const PLACEHOLDER_FIELD_VALUES = new Set([
  '-',
  '—',
  '–',
  'n/a',
  'na',
  'nil',
  'none',
  'tba',
  'tbd',
  'null',
  'undefined',
  'not applicable',
  'not disclosed',
  'not specified',
  'not announced',
  'as per rules',
  'as per notification',
  'लागू नहीं',
  'उपलब्ध नहीं',
  'लागू नही'
]);

/**
 * Returns true if a string field is blank or a generic placeholder (e.g. "लागू नहीं", "N/A", "-", "TBA").
 */
export function isPlaceholderFieldValue(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  const normalized = trimmed.toLowerCase().replace(/[.।]+$/g, '').trim();
  if (!normalized || PLACEHOLDER_FIELD_VALUES.has(normalized)) return true;
  if (
    normalized.length <= 120 &&
    /^(लागू नहीं|लागू नही|उपलब्ध नहीं|not applicable|n\/a)\s*[—–\-:]/i.test(normalized)
  ) {
    return true;
  }
  return false;
}

/**
 * Returns the trimmed field value when genuinely populated, or empty string for placeholders.
 */
export function nonEmptyRealValue(value?: string | null): string {
  return isPlaceholderFieldValue(value) ? '' : String(value).trim();
}

/**
 * Validates that an external link is a genuine, non-placeholder HTTP(S) URL.
 */
export function isValidExternalUrl(url?: string, rejectBareSocialHosts = false): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed === '#' || trimmed === 'about:blank') return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (rejectBareSocialHosts) {
      const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
      const path = parsed.pathname.replace(/\/+$/, '');
      if (
        (host === 'whatsapp.com' || host === 'chat.whatsapp.com' || host === 't.me' || host === 'telegram.me') &&
        (!path || path === '/channel')
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates that an external CTA URL is a genuine HTTP(S) URL AND does not point back to the current post page.
 */
export function isDistinctExternalUrl(url?: string, currentSlug?: string): boolean {
  if (!isValidExternalUrl(url)) return false;
  try {
    const parsed = new URL(url!.trim());
    const normalizedPath = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    const currentPath =
      typeof window !== 'undefined'
        ? window.location.pathname.replace(/\/+$/, '').toLowerCase()
        : '';

    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const isSamePortal =
      host === 'mpexamupdates.in' ||
      (typeof window !== 'undefined' && host === window.location.hostname.replace(/^www\./, '').toLowerCase());

    if (isSamePortal) {
      if (currentPath && normalizedPath === currentPath) return false;
      if (currentSlug) {
        const slugLower = currentSlug.trim().toLowerCase();
        if (
          normalizedPath === `/job/${slugLower}` ||
          normalizedPath === `/post/${slugLower}` ||
          normalizedPath === `/${slugLower}`
        ) {
          return false;
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

export interface PostTypeMeta {
  type: PostType;
  labelHindi: string;
  labelEnglish: string;
  ctaLabel: string;
  accentTextClass: string;
  softBgClass: string;
  solidBadgeClass: string;
}

export function getPostTypeMeta(type?: string): PostTypeMeta {
  switch (type) {
    case 'job':
      return {
        type: 'job',
        labelHindi: 'सरकारी भर्ती',
        labelEnglish: 'Recruitment',
        ctaLabel: 'विवरण देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-[#0f2b5b] text-white'
      };
    case 'admit_card':
      return {
        type: 'admit_card',
        labelHindi: 'प्रवेश पत्र',
        labelEnglish: 'Admit Card',
        ctaLabel: 'एडमिट कार्ड देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-[#163a75] text-white'
      };
    case 'result':
      return {
        type: 'result',
        labelHindi: 'परीक्षा परिणाम',
        labelEnglish: 'Result',
        ctaLabel: 'रिजल्ट देखें',
        accentTextClass: 'text-[#15803d]',
        softBgClass: 'bg-emerald-50 text-[#15803d]',
        solidBadgeClass: 'bg-[#15803d] text-white'
      };
    case 'answer_key':
      return {
        type: 'answer_key',
        labelHindi: 'उत्तर कुंजी',
        labelEnglish: 'Answer Key',
        ctaLabel: 'उत्तर कुंजी देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-[#0f2b5b] text-white'
      };
    case 'syllabus':
      return {
        type: 'syllabus',
        labelHindi: 'पाठ्यक्रम',
        labelEnglish: 'Syllabus',
        ctaLabel: 'सिलेबस देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-slate-700 text-white'
      };
    case 'admission':
      return {
        type: 'admission',
        labelHindi: 'प्रवेश सूचना',
        labelEnglish: 'Admission',
        ctaLabel: 'प्रवेश विवरण देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-[#163a75] text-white'
      };
    case 'previous_paper':
      return {
        type: 'previous_paper',
        labelHindi: 'पिछले वर्ष के पेपर',
        labelEnglish: 'Previous Paper',
        ctaLabel: 'प्रश्न पत्र देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-slate-700 text-white'
      };
    case 'scheme':
      return {
        type: 'scheme',
        labelHindi: 'सरकारी योजना',
        labelEnglish: 'Govt Scheme',
        ctaLabel: 'योजना विवरण देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-[#0f2b5b] text-white'
      };
    default:
      return {
        type: 'job',
        labelHindi: 'अपडेट',
        labelEnglish: 'Update',
        ctaLabel: 'विवरण देखें',
        accentTextClass: 'text-[#0f2b5b]',
        softBgClass: 'bg-slate-100 text-[#0f2b5b]',
        solidBadgeClass: 'bg-slate-700 text-white'
      };
  }
}

/**
 * Classifies whether a post belongs to Central Govt Jobs strictly from real post metadata.
 */
export function isCentralGovtPost(post: Post): boolean {
  const hay = [
    post.category,
    post.categoryId,
    post.categoryName,
    post.organization,
    post.title,
    post.titleHindi,
    post.location,
    ...(post.tags || [])
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return /\b(central|ssc|upsc|rrb|railway|ibps|sbi|rbi|sidbi|nabard|sebi|lic|fci|epfo|esic|bank|banking|army|navy|airforce|agniveer|crpf|bsf|cisf|itbp|nda|cds|drdo|isro|post office|india post|gds|aiims|kvs|nvs|ctet|ntpc|bhel|ongc)\b|केंद्र सरकार|रेलवे|बैंकिंग|एसएससी|यूपीएससी/.test(
    hay
  );
}

/**
 * Classifies whether a post belongs to Madhya Pradesh Govt Jobs strictly from real post metadata.
 */
export function isMpGovtPost(post: Post): boolean {
  if (isCentralGovtPost(post)) return false;
  const hay = [
    post.category,
    post.categoryId,
    post.categoryName,
    post.organization,
    post.title,
    post.titleHindi,
    post.location,
    ...(post.tags || [])
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return /\b(mp|mppsc|mpesb|vyapam|peb|mphc|mponline|nhm mp|madhya pradesh|bhopal|indore|jabalpur|gwalior|patwari|cpct|tet)\b|मध्य प्रदेश|एमपी|व्यापम|भोपाल|इंदौर|पटवारी|वनरक्षक|शिक्षक/.test(
    hay
  );
}
