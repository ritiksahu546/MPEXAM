import { Post } from '../types';
import { getDeadlineInfo, isCentralGovtPost, isDistinctExternalUrl, parsePortalDateToIso } from './deadlineStatus';
import { normalizeCategorySlug, normalizePostSlug } from './sitemapGenerator';

const VALID_EMPLOYMENT_TYPES = new Set([
  'FULL_TIME',
  'PART_TIME',
  'CONTRACTOR',
  'TEMPORARY',
  'INTERN',
  'VOLUNTEER',
  'PER_DIEM',
  'OTHER'
]);

/**
 * Determines whether a post is a pure exam-date / exam-schedule / exam-calendar notice
 * rather than an open recruitment posting.
 */
export function isExamDateOnlyPost(post: Partial<Post>): boolean {
  const catSlug = normalizeCategorySlug(post.categoryId || post.category || '');
  if (catSlug === 'exam-calendar') return true;

  const slugLower = (post.slug || '').toLowerCase();
  const titleText = `${post.title || ''} ${post.titleHindi || ''}`;

  const hasExamDateSignal =
    /(?:^|-)exam-date(?:-|$)|(?:^|-)exam-schedule(?:-|$)|(?:^|-)exam-calendar(?:-|$)/.test(slugLower) ||
    /\b(exam\s*date|exam\s*schedule|exam\s*calendar|cbt[\s-]*\d+\s*exam\s*date)\b|परीक्षा\s*तिथि|परीक्षा\s*कार्यक्रम/i.test(
      titleText
    );

  const hasRecruitmentSignal =
    /\b(recruitment|vacancy|vacancies|bharti|online\s*form)\b|भर्ती|विज्ञप्ति/i.test(titleText);

  return hasExamDateSignal && !hasRecruitmentSignal;
}

const TENTATIVE_TITLE_OR_SLUG_PATTERN =
  /\b(tentative|unconfirmed|expected|proposed|provisional|rumo[u]?red|anticipated|coming[\s-]*soon|to[\s-]*be[\s-]*(?:announced|notified)|shortly|notification[\s-]*soon|exam[\s-]*calendar|draft|tba|tbd)\b|अनुमानित|संभावित|प्रस्तावित|जल्द\s*(?:जारी|आने|घोषित)|घोषित\s*नहीं|अघोषित|तय\s*नहीं/i;

const TENTATIVE_EXCERPT_PATTERN =
  /\b(tentative|unconfirmed|expected\s+(?:notification|vacancy|vacancies|recruitment)|proposed\s+(?:vacancy|vacancies|recruitment)|provisional\s+(?:notification|calendar|recruitment|vacancy)|official\s+notification\s+(?:not|yet)\s+(?:released|issued|published|out))\b|अनुमानित\s*(?:भर्ती|पद|रिक्ति|विज्ञप्ति)|संभावित\s*(?:भर्ती|पद|रिक्ति|विज्ञप्ति)|प्रस्तावित\s*(?:भर्ती|पद|रिक्ति|विज्ञप्ति)|नोटिफिकेशन\s*(?:अभी\s*)?(?:जारी|प्रकाशित)\s*नहीं/i;

const TENTATIVE_CONTENT_PATTERN =
  /\b(?:tentative\s+(?:recruitment|vacanc(?:y|ies)|notification|bharti|post(?:s|ing)?|advertisement|advt|opening(?:s)?)|(?:recruitment|vacanc(?:y|ies)|notification|bharti|post(?:ing)?|advertisement|advt)\s+(?:is|are|remains?)\s+(?:purely\s+|currently\s+|still\s+|only\s+)?(?:tentative|unconfirmed|provisional|proposed|expected|anticipated|awaited|rumo[u]?red|tba|tbd|not\s+(?:yet\s+)?confirmed)|unconfirmed\s+(?:recruitment|vacanc(?:y|ies)|notification|bharti|post(?:s)?|job(?:s)?)|(?:expected|proposed|provisional|anticipated|rumo[u]?red)\s+(?:recruitment|vacanc(?:y|ies)|notification|bharti|advertisement|advt|opening(?:s)?)|official\s+(?:notification|advertisement|advt|notice)\s+(?:has\s+not|have\s+not|is\s+not|is\s+yet\s+to\s+be|not\s+yet|not)\s+(?:yet\s+)?(?:been\s+)?(?:released|issued|published|out|announced)|notification\s+(?:is\s+)?(?:not\s+(?:yet\s+)?(?:released|issued|published|out|announced)|yet\s+to\s+be\s+(?:released|issued|published|announced)|to\s+be\s+(?:announced|notified|released))|application\s+(?:dates?|window|process|link)\s+(?:are|is)\s+(?:yet\s+to\s+be\s+(?:announced|notified)|not\s+(?:yet\s+)?(?:announced|released|active|open)|tba|tbd)|no\s+official\s+notification\s+(?:has\s+been\s+)?(?:released|issued|published)|subject\s+to\s+(?:official\s+)?(?:notification|approval\s+of\s+vacanc(?:y|ies)|cabinet\s+approval))\b|अनुमानित\s*(?:भर्ती|पद|रिक्ति|विज्ञप्ति|नोटिफिकेशन|अधिसूचना)|संभावित\s*(?:भर्ती|पद|रिक्ति|विज्ञप्ति|नोटिफिकेशन|अधिसूचना)|प्रस्तावित\s*(?:भर्ती|पद|रिक्ति|विज्ञप्ति|नोटिफिकेशन|अधिसूचना)|(?:आधिकारिक\s*)?(?:नोटिफिकेशन|विज्ञप्ति|अधिसूचना)\s*(?:अभी\s*)?(?:जारी|प्रकाशित|घोषित)\s*नहीं|(?:भर्ती|पद|रिक्ति)\s*(?:अभी\s*)?(?:तय|पुष्ट|अंतिम|घोषित)\s*नहीं|अपुष्ट\s*(?:भर्ती|विज्ञप्ति|सूचना)/i;

const UNANNOUNCED_DATE_PATTERN =
  /^(?:soon|tba|tbd|coming\s*soon|to\s*be\s*announced|not\s*announced|not\s*released|awaited|pending|शीघ्र|जल्द|घोषित\s*नहीं|विज्ञप्ति\s*अनुसार|लागू\s*नहीं|-+)$/i;

function stripContentForTentativeCheck(rawHtml?: string | null): string {
  if (!rawHtml) return '';
  return String(rawHtml)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects tentative, rumored, expected, proposed, or unconfirmed recruitment posts
 * across title, slug, excerpt, dates, and article content so they do NOT emit
 * schema.org JobPosting structured data.
 */
export function isTentativeOrUnconfirmedJob(post: Partial<Post>): boolean {
  if (post.status && post.status !== 'published') return true;

  const titleAndSlug = `${post.title || ''} ${post.titleHindi || ''} ${post.slug || ''}`;
  if (TENTATIVE_TITLE_OR_SLUG_PATTERN.test(titleAndSlug)) {
    return true;
  }

  const excerptText = `${post.excerpt || ''}`;
  if (excerptText && TENTATIVE_EXCERPT_PATTERN.test(excerptText)) {
    return true;
  }

  const contentText = stripContentForTentativeCheck(post.content);
  if (contentText && TENTATIVE_CONTENT_PATTERN.test(contentText)) {
    return true;
  }

  const startDate = (post.applicationStartDate || '').trim();
  const lastDate = (post.applicationLastDate || '').trim();
  const hasRealStartDate = Boolean(parsePortalDateToIso(startDate));
  const hasRealLastDate = Boolean(parsePortalDateToIso(lastDate));

  if (lastDate && !hasRealLastDate && UNANNOUNCED_DATE_PATTERN.test(lastDate)) {
    return true;
  }
  if (startDate && !hasRealStartDate && UNANNOUNCED_DATE_PATTERN.test(startDate) && !hasRealLastDate) {
    return true;
  }

  return false;
}

/**
 * Returns true ONLY for active (non-expired), confirmed, published genuine job recruitment posts
 * with a valid Apply Online URL, eligible for schema.org JobPosting structured data.
 */
export function isEligibleJobPosting(post: Partial<Post>): boolean {
  if (post.postType !== 'job') return false;
  if (post.status && post.status !== 'published') return false;
  if (isExamDateOnlyPost(post)) return false;
  if (isTentativeOrUnconfirmedJob(post)) return false;
  if (getDeadlineInfo(post.applicationLastDate).isClosed) return false;
  if (!isDistinctExternalUrl(post.applyLink, post.slug)) return false;
  return Boolean((post.title || post.titleHindi || '').trim());
}

/**
 * Normalizes a post's employment type to a valid schema.org JobPosting employmentType value.
 */
export function resolveEmploymentType(
  explicitType?: string,
  titleText = ''
): string {
  const raw = (explicitType || '').trim();
  if (raw) {
    const upperToken = raw.toUpperCase().replace(/[\s-]+/g, '_');
    if (VALID_EMPLOYMENT_TYPES.has(upperToken)) {
      return upperToken;
    }
    if (/contract|संविदा|outsourc/i.test(raw)) return 'CONTRACTOR';
    if (/intern|apprentice|प्रशिक्षु/i.test(raw)) return 'INTERN';
    if (/part[\s_-]*time|अंशकालिक/i.test(raw)) return 'PART_TIME';
    if (/temp|अस्थायी|guest|अतिथि/i.test(raw)) return 'TEMPORARY';
    if (/volunteer|स्वयंसेवक/i.test(raw)) return 'VOLUNTEER';
    return 'FULL_TIME';
  }

  if (/संविदा|contractual|contract\s*basis/i.test(titleText)) return 'CONTRACTOR';
  if (/apprentice|प्रशिक्षु|internship/i.test(titleText)) return 'INTERN';
  if (/part[\s-]*time|अंशकालिक/i.test(titleText)) return 'PART_TIME';
  if (/अतिथि\s*शिक्षक|guest\s*faculty|temporary/i.test(titleText)) return 'TEMPORARY';
  return 'FULL_TIME';
}

/**
 * Returns true when a post is a national / central-government recruitment
 * (e.g. UPSC, SBI, SIDBI, RRB, SSC, IBPS) rather than a Madhya Pradesh state job.
 */
export function isNationalJobPost(post: Partial<Post>): boolean {
  if (isCentralGovtPost(post as Post)) return true;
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

  return /\b(sidbi|nabard|sebi|lic|fci|epfo|esic|all\s*india|pan\s*india|central\s*govt|government\s*of\s*india)\b|अखिल\s*भारतीय|पूरे\s*भारत/.test(
    hay
  );
}

export interface JobPostingInput {
  title: string;
  description?: string;
  identifier?: string;
  datePosted?: string;
  validThrough?: string;
  organization: string;
  officialWebsite?: string;
  location?: string;
  salary?: string;
  employmentType?: string;
  isNational?: boolean;
}

/**
 * Builds a complete, schema.org-compliant JobPosting JSON-LD object with
 * employmentType, identifier, and accurate regional vs. national India location.
 */
export function buildJobPostingJsonLd(
  input: JobPostingInput,
  fallbackDescription: string
): Record<string, any> {
  const organizationName = (input.organization || '').trim() ||
    (input.isNational ? 'Government of India' : 'Government of Madhya Pradesh');

  const identifierValue =
    (input.identifier || '').trim() ||
    normalizePostSlug(input.title) ||
    'mp-exam-update-job';

  const employmentType = resolveEmploymentType(input.employmentType, input.title);

  const locationLower = (input.location || '').trim().toLowerCase();
  const isAllIndiaLocation =
    Boolean(input.isNational) ||
    /\b(all\s*india|india|pan\s*india|across\s*india|nationwide)\b|अखिल\s*भारतीय|भारत/.test(locationLower);

  const address: Record<string, any> = {
    '@type': 'PostalAddress',
    addressCountry: 'IN'
  };

  if (!isAllIndiaLocation) {
    address.addressRegion = (input.location || '').trim() || 'Madhya Pradesh';
  }

  const jobSchema: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: input.title,
    description: input.description || fallbackDescription,
    identifier: {
      '@type': 'PropertyValue',
      name: organizationName,
      value: identifierValue
    },
    employmentType,
    hiringOrganization: {
      '@type': 'Organization',
      name: organizationName
    },
    jobLocation: {
      '@type': 'Place',
      address
    }
  };

  if (isAllIndiaLocation) {
    jobSchema.applicantLocationRequirements = {
      '@type': 'Country',
      name: 'India'
    };
  }

  if (
    input.officialWebsite &&
    input.officialWebsite.startsWith('http') &&
    !input.officialWebsite.includes('mpexamupdates.in')
  ) {
    jobSchema.hiringOrganization.sameAs = input.officialWebsite;
  }

  const posted = parsePortalDateToIso(input.datePosted);
  if (posted) {
    jobSchema.datePosted = posted;
  }

  const validThrough = parsePortalDateToIso(input.validThrough);
  if (validThrough) {
    jobSchema.validThrough = validThrough;
  }

  return jobSchema;
}
