import { Post } from '../types';
import { normalizeCategorySlug } from './sitemapGenerator';
import { isCentralGovtPost, isMpGovtPost } from './deadlineStatus';
import { comparePostsNewestFirst } from './postOrdering';

function extractExamBoardTokens(post: Post): Set<string> {
  const text = `${post.organization || ''} ${post.title || ''} ${post.titleHindi || ''}`.toLowerCase();
  const boards = [
    'upsc',
    'mppsc',
    'mpesb',
    'vyapam',
    'ssc',
    'rrb',
    'railway',
    'sbi',
    'ibps',
    'sidbi',
    'rbi',
    'police',
    'nhm',
    'high court',
    'tet',
    'patwari'
  ];
  const matched = new Set<string>();
  for (const board of boards) {
    if (text.includes(board)) matched.add(board);
  }
  return matched;
}

/**
 * Selects truly relevant related posts:
 * 1. Strictly prioritizes same postType (so a Job page relates to Jobs, not Answer Keys).
 * 2. Ranks by shared exam board/organization, shared tags, same category, and same scope (MP vs Central).
 */
export function getRelevantRelatedPosts(
  currentPost: Post,
  allPosts: Post[],
  limit = 4
): Post[] {
  const candidates = allPosts.filter(
    p => p.status === 'published' && p.id !== currentPost.id && p.slug !== currentPost.slug
  );
  if (candidates.length === 0) return [];

  const currentType = currentPost.postType || 'job';
  const currentCatSlug = normalizeCategorySlug(currentPost.categoryId || currentPost.category);
  const currentOrg = (currentPost.organization || '').trim().toLowerCase();
  const currentBoards = extractExamBoardTokens(currentPost);
  const currentTags = new Set((currentPost.tags || []).map(t => t.trim().toLowerCase()).filter(Boolean));
  const currentIsMp = isMpGovtPost(currentPost);
  const currentIsCentral = isCentralGovtPost(currentPost);

  const scoreCandidate = (candidate: Post): number => {
    let score = 0;

    // Strong same-organization / same exam board affinity (e.g., UPSC NDA -> UPSC CDS, UPSC Specialist)
    const candOrg = (candidate.organization || '').trim().toLowerCase();
    if (currentOrg && candOrg && (candOrg === currentOrg || candOrg.includes(currentOrg) || currentOrg.includes(candOrg))) {
      score += 120;
    }

    const candBoards = extractExamBoardTokens(candidate);
    for (const b of candBoards) {
      if (currentBoards.has(b)) score += 70;
    }

    // Same canonical category
    const candCatSlug = normalizeCategorySlug(candidate.categoryId || candidate.category);
    if (currentCatSlug && candCatSlug && currentCatSlug === candCatSlug) {
      score += 45;
    }

    // Shared tags
    for (const t of candidate.tags || []) {
      if (currentTags.has(t.trim().toLowerCase())) {
        score += 35;
      }
    }

    // Same geographic/government scope (MP vs Central)
    if (currentIsMp && isMpGovtPost(candidate)) score += 20;
    if (currentIsCentral && isCentralGovtPost(candidate)) score += 20;

    return score;
  };

  // Prefer same postType so jobs don't pull in unrelated answer keys
  const sameTypeCandidates = candidates.filter(p => (p.postType || 'job') === currentType);
  const primaryPool = sameTypeCandidates.length > 0 ? sameTypeCandidates : candidates;

  const ranked = primaryPool
    .map(post => ({ post, score: scoreCandidate(post) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return comparePostsNewestFirst(a.post, b.post);
    });

  // If primaryPool has positive-relevance matches, avoid diluting with completely unrelated posts if enough matches exist
  const positiveMatches = ranked.filter(item => item.score > 0);
  const selected = (positiveMatches.length > 0 ? positiveMatches : ranked)
    .slice(0, limit)
    .map(item => item.post);

  return selected;
}
