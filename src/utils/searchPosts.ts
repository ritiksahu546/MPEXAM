import { Post } from '../types';
import { comparePostsNewestFirst } from './postOrdering';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isShortAsciiToken(token: string): boolean {
  return /^[a-z0-9]+$/i.test(token) && token.length <= 4;
}

/**
 * Checks whether a single token matches text.
 * Short ASCII acronyms (e.g., "NDA", "CDS", "SBI", "SSC", "RRB", "TET", "SI")
 * require word-boundary matching so "NDA" does not falsely match "Calendar".
 */
function tokenMatchesText(text: string, token: string): boolean {
  if (!text || !token) return false;
  const lower = text.toLowerCase();
  if (isShortAsciiToken(token)) {
    const boundaryRe = new RegExp(`(^|[^a-z0-9])${escapeRegExp(token)}([^a-z0-9]|$)`, 'i');
    return boundaryRe.test(lower);
  }
  return lower.includes(token);
}

function phraseMatchesWordBoundary(text: string, phrase: string): boolean {
  if (!text || !phrase) return false;
  const lower = text.toLowerCase();
  if (/^[a-z0-9\s\-&/]+$/i.test(phrase)) {
    const boundaryRe = new RegExp(`(^|[^a-z0-9])${escapeRegExp(phrase)}([^a-z0-9]|$)`, 'i');
    return boundaryRe.test(lower);
  }
  return lower.includes(phrase);
}

/**
 * Scores a post against a search query.
 * Returns 0 when the post does not match, or a positive relevance score where
 * exact/word-boundary title matches rank significantly higher than metadata matches.
 */
export function scorePostSearchMatch(post: Post, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 1;

  const tokens = query.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 1;

  const titleEn = (post.title || '').trim().toLowerCase();
  const titleHi = (post.titleHindi || '').trim().toLowerCase();
  const titleCombined = `${titleEn} ${titleHi}`.trim();
  const slugText = (post.slug || '').replace(/[-_]+/g, ' ').toLowerCase();
  const orgText = (post.organization || '').toLowerCase();
  const focusKw = (post.focusKeyword || '').toLowerCase();
  const secondaryKw = (post.secondaryKeywords || '').toLowerCase();
  const tagsText = (post.tags || []).join(' ').toLowerCase();
  const qualText = (post.qualification || '').toLowerCase();
  const catText = `${post.categoryName || ''} ${post.category || ''}`.toLowerCase();

  const allSearchableText = [
    titleCombined,
    slugText,
    orgText,
    focusKw,
    secondaryKw,
    tagsText,
    qualText,
    catText
  ].join(' ');

  // Every token in a multi-word query must match somewhere using safe matching rules
  const allTokensMatch = tokens.every(tok => tokenMatchesText(allSearchableText, tok));
  if (!allTokensMatch) return 0;

  let score = 0;

  // 1. Exact title match (highest priority)
  if (titleEn === query || titleHi === query) {
    score += 2000;
  } else if (titleEn.startsWith(query) || titleHi.startsWith(query)) {
    score += 1400;
  } else if (phraseMatchesWordBoundary(titleCombined, query)) {
    score += 1000;
  } else if (tokens.every(tok => tokenMatchesText(titleCombined, tok))) {
    score += 800;
  } else {
    const matchedTitleTokens = tokens.filter(tok => tokenMatchesText(titleCombined, tok)).length;
    if (matchedTitleTokens > 0) {
      score += 300 * (matchedTitleTokens / tokens.length);
    }
  }

  // 2. Slug / focusKeyword / tags match
  if (phraseMatchesWordBoundary(slugText, query)) {
    score += 450;
  } else if (tokens.every(tok => tokenMatchesText(slugText, tok))) {
    score += 350;
  }

  if (phraseMatchesWordBoundary(focusKw, query) || phraseMatchesWordBoundary(tagsText, query)) {
    score += 300;
  } else if (tokens.every(tok => tokenMatchesText(`${focusKw} ${tagsText}`, tok))) {
    score += 220;
  }

  // 3. Organization match
  if (phraseMatchesWordBoundary(orgText, query)) {
    score += 240;
  } else if (tokens.every(tok => tokenMatchesText(orgText, tok))) {
    score += 160;
  }

  // 4. Secondary keywords, qualification, category
  if (tokens.every(tok => tokenMatchesText(`${secondaryKw} ${qualText} ${catText}`, tok))) {
    score += 80;
  }

  // Ensure any valid match has at least score 10
  return score > 0 ? score : 10;
}

export function filterAndRankSearchPosts(posts: Post[], rawQuery: string): Post[] {
  const query = rawQuery.trim();
  if (!query) return [...posts].sort(comparePostsNewestFirst);

  return posts
    .map(post => ({ post, score: scorePostSearchMatch(post, query) }))
    .filter(item => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return comparePostsNewestFirst(a.post, b.post);
    })
    .map(item => item.post);
}
