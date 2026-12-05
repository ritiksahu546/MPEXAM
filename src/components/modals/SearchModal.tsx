import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, X, Clock, ArrowRight, Building2, AlertCircle, Calendar } from 'lucide-react';
import { Post } from '../../types';
import {
  trackSiteSearch,
  trackSearchSubmit,
  trackJobCardClick,
  trackFilterClick
} from '../../utils/analytics';
import { getDeadlineInfo, getPostTypeMeta } from '../../utils/deadlineStatus';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  posts: Post[];
  onSelectPost: (slug: string) => void;
}

const RECENT_SEARCHES_KEY = 'mp_exam_recent_searches_v2';

export const SearchModal: React.FC<Props> = ({
  isOpen,
  onClose,
  posts,
  onSelectPost
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
      try {
        const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
        if (stored) setRecentSearches(JSON.parse(stored));
      } catch {
        // Ignore storage errors
      }
      return () => window.clearTimeout(timer);
    } else {
      setQuery('');
      setDebouncedQuery('');
      setSelectedType('all');
    }
  }, [isOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredPosts = useMemo(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    return posts.filter(post => {
      if (selectedType !== 'all' && post.postType !== selectedType) return false;
      const tagsMatch = post.tags?.some(t => t.toLowerCase().includes(q));
      return (
        post.title?.toLowerCase().includes(q) ||
        post.titleHindi?.toLowerCase().includes(q) ||
        post.organization?.toLowerCase().includes(q) ||
        post.categoryName?.toLowerCase().includes(q) ||
        post.category?.toLowerCase().includes(q) ||
        post.qualification?.toLowerCase().includes(q) ||
        post.focusKeyword?.toLowerCase().includes(q) ||
        post.secondaryKeywords?.toLowerCase().includes(q) ||
        Boolean(tagsMatch)
      );
    });
  }, [debouncedQuery, posts, selectedType]);

  // Debounced GA4 search tracking
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = debouncedQuery.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      trackSiteSearch(trimmed, 'search_modal', filteredPosts.length, selectedType);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [isOpen, debouncedQuery, selectedType, filteredPosts.length]);

  if (!isOpen) return null;

  const saveSearchTerm = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    const updated = [trimmed, ...recentSearches.filter(t => t.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
    setRecentSearches(updated);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSelect = (post: Post, termToSave?: string) => {
    if (termToSave && termToSave.trim()) {
      saveSearchTerm(termToSave);
      trackSearchSubmit(termToSave, 'search_modal', filteredPosts.length, selectedType);
      trackSiteSearch(termToSave, 'search_modal', filteredPosts.length, selectedType);
    }
    trackJobCardClick(post, 'search_modal_result');
    onClose();
    onSelectPost(post.slug);
  };

  const suggestions = [
    'MP Police',
    'MPPSC',
    'MPESB Vyapam',
    'Patwari',
    'Shikshak TET',
    'SSC',
    'Railway'
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-2xs flex items-start justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white rounded-xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden mt-4 sm:mt-12"
        role="dialog"
        aria-modal="true"
        aria-label="Search vacancies and exam updates"
      >
        {/* Input Bar */}
        <div className="p-3 sm:p-4 border-b border-slate-200 flex items-center gap-2.5 bg-slate-50">
          <Search className="w-5 h-5 text-[#0f2b5b] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (filteredPosts.length > 0) {
                  handleSelect(filteredPosts[0], query);
                } else if (query.trim()) {
                  saveSearchTerm(query);
                  trackSearchSubmit(query, 'search_modal', 0, selectedType);
                  trackSiteSearch(query, 'search_modal', 0, selectedType);
                }
              }
            }}
            placeholder="भर्ती, विभाग, योग्यता, MPPSC, व्यापम या एडमिट कार्ड खोजें..."
            className="flex-1 bg-transparent text-slate-900 placeholder:text-slate-500 text-base outline-hidden font-medium min-h-[44px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-slate-200 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Clear search query"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 text-xs font-bold text-[#0f2b5b] bg-slate-200/80 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            बंद करें
          </button>
        </div>

        {/* Type Filter Strip */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-100 bg-white overflow-x-auto text-xs scrollbar-none">
          {[
            { id: 'all', label: 'सभी (All)' },
            { id: 'job', label: 'सरकारी नौकरी' },
            { id: 'admit_card', label: 'एडमिट कार्ड' },
            { id: 'result', label: 'रिजल्ट' },
            { id: 'answer_key', label: 'उत्तर कुंजी' },
            { id: 'syllabus', label: 'सिलेबस' },
            { id: 'admission', label: 'एडमिशन' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedType(tab.id);
                trackFilterClick('post_type', tab.id, tab.label, 'search_modal');
              }}
              className={`min-h-[40px] px-3 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                selectedType === tab.id
                  ? 'bg-[#0f2b5b] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Results / Suggestions */}
        <div className="p-4 max-h-[65vh] overflow-y-auto">
          {debouncedQuery.trim() === '' ? (
            <div className="space-y-5">
              {recentSearches.length > 0 && (
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-600 font-semibold mb-2">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      हालिया खोज (Recent Searches)
                    </span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-slate-500 hover:text-red-700 hover:underline cursor-pointer"
                    >
                      हटाएं
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="text-xs bg-slate-100 hover:bg-blue-50 hover:text-[#1d4ed8] text-slate-700 font-medium px-3 py-1.5 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs text-slate-600 font-semibold mb-2">
                  लोकप्रिय खोज सुझाव (Quick Suggestions)
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setQuery(s)}
                      className="text-xs bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-[#1d4ed8] font-medium px-3 py-1.5 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium mb-3">
                <span className="tabular-nums">
                  कुल <strong className="text-slate-900">{filteredPosts.length}</strong> परिणाम मिले
                </span>
                <span className="truncate max-w-[200px]">"{debouncedQuery}"</span>
              </div>

              {filteredPosts.length === 0 ? (
                <div className="text-center py-8 px-4 bg-slate-50 rounded-xl border border-slate-200">
                  <AlertCircle className="w-8 h-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
                  <h4 className="font-bold text-slate-900 text-sm">कोई परिणाम नहीं मिला</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    कृपया अन्य कीवर्ड, विभाग (MPPSC, MPESB, MP Police, SSC) या योग्यता के नाम से खोजें।
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredPosts.slice(0, 20).map((post) => {
                    const typeMeta = getPostTypeMeta(post.postType);
                    const deadline = getDeadlineInfo(post.applicationLastDate, post.applicationStartDate);
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => handleSelect(post, query)}
                        className="w-full text-left py-3 px-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors group flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1 text-[11px]">
                            <span className={`font-bold uppercase tracking-wider ${typeMeta.accentTextClass}`}>
                              {typeMeta.labelHindi}
                            </span>
                            {post.organization && (
                              <span className="text-slate-500 inline-flex items-center gap-1 truncate">
                                <Building2 className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                                <span className="truncate">{post.organization}</span>
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-sm text-slate-900 group-hover:text-[#1d4ed8] leading-snug line-clamp-2">
                            {post.titleHindi || post.title}
                          </div>
                          {post.applicationLastDate && (
                            <div
                              className={`text-[11px] mt-1 font-medium inline-flex items-center gap-1 tabular-nums ${
                                deadline.isClosed ? 'text-slate-500' : 'text-red-700'
                              }`}
                            >
                              <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                अंतिम तिथि: {post.applicationLastDate}
                                {deadline.isClosed ? ' (बंद)' : ''}
                              </span>
                            </div>
                          )}
                        </div>
                        <ArrowRight
                          className="w-4 h-4 text-slate-300 group-hover:text-[#1d4ed8] group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
