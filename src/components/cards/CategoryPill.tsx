import React from 'react';
import { Category } from '../../types';
import { normalizeCategorySlug } from '../../utils/sitemapGenerator';
import {
  Award,
  FileText,
  Shield,
  GraduationCap,
  MapPin,
  Home,
  Briefcase,
  Globe,
  CreditCard,
  CheckCircle,
  Key,
  BookOpen,
  Archive,
  HeartHandshake,
  Calendar
} from 'lucide-react';

interface Props {
  category: Category;
  isSelected?: boolean;
  onClick: (slug: string) => void;
}

export const CategoryPill: React.FC<Props> = ({ category, isSelected = false, onClick }) => {
  const canonicalSlug = normalizeCategorySlug(category.slug);

  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'Award': return <Award className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'FileText': return <FileText className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Shield': return <Shield className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'GraduationCap': return <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'MapPin': return <MapPin className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Home': return <Home className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Briefcase': return <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Globe': return <Globe className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'CreditCard': return <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'CheckCircle': return <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Key': return <Key className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'BookOpen': return <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Archive': return <Archive className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'HeartHandshake': return <HeartHandshake className="w-3.5 h-3.5" aria-hidden="true" />;
      case 'Calendar': return <Calendar className="w-3.5 h-3.5" aria-hidden="true" />;
      default: return <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />;
    }
  };

  const targetHref =
    canonicalSlug === 'admit-card'
      ? '/admit-cards'
      : canonicalSlug === 'results'
        ? '/results'
        : canonicalSlug === 'answer-key'
          ? '/answer-keys'
          : `/category/${canonicalSlug}`;

  return (
    <a
      href={targetHref}
      onClick={(e) => {
        e.preventDefault();
        onClick(canonicalSlug);
      }}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors shrink-0 border whitespace-nowrap ${
        isSelected
          ? 'bg-[#0f2b5b] text-white border-[#0f2b5b]'
          : 'bg-white text-slate-700 border-slate-200 hover:border-[#1d4ed8] hover:text-[#1d4ed8] hover:bg-blue-50/40'
      }`}
    >
      <span className={isSelected ? 'text-white' : 'text-[#1d4ed8]'}>
        {getIcon(category.icon)}
      </span>
      <span>{category.nameHindi || category.nameEnglish}</span>
    </a>
  );
};
