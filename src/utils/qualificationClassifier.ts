import { Post } from '../types';

export type QualificationKey =
  | '8th'
  | '10th'
  | '12th'
  | 'iti'
  | 'diploma'
  | 'graduate'
  | 'postgraduate';

export interface QualificationBucket {
  key: QualificationKey;
  labelHindi: string;
  labelEnglish: string;
  shortLabel: string;
}

export const QUALIFICATION_BUCKETS: QualificationBucket[] = [
  { key: '8th', labelHindi: '8वीं पास', labelEnglish: '8th Pass', shortLabel: '8वीं पास' },
  { key: '10th', labelHindi: '10वीं पास', labelEnglish: '10th Pass', shortLabel: '10वीं पास' },
  { key: '12th', labelHindi: '12वीं पास', labelEnglish: '12th Pass', shortLabel: '12वीं पास' },
  { key: 'iti', labelHindi: 'आईटीआई (ITI)', labelEnglish: 'ITI', shortLabel: 'ITI' },
  { key: 'diploma', labelHindi: 'डिप्लोमा', labelEnglish: 'Diploma', shortLabel: 'डिप्लोमा' },
  { key: 'graduate', labelHindi: 'स्नातक (Graduate)', labelEnglish: 'Graduate', shortLabel: 'स्नातक' },
  { key: 'postgraduate', labelHindi: 'स्नातकोत्तर (PG)', labelEnglish: 'Postgraduate', shortLabel: 'स्नातकोत्तर' }
];

/**
 * Classifies a post into one or more qualification buckets strictly based on its real `qualification` field.
 * Never fabricates or guesses when qualification data is missing.
 */
export function getPostQualifications(post: Post): QualificationKey[] {
  const q = (post.qualification || '').trim().toLowerCase();
  if (!q) return [];

  const matches: QualificationKey[] = [];

  if (/\b8th\b|\b8वीं\b|आठवीं|middle\s*pass/i.test(q)) {
    matches.push('8th');
  }
  if (/\b10th\b|\b10वीं\b|दसवीं|matric|high\s*school|हाई\s*स्कूल/i.test(q)) {
    matches.push('10th');
  }
  if (/\b12th\b|\b12वीं\b|बारहवीं|higher\s*secondary|intermediate|10\+2|हायर\s*सेकंडरी/i.test(q)) {
    matches.push('12th');
  }
  if (/\biti\b|आईटीआई|आई\.टी\.आई|industrial\s*training/i.test(q)) {
    matches.push('iti');
  }
  if (/\bdiploma\b|डिप्लोमा|polytechnic|पॉलिटेक्निक|d\.?ed|d\.?el\.?ed|dca|pgdca|gnm/i.test(q)) {
    matches.push('diploma');
  }
  if (
    /\bgraduat(e|ion)\b|\bdegree\b|\bbachelor\b|\bb\.?a\.?\b|\bb\.?sc\.?\b|\bb\.?com\.?\b|\bb\.?tech\b|\bb\.?e\.?\b|\bb\.?ed\b|\bll\.?b\b|\bmbbs\b|\bbca\b|\bbba\b|स्नातक|ग्रेजुएट/i.test(
      q
    ) &&
    !/post\s*graduat/i.test(q.replace(/graduate\s*(or|\/|,)\s*post/i, 'graduate'))
  ) {
    matches.push('graduate');
  } else if (/\bgraduat(e|ion)\b|स्नातक|ग्रेजुएट/i.test(q)) {
    matches.push('graduate');
  }
  if (
    /\bpost\s*graduat(e|ion)\b|\bpg\b|\bmaster('?s)?\b|\bm\.?a\.?\b|\bm\.?sc\.?\b|\bm\.?com\.?\b|\bm\.?tech\b|\bmba\b|\bmca\b|\bm\.?ed\b|\bphd\b|स्नातकोत्तर|परास्नातक|पोस्ट\s*ग्रेजुएट/i.test(
      q
    )
  ) {
    matches.push('postgraduate');
  }

  return matches;
}

export function doesPostMatchQualification(post: Post, key: string): boolean {
  if (!key || key === 'all') return true;
  return getPostQualifications(post).includes(key as QualificationKey);
}
