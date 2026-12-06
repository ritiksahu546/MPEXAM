import { Post, Category, AdSlotConfig, ImportantLink, SiteSettings } from '../types';

export const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'mppsc',
    nameHindi: 'एमपीपीएससी (MPPSC)',
    nameEnglish: 'MPPSC',
    slug: 'mppsc',
    description: 'मध्य प्रदेश लोक सेवा आयोग (MPPSC) राज्य सेवा, वन सेवा एवं अन्य भर्ती',
    order: 1,
    icon: 'Award'
  },
  {
    id: 'mpesb',
    nameHindi: 'एमपीईएसबी (व्यापम)',
    nameEnglish: 'MPESB (Vyapam)',
    slug: 'mpesb',
    description: 'मध्य प्रदेश कर्मचारी चयन मंडल (MPESB) की सभी प्रवेश व चयन परीक्षाएं',
    order: 2,
    icon: 'FileText'
  },
  {
    id: 'mp-police',
    nameHindi: 'एमपी पुलिस (MP Police)',
    nameEnglish: 'MP Police',
    slug: 'mp-police',
    description: 'मध्य प्रदेश पुलिस कांस्टेबल, सब इंस्पेक्टर, होमगार्ड व विशेष सशस्त्र बल भर्ती',
    order: 3,
    icon: 'Shield'
  },
  {
    id: 'teacher-jobs',
    nameHindi: 'शिक्षक भर्ती (Teacher Jobs)',
    nameEnglish: 'Teacher Jobs',
    slug: 'teacher-jobs',
    description: 'एमपी प्राथमिक, माध्यमिक एवं उच्च माध्यमिक शिक्षक पात्रता व चयन भर्ती (TET)',
    order: 4,
    icon: 'GraduationCap'
  },
  {
    id: 'patwari',
    nameHindi: 'पटवारी भर्ती (Patwari)',
    nameEnglish: 'Patwari',
    slug: 'patwari',
    description: 'मध्य प्रदेश राजस्व विभाग पटवारी एवं सहायक राजस्व अधिकारी पद',
    order: 5,
    icon: 'MapPin'
  },
  {
    id: 'panchayat',
    nameHindi: 'पंचायत एवं ग्रामीण विकास',
    nameEnglish: 'Panchayat Jobs',
    slug: 'panchayat',
    description: 'ग्राम पंचायत सचिव, सहायक ग्राम रोजगार सहायक एवं जनपद पंचायत पद',
    order: 6,
    icon: 'Home'
  },
  {
    id: 'mp-govt-jobs',
    nameHindi: 'सरकारी नौकरी (MP Jobs)',
    nameEnglish: 'MP Govt Jobs',
    slug: 'sarkari-naukri',
    description: 'मध्य प्रदेश राज्य के सभी विभागों में नवीनतम सरकारी भर्तियां',
    order: 7,
    icon: 'Briefcase'
  },
  {
    id: 'central-jobs',
    nameHindi: 'केंद्र सरकार नौकरी',
    nameEnglish: 'Central Govt Jobs',
    slug: 'central-jobs',
    description: 'SSC, Railway, Banking, UPSC एवं रक्षा बलों में रिक्तियां',
    order: 8,
    icon: 'Globe'
  },
  {
    id: 'admit-card',
    nameHindi: 'एडमिट कार्ड (Admit Card)',
    nameEnglish: 'Admit Card',
    slug: 'admit-card',
    description: 'विभिन्न प्रतियोगी परीक्षाओं के प्रवेश पत्र डाउनलोड करने के सीधे लिंक',
    order: 9,
    icon: 'CreditCard'
  },
  {
    id: 'results',
    nameHindi: 'रिजल्ट (Results)',
    nameEnglish: 'Results',
    slug: 'results',
    description: 'एमपी सरकारी नौकरी व बोर्ड परीक्षाओं के आधिकारिक परीक्षा परिणाम',
    order: 10,
    icon: 'CheckCircle'
  },
  {
    id: 'answer-key',
    nameHindi: 'आंसर की (Answer Key)',
    nameEnglish: 'Answer Key',
    slug: 'answer-key',
    description: 'मॉडल व फाइनल उत्तर कुंजी, प्रश्न आपत्ति दर्ज करने की जानकारी',
    order: 11,
    icon: 'Key'
  },
  {
    id: 'syllabus',
    nameHindi: 'सिलेबस (Syllabus)',
    nameEnglish: 'Syllabus',
    slug: 'syllabus',
    description: 'नवीनतम परीक्षा पैटर्न एवं विषयवार विस्तृत पाठ्यक्रम हिंदी में',
    order: 12,
    icon: 'BookOpen'
  },
  {
    id: 'previous-papers',
    nameHindi: 'पिछले वर्ष के पेपर',
    nameEnglish: 'Previous Year Papers',
    slug: 'previous-papers',
    description: 'MPPSC व MPESB के पुराने हल प्रश्न पत्र (PDF Download)',
    order: 13,
    icon: 'Archive'
  },
  {
    id: 'govt-schemes',
    nameHindi: 'सरकारी योजनाएँ',
    nameEnglish: 'Govt Schemes',
    slug: 'sarkari-yojana',
    description: 'लाड़ली बहना, संबल, सीखो कमाओ एवं अन्य जनकल्याणकारी योजनाएं',
    order: 14,
    icon: 'HeartHandshake'
  },
  {
    id: 'exam-calendar',
    nameHindi: 'परीक्षा कैलेंडर (Calendar)',
    nameEnglish: 'Exam Calendar',
    slug: 'exam-calendar',
    description: 'MPPSC एवं MPESB का वार्षिक परीक्षा कैलेंडर एवं संभावित तिथियां',
    order: 15,
    icon: 'Calendar'
  }
];

export const INITIAL_POSTS: Post[] = [
  // ==========================================
  // LATEST ACTIVE JOBS (NOVEMBER–DECEMBER 2026)
  // ==========================================
  {
    id: 'nhm-mp-staff-nurse-recruitment-2026',
    title: 'NHM MP Staff Nurse Recruitment 2026 – 301 Posts Apply Online',
    titleHindi: 'NHM MP स्टाफ नर्स भर्ती 2026: 301 पदों पर ऑनलाइन आवेदन शुरू, योग्यता, वेतन व अंतिम तिथि देखें',
    slug: 'nhm-mp-staff-nurse-recruitment-2026',
    excerpt: 'राष्ट्रीय स्वास्थ्य मिशन (NHM), मध्य प्रदेश द्वारा संविदा स्टाफ नर्स के 301 पदों पर सीधी भर्ती के लिए ऑनलाइन आवेदन 20 नवंबर 2026 से शुरू हो गए हैं। योग्य उम्मीदवार 05 दिसंबर 2026 तक MPOnline पोर्टल पर आवेदन कर सकते हैं।',
    content: `राष्ट्रीय स्वास्थ्य मिशन (NHM), लोक स्वास्थ्य एवं चिकित्सा शिक्षा विभाग, मध्य प्रदेश द्वारा संविदा स्टाफ नर्स के कुल 301 रिक्त पदों पर भर्ती हेतु आधिकारिक अधिसूचना जारी की गई है। इच्छुक एवं पात्र अभ्यर्थी 20 नवंबर 2026 से 05 दिसंबर 2026 तक MPOnline के आधिकारिक पोर्टल के माध्यम से ऑनलाइन आवेदन कर सकते हैं।

आवेदन पत्र में किसी भी प्रकार की त्रुटि होने पर 28 नवंबर 2026 से 06 दिसंबर 2026 के बीच ऑनलाइन संशोधन किया जा सकेगा। इस भर्ती के अंतर्गत चयनित संविदा स्टाफ नर्स को ₹28,700/- प्रतिमाह समेकित मानदेय प्रदान किया जाएगा। अभ्यर्थियों के पास मध्य प्रदेश नर्सिंग काउंसिल का जीवित पंजीयन एवं मध्य प्रदेश का मूल निवासी होना आवश्यक है।`,
    categoryId: 'mp-govt-jobs',
    categoryName: 'MP Govt Jobs',
    postType: 'job',
    organization: 'राष्ट्रीय स्वास्थ्य मिशन, मध्य प्रदेश (NHM MP)',
    vacancy: '301 पद (संविदा स्टाफ नर्स)',
    qualification: '10+2 (भौतिकी, रसायन, जीवविज्ञान) के साथ बी.एससी. नर्सिंग अथवा जीएनएम (GNM) व पोस्ट बेसिक बी.एससी. नर्सिंग एवं म.प्र. नर्सिंग काउंसिल में जीवित पंजीयन तथा म.प्र. मूल निवासी',
    salary: '₹28,700/- प्रतिमाह (समेकित संविदा मानदेय)',
    ageLimit: '21 से 40 वर्ष (आयु गणना 01 जनवरी 2026 के अनुसार)',
    ageRelaxation: 'मध्य प्रदेश के मूल निवासी SC/ST/OBC/महिला/दिव्यांग वर्ग के उम्मीदवारों को अधिकतम आयु में 5 वर्ष की छूट नियमानुसार देय।',
    applicationStartDate: '20 नवंबर 2026',
    applicationLastDate: '05 दिसंबर 2026',
    examDate: 'आधिकारिक पोर्टल पर शीघ्र घोषित (संशोधन तिथि: 28 नवंबर – 06 दिसंबर 2026)',
    applicationFee: 'आधिकारिक विज्ञप्ति व MPOnline पोर्टल शुल्क के अनुसार (आवेदन के समय जांचें)',
    employmentType: 'Contractual (संविदा)',
    location: 'मध्य प्रदेश (Madhya Pradesh)',
    selectionProcess: '1. ऑनलाइन लिखित परीक्षा / सीबीटी (MPOnline द्वारा आयोजित)\n2. मेरिट सूची एवं दस्तावेज सत्यापन (Document Verification)\n3. अंतिम चयन सूची',
    examPattern: 'आधिकारिक नियमपुस्तिका के अनुसार नर्सिंग विषयों (मेडिकल-सर्जिकल नर्सिंग, कम्युनिटी हेल्थ, चाइल्ड हेल्थ, मिडवाइफरी एवं सामान्य ज्ञान) पर आधारित वस्तुनिष्ठ प्रश्न पूछे जाते हैं। विस्तृत परीक्षा पैटर्न के लिए आधिकारिक नियमपुस्तिका अवश्य देखें।',
    syllabus: 'नर्सिंग फाउंडेशन, एनाटॉमी व फिजियोलॉजी, कम्युनिटी हेल्थ नर्सिंग, ऑब्सटेट्रिक्स एंड गायनेकोलॉजी, पीडियाट्रिक नर्सिंग, न्यूट्रिशन, फार्माकोलॉजी एवं स्वास्थ्य कार्यक्रम।',
    documentsRequired: '1. 10वीं एवं 12वीं की अंकसूची\n2. B.Sc. Nursing / GNM अंकसूची एवं डिग्री प्रमाण पत्र\n3. म.प्र. नर्सिंग काउंसिल (MPNRC) का जीवित पंजीयन प्रमाण पत्र\n4. मध्य प्रदेश मूल निवासी प्रमाण पत्र\n5. जाति / EWS प्रमाण पत्र (यदि लागू हो)\n6. आधार कार्ड, पासपोर्ट साइज फोटो एवं हस्ताक्षर',
    howToApply: '1. सबसे पहले आधिकारिक आवेदन पोर्टल iforms.mponline.gov.in पर जाएं।\n2. NHM MP Contractual Staff Nurse Recruitment 2026 लिंक पर क्लिक करें।\n3. नया पंजीयन (Registration) पूरा कर लॉगिन करें।\n4. व्यक्तिगत, शैक्षणिक एवं नर्सिंग पंजीयन विवरण सावधानीपूर्वक भरें।\n5. आवश्यक दस्तावेज, फोटो व हस्ताक्षर अपलोड करें।\n6. आवेदन सबमिट करें और भविष्य के संदर्भ हेतु प्रिंटआउट सुरक्षित रखें।',
    officialWebsite: 'https://www.mponline.gov.in',
    applyLink: 'https://iforms.mponline.gov.in',
    notificationLink: 'https://www.mponline.gov.in',
    seoTitle: 'NHM MP Staff Nurse Recruitment 2026 – 301 Posts Apply Online, Last Date 05 Dec',
    seoDescription: 'NHM MP Staff Nurse Recruitment 2026 Notification out for 301 contractual posts. Apply online from 20 Nov to 05 Dec 2026 via MPOnline. Check eligibility, salary, age limit in Hindi.',
    focusKeyword: 'NHM MP Staff Nurse Recruitment 2026',
    secondaryKeywords: 'MP Staff Nurse Bharti 2026, NHM MP Vacancy 2026, MPOnline Staff Nurse Form',
    status: 'published',
    featured: true,
    viewCount: 0,
    createdAt: '2026-11-20T09:00:00Z',
    updatedAt: '2026-11-20T09:00:00Z',
    publishedAt: '2026-11-20T09:00:00Z',
    faqs: [
      {
        question: 'NHM MP स्टाफ नर्स भर्ती 2026 की अंतिम तिथि क्या है?',
        answer: 'ऑनलाइन आवेदन 20 नवंबर 2026 से शुरू होकर 05 दिसंबर 2026 तक चलेंगे। आवेदन फॉर्म में सुधार 28 नवंबर से 06 दिसंबर 2026 तक किया जा सकेगा।'
      },
      {
        question: 'NHM MP स्टाफ नर्स भर्ती में कुल कितने पद हैं और वेतन कितना है?',
        answer: 'इस भर्ती के तहत संविदा स्टाफ नर्स के कुल 301 पद जारी किए गए हैं, जिन पर ₹28,700/- प्रतिमाह समेकित मानदेय निर्धारित है।'
      },
      {
        question: 'आवेदन के लिए न्यूनतम आयु और योग्यता क्या होनी चाहिए?',
        answer: 'आवेदक की आयु 01 जनवरी 2026 को 21 से 40 वर्ष के बीच होनी चाहिए तथा 12वीं (PCB) के साथ B.Sc. Nursing या GNM एवं मध्य प्रदेश नर्सिंग काउंसिल का सक्रिय पंजीयन अनिवार्य है।'
      }
    ]
  },
  {
    id: 'rrb-station-master-cen-08-2026-apply-online',
    title: 'RRB Station Master Recruitment 2026 (CEN 08/2026) – 1,265 Posts Apply Online',
    titleHindi: 'रेलवे स्टेशन मास्टर भर्ती 2026 (CEN 08/2026): 1,265 पदों पर आवेदन जारी, अंतिम तिथि 25 नवंबर',
    slug: 'rrb-station-master-cen-08-2026-apply-online',
    excerpt: 'रेलवे भर्ती बोर्ड (RRB) ने CEN 08/2026 के तहत स्टेशन मास्टर के 1,265 पदों पर अलग से विशेष भर्ती अधिसूचना जारी की है। स्नातक पास अभ्यर्थी 25 नवंबर 2026 तक ऑनलाइन आवेदन कर सकते हैं।',
    content: `रेलवे भर्ती बोर्ड (RRB), रेल मंत्रालय द्वारा विज्ञापन संख्या CEN 08/2026 के अंतर्गत स्टेशन मास्टर (Station Master - पे लेवल 6) के 1,265 पदों पर सीधी भर्ती के लिए ऑनलाइन आवेदन आमंत्रित किए गए हैं। यह भर्ती नियमित NTPC विज्ञापन से पृथक जारी की गई है।

ऑनलाइन आवेदन की अंतिम तिथि 25 नवंबर 2026 निर्धारित की गई है, जबकि आवेदन शुल्क का भुगतान 27 नवंबर 2026 तक किया जा सकता है। फॉर्म में संशोधन (Modification Window) 28 नवंबर से 07 दिसंबर 2026 तक सक्रिय रहेगा। किसी भी मान्यता प्राप्त विश्वविद्यालय से स्नातक (Graduation) उत्तीर्ण अभ्यर्थी इस भर्ती में शामिल हो सकते हैं।`,
    categoryId: 'central-jobs',
    categoryName: 'Central Govt Jobs',
    postType: 'job',
    organization: 'रेलवे भर्ती बोर्ड (RRB), रेल मंत्रालय',
    vacancy: '1,265 पद (स्टेशन मास्टर - CEN 08/2026)',
    qualification: 'किसी भी मान्यता प्राप्त विश्वविद्यालय से किसी भी विषय में स्नातक डिग्री (Bachelor Degree / Graduation)',
    salary: 'पे लेवल-6 (7वां वेतन आयोग), प्रारंभिक मूल वेतन ₹35,400/- + महंगाई भत्ता, HRA व अन्य रेलवे भत्ते',
    ageLimit: '20 से 33 वर्ष (आयु गणना 01 जनवरी 2027 के अनुसार)',
    ageRelaxation: 'OBC (NCL) को 3 वर्ष, SC/ST को 5 वर्ष तथा अन्य आरक्षित श्रेणियों को भारत सरकार व रेलवे के नियमानुसार छूट।',
    applicationStartDate: 'ऑनलाइन आवेदन जारी (नवंबर 2026)',
    applicationLastDate: '25 नवंबर 2026 (शुल्क भुगतान: 27 नवंबर 2026)',
    examDate: 'रेलवे भर्ती बोर्ड द्वारा शीघ्र घोषित (संशोधन विंडो: 28 नवंबर – 07 दिसंबर 2026)',
    applicationFee: 'सामान्य / OBC / EWS: ₹500/- (CBT-1 में उपस्थित होने पर ₹400/- रिफंड) | SC / ST / महिला / Ex-SM / EBC / PwBD: ₹250/- (CBT-1 में उपस्थित होने पर पूर्ण रिफंड)',
    employmentType: 'Full-Time (केंद्र सरकार / भारतीय रेलवे)',
    location: 'अखिल भारतीय (विभिन्न रेलवे जोन सहित पश्चिम मध्य रेलवे भोपाल व जबलपुर)',
    selectionProcess: '1. प्रथम चरण कंप्यूटर आधारित परीक्षा (CBT-1)\n2. द्वितीय चरण कंप्यूटर आधारित परीक्षा (CBT-2)\n3. कंप्यूटर आधारित अभिरुचि परीक्षा (CBAT / साइको टेस्ट)\n4. दस्तावेज सत्यापन (DV) एवं चिकित्सीय परीक्षण (A-2 मेडिकल मानक)',
    examPattern: 'CBT-1 एवं CBT-2 में सामान्य जागरूकता (General Awareness), गणित (Mathematics) तथा सामान्य बुद्धिमत्ता एवं तर्कशक्ति (General Intelligence & Reasoning) से वस्तुनिष्ठ प्रश्न पूछे जाते हैं। प्रत्येक गलत उत्तर पर 1/3 अंक की नेगेटिव मार्किंग लागू होती है। इसके उपरांत स्टेशन मास्टर पद के लिए CBAT (Aptitude Test) अनिवार्य है।',
    syllabus: 'गणित: संख्या प्रणाली, दशमलव, भिन्न, LCM-HCF, अनुपात, प्रतिशत, क्षेत्रमिति, समय-कार्य, समय-दूरी, साधारण व चक्रवृद्धि ब्याज, बीजगणित, ज्यामिति।\nरीजनिंग: सादृश्यता, कोडिंग-डिकोडिंग, गणितीय संक्रियाएं, वेन आरेख, पहेलियां, कथन-निष्कर्ष।\nसामान्य जागरूकता: समसामयिकी, भारतीय इतिहास, भूगोल, राजव्यवस्था, सामान्य विज्ञान, भारतीय अर्थव्यवस्था व कंप्यूटर।',
    documentsRequired: '1. 10वीं एवं स्नातक की अंकसूची व प्रमाण पत्र\n2. जाति प्रमाण पत्र (SC/ST/OBC-NCL) या EWS प्रमाण पत्र (निर्धारित प्रारूप में)\n3. आधार कार्ड / वैध फोटो पहचान पत्र\n4. नवीनतम पासपोर्ट साइज फोटो व हस्ताक्षर\n5. शुल्क रिफंड हेतु बैंक खाता विवरण',
    howToApply: '1. आधिकारिक RRB पोर्टल rrbapply.gov.in पर जाएं।\n2. "Apply" विकल्प पर क्लिक कर नया अकाउंट बनाएं (Create an Account) या मौजूदा खाते से लॉगिन करें।\n3. CEN 08/2026 (Station Master) अधिसूचना चुनें और पसंदीदा RRB जोन का चयन करें।\n4. व्यक्तिगत, शैक्षणिक एवं पद वरीयता की जानकारी सावधानीपूर्वक भरें।\n5. फोटो, हस्ताक्षर व आवश्यक दस्तावेज अपलोड कर ऑनलाइन शुल्क का भुगतान करें।\n6. आवेदन पत्र सबमिट कर फाइनल प्रिंटआउट डाउनलोड कर लें।',
    officialWebsite: 'https://www.rrbapply.gov.in',
    applyLink: 'https://www.rrbapply.gov.in',
    notificationLink: 'https://www.rrbapply.gov.in',
    seoTitle: 'RRB Station Master Recruitment 2026 (CEN 08/2026) – 1265 Posts Apply Online, Last Date',
    seoDescription: 'RRB Station Master Recruitment 2026 (CEN 08/2026) online form open for 1,265 posts till 25 November 2026. Check eligibility, salary Rs 35400, age limit, fee and apply link.',
    focusKeyword: 'RRB Station Master Recruitment 2026',
    secondaryKeywords: 'RRB CEN 08/2026, Railway Station Master Vacancy 2026, rrbapply.gov.in',
    status: 'published',
    featured: true,
    viewCount: 0,
    createdAt: '2026-11-20T08:45:00Z',
    updatedAt: '2026-11-20T08:45:00Z',
    publishedAt: '2026-11-20T08:45:00Z',
    faqs: [
      {
        question: 'RRB स्टेशन मास्टर भर्ती 2026 (CEN 08/2026) में आवेदन की अंतिम तिथि क्या है?',
        answer: 'ऑनलाइन आवेदन जमा करने की अंतिम तिथि 25 नवंबर 2026 है। शुल्क भुगतान 27 नवंबर 2026 तक तथा फॉर्म में संशोधन 28 नवंबर से 07 दिसंबर 2026 तक किया जा सकता है।'
      },
      {
        question: 'स्टेशन मास्टर पद के लिए शैक्षणिक योग्यता और आयु सीमा क्या है?',
        answer: 'आवेदक के पास किसी भी विषय में स्नातक (Graduation) की डिग्री होनी चाहिए तथा आयु 01 जनवरी 2027 को 20 से 33 वर्ष के बीच होनी चाहिए (आरक्षित वर्ग को नियमानुसार छूट)।'
      },
      {
        question: 'RRB स्टेशन मास्टर का प्रारंभिक वेतन कितना होता है?',
        answer: 'यह पद 7वें वेतन आयोग के पे लेवल-6 के अंतर्गत आता है, जिसका प्रारंभिक मूल वेतन ₹35,400/- प्रतिमाह होता है। इसके अतिरिक्त DA, HRA व अन्य रेलवे भत्ते मिलते हैं।'
      }
    ]
  },
  {
    id: 'mpmrcl-mp-metro-rail-recruitment-2026',
    title: 'MPMRCL MP Metro Rail Recruitment 2026 – Bhopal & Indore Metro Apply Online',
    titleHindi: 'मध्य प्रदेश मेट्रो रेल (MPMRCL) भर्ती 2026: भोपाल व इंदौर मेट्रो में विभिन्न पदों पर आवेदन, अंतिम तिथि 03 दिसंबर',
    slug: 'mpmrcl-mp-metro-rail-recruitment-2026',
    excerpt: 'मध्य प्रदेश मेट्रो रेल कॉर्पोरेशन लिमिटेड (MPMRCL) ने विज्ञापन संख्या 4745/HRD/MPMRCL-081/2026 के अंतर्गत भोपाल एवं इंदौर मेट्रो के तकनीकी, सुपरवाइजर व प्रबंधकीय पदों पर भर्ती निकाली है। अंतिम तिथि 03 दिसंबर 2026 है।',
    content: `मध्य प्रदेश मेट्रो रेल कॉर्पोरेशन लिमिटेड (MPMRCL), भोपाल एवं इंदौर मेट्रो परियोजना के संचालन एवं रखरखाव हेतु विभिन्न तकनीकी, पर्यवेक्षकीय (Supervisor), मेंटेनर तथा प्रबंधकीय (DGM व अन्य) पदों पर भर्ती के लिए अधिसूचना संख्या 4745/HRD/MPMRCL-081/2026 जारी की गई है।

इन पदों पर नियुक्ति प्रतिनियुक्ति (Deputation), संविदा (Contract) अथवा पुनर्नियुक्ति (Re-employment) के आधार पर की जाएगी। इच्छुक एवं पात्र अभ्यर्थी 04 नवंबर 2026 से 03 दिसंबर 2026 तक MPOnline पोर्टल अथवा MPMRCL की आधिकारिक वेबसाइट के माध्यम से ऑनलाइन आवेदन कर सकते हैं।`,
    categoryId: 'mp-govt-jobs',
    categoryName: 'MP Govt Jobs',
    postType: 'job',
    organization: 'मध्य प्रदेश मेट्रो रेल कॉर्पोरेशन लिमिटेड (MPMRCL)',
    vacancy: 'विभिन्न तकनीकी, सुपरवाइजर, मेंटेनर एवं प्रबंधकीय पद (भोपाल व इंदौर मेट्रो)',
    qualification: 'पदानुसार संबंधित ट्रेड में ITI / इंजीनियरिंग डिप्लोमा / B.E. / B.Tech डिग्री एवं मेट्रो/रेलवे/संबंधित क्षेत्र में निर्धारित कार्य अनुभव (आधिकारिक विज्ञापन देखें)',
    salary: 'MPMRCL वेतनमान व प्रतिनियुक्ति/संविदा नियमों के अनुसार आकर्षक वेतन पैकेज',
    ageLimit: 'पदानुसार एवं भर्ती मोड (संविदा / प्रतिनियुक्ति / पुनर्नियुक्ति) के अनुसार आधिकारिक अधिसूचना में निर्धारित',
    applicationStartDate: '04 नवंबर 2026',
    applicationLastDate: '03 दिसंबर 2026',
    examDate: 'शॉर्टलिस्टिंग के उपरांत साक्षात्कार / दस्तावेज सत्यापन तिथि घोषित होगी',
    applicationFee: 'MPOnline पोर्टल शुल्क व आधिकारिक विज्ञापन के अनुसार लागू',
    employmentType: 'Deputation / Contract / Re-employment',
    location: 'भोपाल एवं इंदौर, मध्य प्रदेश',
    selectionProcess: '1. आवेदन एवं अनुभव की जांच (Shortlisting)\n2. साक्षात्कार (Interview)\n3. दस्तावेज सत्यापन एवं मेडिकल परीक्षण',
    examPattern: 'अधिसूचना के अनुसार योग्य एवं अनुभवी अभ्यर्थियों को शॉर्टलिस्ट कर साक्षात्कार (Interview) के लिए आमंत्रित किया जाएगा।',
    syllabus: 'संबंधित तकनीकी शाखा (Traction, Rolling Stock, E&M, Signaling, Safety, Operations) से संबंधित व्यावहारिक एवं तकनीकी ज्ञान।',
    documentsRequired: '1. शैक्षणिक एवं तकनीकी योग्यता (ITI/Diploma/Degree) प्रमाण पत्र\n2. संबंधित क्षेत्र में कार्य अनुभव प्रमाण पत्र एवं NOC (यदि कार्यरत हों)\n3. आयु प्रमाण पत्र (10वीं अंकसूची)\n4. पहचान पत्र, फोटो एवं हस्ताक्षर',
    howToApply: '1. आधिकारिक वेबसाइट mpmetrorail.com के Career सेक्शन या mponline.gov.in पर जाएं।\n2. विज्ञापन संख्या 4745/HRD/MPMRCL-081/2026 की PDF को ध्यानपूर्वक पढ़ें और अपने पद की पात्रता जांचें।\n3. ऑनलाइन आवेदन लिंक पर क्लिक कर पंजीयन करें।\n4. व्यक्तिगत, शैक्षणिक एवं अनुभव का संपूर्ण विवरण भरें और दस्तावेज अपलोड करें।\n5. अंतिम तिथि 03 दिसंबर 2026 से पूर्व फॉर्म सबमिट कर प्रिंटआउट सुरक्षित रखें।',
    officialWebsite: 'https://www.mpmetrorail.com',
    applyLink: 'https://www.mponline.gov.in',
    notificationLink: 'https://www.mpmetrorail.com',
    seoTitle: 'MPMRCL MP Metro Rail Recruitment 2026 – Apply Online Before 03 Dec 2026',
    seoDescription: 'MPMRCL Bhopal & Indore Metro Rail Recruitment 2026 (Advt 4745/HRD/MPMRCL-081/2026) online form open till 03 December 2026. Check posts, eligibility, and apply link.',
    focusKeyword: 'MPMRCL MP Metro Rail Recruitment 2026',
    secondaryKeywords: 'MP Metro Vacancy 2026, Bhopal Metro Recruitment, Indore Metro Bharti 2026',
    status: 'published',
    featured: true,
    viewCount: 0,
    createdAt: '2026-11-20T08:30:00Z',
    updatedAt: '2026-11-20T08:30:00Z',
    publishedAt: '2026-11-20T08:30:00Z',
    faqs: [
      {
        question: 'MPMRCL मध्य प्रदेश मेट्रो रेल भर्ती 2026 की अंतिम तिथि क्या है?',
        answer: 'विज्ञापन संख्या 4745/HRD/MPMRCL-081/2026 के तहत ऑनलाइन आवेदन 04 नवंबर 2026 से 03 दिसंबर 2026 तक स्वीकार किए जाएंगे।'
      },
      {
        question: 'इस भर्ती के लिए कौन-कौन से उम्मीदवार पात्र हैं?',
        answer: 'पदानुसार संबंधित तकनीकी शाखा में ITI, इंजीनियरिंग डिप्लोमा या B.E./B.Tech के साथ निर्धारित अनुभव रखने वाले अभ्यर्थी आवेदन कर सकते हैं। आवेदन से पूर्व आधिकारिक विज्ञापन में पदवार पात्रता अवश्य देखें।'
      }
    ]
  },
  {
    id: 'rrb-ministerial-isolated-cen-09-2026-apply-online',
    title: 'RRB Ministerial & Isolated Categories Recruitment 2026 (CEN 09/2026) – 191 Posts',
    titleHindi: 'रेलवे मिनिस्ट्रियल व आइसोलेटेड भर्ती 2026 (CEN 09/2026): 191 पदों पर ऑनलाइन आवेदन, अंतिम तिथि 04 दिसंबर',
    slug: 'rrb-ministerial-isolated-cen-09-2026-apply-online',
    excerpt: 'रेलवे भर्ती बोर्ड (RRB) द्वारा CEN 09/2026 के अंतर्गत मुख्य विधि सहायक, जूनियर अनुवादक (हिंदी), स्टाफ एवं वेलफेयर इंस्पेक्टर, लैब असिस्टेंट सहित 191 पदों पर भर्ती के लिए आवेदन 04 दिसंबर 2026 तक खुले हैं।',
    content: `रेलवे भर्ती बोर्ड (RRB) ने केंद्रीकृत रोजगार सूचना संख्या CEN 09/2026 के तहत मिनिस्ट्रियल एवं आइसोलेटेड श्रेणियों (Ministerial & Isolated Categories) के कुल 191 पदों पर भर्ती के लिए ऑनलाइन आवेदन आमंत्रित किए हैं। इसमें Chief Law Assistant, Public Prosecutor, Junior Translator (Hindi), Staff & Welfare Inspector, Scientific Supervisor तथा Lab Assistant Grade III जैसे महत्वपूर्ण पद शामिल हैं।

ऑनलाइन आवेदन 05 नवंबर 2026 से शुरू हो चुके हैं और आवेदन जमा करने की अंतिम तिथि 04 दिसंबर 2026 है। शुल्क भुगतान 06 दिसंबर 2026 तक तथा आवेदन संशोधन 07 से 16 दिसंबर 2026 के बीच किया जा सकेगा।`,
    categoryId: 'central-jobs',
    categoryName: 'Central Govt Jobs',
    postType: 'job',
    organization: 'रेलवे भर्ती बोर्ड (RRB), रेल मंत्रालय',
    vacancy: '191 पद (Chief Law Assistant, Junior Translator Hindi, Lab Assistant आदि)',
    qualification: 'पदानुसार संबंधित विषय में स्नातक (Graduation) / स्नातकोत्तर (PG) / विधि स्नातक (LLB) / विज्ञान स्नातक (B.Sc.) एवं निर्धारित डिप्लोमा (CEN 09/2026 नियमपुस्तिका देखें)',
    salary: 'पे लेवल-2 से पे लेवल-7 (प्रारंभिक मूल वेतन ₹19,900/- से ₹44,900/- प्रतिमाह + रेलवे भत्ते)',
    ageLimit: '18 से 30/40 वर्ष पदानुसार (आयु गणना 01 जनवरी 2027 के अनुसार)',
    ageRelaxation: 'OBC (NCL) को 3 वर्ष, SC/ST को 5 वर्ष एवं PwBD उम्मीदवारों को रेलवे नियमों के अनुसार छूट।',
    applicationStartDate: '05 नवंबर 2026',
    applicationLastDate: '04 दिसंबर 2026 (शुल्क भुगतान: 06 दिसंबर 2026)',
    examDate: 'RRB द्वारा शीघ्र घोषित (संशोधन तिथि: 07 – 16 दिसंबर 2026)',
    applicationFee: 'सामान्य / OBC / EWS: ₹500/- (CBT देने पर ₹400/- रिफंड) | SC / ST / महिला / Ex-SM / EBC / PwBD: ₹250/- (CBT देने पर पूर्ण रिफंड)',
    employmentType: 'Full-Time (केंद्र सरकार / भारतीय रेलवे)',
    location: 'अखिल भारतीय (विभिन्न RRB जोन)',
    selectionProcess: '1. कंप्यूटर आधारित परीक्षा (Single Stage CBT)\n2. कौशल परीक्षा / अनुवाद परीक्षा / टीचिंग स्किल टेस्ट (जहां लागू हो)\n3. दस्तावेज सत्यापन (DV) एवं चिकित्सीय परीक्षण',
    examPattern: 'CBT में कुल 100 वस्तुनिष्ठ प्रश्न (100 अंक, अवधि 90 मिनट) पूछे जाते हैं। इसमें संबंधित विषय (Professional Ability - 50 प्रश्न) तथा सामान्य जागरूकता, सामान्य बुद्धिमत्ता व रीजनिंग, गणित और सामान्य विज्ञान से प्रश्न शामिल होते हैं। गलत उत्तर पर 1/3 अंक की नेगेटिव मार्किंग होती है।',
    syllabus: 'पदानुसार प्रोफेशनल विषय (जैसे विधि, हिंदी-अंग्रेजी अनुवाद, रसायन/प्रयोगशाला विज्ञान, श्रम कानून आदि) तथा सामान्य ज्ञान, तार्किक क्षमता व बुनियादी गणित।',
    documentsRequired: '1. 10वीं, 12वीं व पदानुसार स्नातक/स्नातकोत्तर/LLB अंकसूची\n2. जाति / EWS प्रमाण पत्र (निर्धारित केंद्रीय प्रारूप)\n3. फोटो, हस्ताक्षर व वैध पहचान पत्र\n4. बैंक खाता विवरण (शुल्क रिफंड हेतु)',
    howToApply: '1. आधिकारिक पोर्टल rrbapply.gov.in पर जाएं।\n2. अकाउंट बनाएं या पहले से बने अकाउंट से लॉगिन करें।\n3. CEN 09/2026 (Ministerial & Isolated Categories) चुनें।\n4. अपनी योग्यता के अनुसार उपयुक्त पद और RRB जोन का चयन करें।\n5. सभी विवरण भरें, दस्तावेज अपलोड करें और आवेदन शुल्क जमा कर प्रिंटआउट सुरक्षित रखें।',
    officialWebsite: 'https://www.rrbapply.gov.in',
    applyLink: 'https://www.rrbapply.gov.in',
    notificationLink: 'https://www.rrbapply.gov.in',
    seoTitle: 'RRB Ministerial & Isolated Recruitment 2026 (CEN 09/2026) – 191 Posts Apply Online',
    seoDescription: 'RRB Ministerial & Isolated Categories CEN 09/2026 recruitment notification out for 191 posts. Apply online from 05 Nov to 04 Dec 2026 at rrbapply.gov.in.',
    focusKeyword: 'RRB Ministerial Isolated Recruitment 2026',
    secondaryKeywords: 'RRB CEN 09/2026, Railway Translator Vacancy 2026, RRB Law Assistant 2026',
    status: 'published',
    featured: true,
    viewCount: 0,
    createdAt: '2026-11-20T08:15:00Z',
    updatedAt: '2026-11-20T08:15:00Z',
    publishedAt: '2026-11-20T08:15:00Z',
    faqs: [
      {
        question: 'RRB CEN 09/2026 के लिए ऑनलाइन आवेदन की अंतिम तिथि क्या है?',
        answer: 'ऑनलाइन आवेदन 05 नवंबर 2026 से 04 दिसंबर 2026 तक स्वीकार किए जा रहे हैं। शुल्क जमा करने की अंतिम तिथि 06 दिसंबर 2026 है।'
      },
      {
        question: 'RRB मिनिस्ट्रियल एवं आइसोलेटेड भर्ती 2026 में कितने पद हैं?',
        answer: 'इस अधिसूचना के तहत कुल 191 पदों पर भर्ती निकाली गई है, जिनमें चीफ लॉ असिस्टेंट, पब्लिक प्रॉसिक्यूटर, जूनियर हिंदी ट्रांसलेटर, स्टाफ व वेलफेयर इंस्पेक्टर तथा लैब असिस्टेंट आदि शामिल हैं।'
      }
    ]
  },
  {
    id: 'ssc-stenographer-grade-c-ldce-2026-apply-online',
    title: 'SSC Stenographer Grade C LDCE 2026 – Online Application Open Till 08 Dec',
    titleHindi: 'SSC स्टेनोग्राफर ग्रेड-C विभागीय परीक्षा (LDCE) 2026: ऑनलाइन आवेदन 08 दिसंबर तक',
    slug: 'ssc-stenographer-grade-c-ldce-2026-apply-online',
    excerpt: 'कर्मचारी चयन आयोग (SSC) द्वारा स्टेनोग्राफर ग्रेड C सीमित विभागीय प्रतियोगी परीक्षा (LDCE) 2026 की अधिसूचना जारी कर दी गई है। पात्र विभागीय कर्मचारी 17 नवंबर से 08 दिसंबर 2026 तक ऑनलाइन आवेदन कर सकते हैं।',
    content: `कर्मचारी चयन आयोग (SSC) ने केंद्र सरकार के विभिन्न मंत्रालयों एवं विभागों में कार्यरत पात्र स्टेनोग्राफर ग्रेड 'डी' कर्मचारियों के लिए स्टेनोग्राफर ग्रेड 'सी' सीमित विभागीय प्रतियोगी परीक्षा (LDCE) 2026 का विज्ञापन जारी किया है।

ऑनलाइन आवेदन प्रक्रिया 17 नवंबर 2026 से शुरू हो चुकी है और आवेदन करने की अंतिम तिथि 08 दिसंबर 2026 (रात्रि 11:00 बजे तक) निर्धारित है। अभ्यर्थी आयोग की नई आधिकारिक वेबसाइट ssc.gov.in पर वन-टाइम रजिस्ट्रेशन (OTR) के माध्यम से अपना आवेदन जमा कर सकते हैं।`,
    categoryId: 'central-jobs',
    categoryName: 'Central Govt Jobs',
    postType: 'job',
    organization: 'कर्मचारी चयन आयोग (SSC)',
    vacancy: 'विभागीय स्टेनोग्राफर ग्रेड-C (LDCE) पद (विभिन्न केंद्रीय मंत्रालय एवं विभाग)',
    qualification: 'संबंधित केंद्रीय सेवाओं/विभागों में निर्धारित नियमित सेवा अवधि पूर्ण करने वाले पात्र सेवारत स्टेनोग्राफर ग्रेड-D कर्मचारी',
    salary: 'केंद्रीय वेतन मैट्रिक्स ग्रेड-C के अनुसार (पे लेवल-6 / पे लेवल-7 नियमानुसार)',
    ageLimit: 'आधिकारिक SSC LDCE 2026 अधिसूचना के अनुसार (अधिकतम आयु सीमा व सेवा अवधि नियम लागू)',
    applicationStartDate: '17 नवंबर 2026',
    applicationLastDate: '08 दिसंबर 2026 (रात्रि 11:00 बजे तक)',
    examDate: 'SSC परीक्षा कार्यक्रम के अनुसार घोषित होगी',
    applicationFee: 'विभागीय परीक्षा नियमानुसार (आधिकारिक अधिसूचना में सत्यापित करें)',
    employmentType: 'Departmental Promotion (LDCE - Central Govt)',
    location: 'अखिल भारतीय (केंद्रीय मंत्रालय एवं विभाग)',
    selectionProcess: '1. कंप्यूटर आधारित लिखित परीक्षा (CBT)\n2. आशुलिपि कौशल परीक्षा (Shorthand Skill Test - 100 WPM)\n3. सेवा अभिलेख (Service Record) मूल्यांकन',
    examPattern: 'लिखित परीक्षा में सामान्य बुद्धिमत्ता एवं तर्कशक्ति, सामान्य जागरूकता तथा अंग्रेजी भाषा एवं समझ से संबंधित वस्तुनिष्ठ प्रश्न पूछे जाते हैं। लिखित परीक्षा के बाद निर्धारित गति से स्टेनोग्राफी स्किल टेस्ट आयोजित होता है।',
    syllabus: 'General Intelligence & Reasoning, General Awareness, English Language & Comprehension तथा हिंदी/अंग्रेजी आशुलिपि (Shorthand) अभ्यास।',
    documentsRequired: '1. SSC OTR पंजीयन विवरण\n2. विभागीय सेवा सत्यापन प्रमाण पत्र (हस्ताक्षरित हार्ड कॉपी विभाग के माध्यम से)\n3. पहचान पत्र एवं लाइव फोटो',
    howToApply: '1. SSC की आधिकारिक वेबसाइट ssc.gov.in पर जाएं।\n2. OTR (One Time Registration) नंबर और पासवर्ड से लॉगिन करें।\n3. "Stenographer Grade C Limited Departmental Competitive Examination 2026" के अंतर्गत Apply लिंक पर क्लिक करें।\n4. सेवा व विभाग से संबंधित जानकारी भरें और फॉर्म सबमिट करें।\n5. आवेदन की प्रिंट कॉपी अपने विभागाध्यक्ष के माध्यम से निर्धारित तिथि तक अग्रेषित कराएं।',
    officialWebsite: 'https://ssc.gov.in',
    applyLink: 'https://ssc.gov.in',
    notificationLink: 'https://ssc.gov.in',
    seoTitle: 'SSC Stenographer Grade C LDCE 2026 – Apply Online Till 08 December at ssc.gov.in',
    seoDescription: 'SSC Stenographer Grade C LDCE 2026 notification released. Eligible departmental candidates can apply online from 17 November to 08 December 2026 at ssc.gov.in.',
    focusKeyword: 'SSC Stenographer Grade C LDCE 2026',
    secondaryKeywords: 'SSC Steno LDCE 2026 Apply Online, ssc.gov.in latest notification',
    status: 'published',
    featured: false,
    viewCount: 0,
    createdAt: '2026-11-20T08:00:00Z',
    updatedAt: '2026-11-20T08:00:00Z',
    publishedAt: '2026-11-20T08:00:00Z',
    faqs: [
      {
        question: 'SSC स्टेनोग्राफर ग्रेड-C LDCE 2026 के लिए कौन आवेदन कर सकता है?',
        answer: 'यह एक सीमित विभागीय प्रतियोगी परीक्षा (LDCE) है, जिसमें केवल संबंधित केंद्रीय मंत्रालयों व विभागों में कार्यरत पात्र स्टेनोग्राफर ग्रेड-D कर्मचारी ही आवेदन कर सकते हैं।'
      },
      {
        question: 'ऑनलाइन आवेदन की अंतिम तिथि क्या है?',
        answer: 'ऑनलाइन आवेदन 17 नवंबर 2026 से शुरू होकर 08 दिसंबर 2026 को रात्रि 11:00 बजे तक जमा किए जा सकते हैं।'
      }
    ]
  },

  // ==========================================
  // LATEST ADMIT CARDS & EXAM DATES (NOV–DEC 2026)
  // ==========================================
  {
    id: 'mp-high-court-ag3-stenographer-admit-card-2026',
    title: 'MP High Court Assistant Grade-3 & Stenographer Prelims Admit Card 2026 Out',
    titleHindi: 'एमपी हाईकोर्ट सहायक ग्रेड-3 व स्टेनोग्राफर प्रारंभिक परीक्षा एडमिट कार्ड 2026 जारी (418 पद)',
    slug: 'mp-high-court-ag3-stenographer-admit-card-2026',
    excerpt: 'मध्य प्रदेश उच्च न्यायालय (MPHC) जबलपुर ने जिला न्यायालय स्थापनाओं में सहायक ग्रेड-3 एवं स्टेनोग्राफर के 418 पदों की प्रारंभिक परीक्षा (23 व 25 नवंबर 2026) के एडमिट कार्ड जारी कर दिए हैं।',
    content: `मध्य प्रदेश उच्च न्यायालय, जबलपुर (MPHC) द्वारा जिला एवं सत्र न्यायालयों में स्टेनोग्राफर ग्रेड-2, स्टेनोग्राफर ग्रेड-3 एवं सहायक ग्रेड-3 के कुल 418 पदों हेतु आयोजित होने वाली प्रारंभिक परीक्षा (Prelims Exam) के प्रवेश पत्र (Admit Card) जारी कर दिए गए हैं।

आधिकारिक कार्यक्रम के अनुसार यह परीक्षा 23 नवंबर एवं 25 नवंबर 2026 को प्रदेश के निर्धारित परीक्षा केंद्रों पर आयोजित की जाएगी। सभी पंजीकृत अभ्यर्थी अपने यूजर आईडी एवं पासवर्ड की सहायता से mphc.gov.in से प्रवेश पत्र डाउनलोड कर सकते हैं। परीक्षा केंद्र पर प्रवेश पत्र के साथ मूल फोटो पहचान पत्र (आधार कार्ड / पैन कार्ड / ड्राइविंग लाइसेंस) ले जाना अनिवार्य है।`,
    categoryId: 'admit-card',
    categoryName: 'Admit Card',
    postType: 'admit_card',
    organization: 'मध्य प्रदेश उच्च न्यायालय, जबलपुर (MPHC)',
    vacancy: '418 पद (स्टेनोग्राफर ग्रेड-2, ग्रेड-3 एवं सहायक ग्रेड-3)',
    qualification: 'स्नातक डिग्री, CPCT उत्तीर्ण एवं कंप्यूटर डिप्लोमा (पदानुसार स्टेनोग्राफी योग्यता)',
    salary: 'मध्य प्रदेश न्यायिक कर्मचारी वेतन मैट्रिक्स के अनुसार',
    ageLimit: '18 से 40 वर्ष (नियमानुसार छूट लागू)',
    applicationStartDate: 'प्रवेश पत्र डाउनलोड लिंक सक्रिय (नवंबर 2026)',
    applicationLastDate: '25 नवंबर 2026 (परीक्षा तिथि तक)',
    examDate: '23 एवं 25 नवंबर 2026',
    applicationFee: 'आवेदन प्रक्रिया पूर्ण (केवल पंजीकृत अभ्यर्थी एडमिट कार्ड डाउनलोड करें)',
    location: 'मध्य प्रदेश के विभिन्न परीक्षा केंद्र',
    selectionProcess: '1. प्रारंभिक ऑनलाइन परीक्षा (100 अंक)\n2. मुख्य परीक्षा (कंप्यूटर टाइपिंग / स्टेनोग्राफी डिक्टेशन - 100 अंक)\n3. दस्तावेज सत्यापन',
    examPattern: 'प्रारंभिक परीक्षा में कुल 100 वस्तुनिष्ठ प्रश्न (100 अंक, अवधि 2 घंटे) होते हैं:\n- सामान्य ज्ञान (म.प्र. सामान्य ज्ञान सहित): 30 प्रश्न\n- गणित एवं तर्कशक्ति: 20 प्रश्न\n- सामान्य हिंदी: 10 प्रश्न\n- सामान्य अंग्रेजी: 20 प्रश्न\n- कंप्यूटर ज्ञान: 20 प्रश्न',
    syllabus: 'म.प्र. का सामान्य ज्ञान, भारतीय संविधान व न्यायिक प्रणाली की बुनियादी जानकारी, अंकगणित, हिंदी व्याकरण, इंग्लिश ग्रामर और एमएस ऑफिस व कंप्यूटर फंडामेंटल्स।',
    documentsRequired: '1. MP High Court प्रवेश पत्र का स्पष्ट प्रिंटआउट\n2. मूल फोटो पहचान पत्र (आधार कार्ड / वोटर आईडी / पैन कार्ड)\n3. 2 नवीनतम पासपोर्ट साइज फोटो',
    howToApply: '1. मध्य प्रदेश उच्च न्यायालय की आधिकारिक वेबसाइट mphc.gov.in/recruitment पर जाएं।\n2. "Recruitment / Result" सेक्शन में "Admit Card - Stenographer & Assistant Grade-3 Prelims Exam 2026" लिंक पर क्लिक करें।\n3. अपनी User ID और Password दर्ज कर लॉगिन करें।\n4. स्क्रीन पर प्रदर्शित Admit Card डाउनलोड करें और उसका साफ प्रिंटआउट निकाल लें।',
    officialWebsite: 'https://mphc.gov.in/recruitment',
    applyLink: 'https://mphc.gov.in/recruitment',
    admitCardLink: 'https://mphc.gov.in/recruitment',
    seoTitle: 'MP High Court AG-3 & Stenographer Admit Card 2026 Out – Exam Date 23 & 25 Nov',
    seoDescription: 'Download MP High Court Assistant Grade-3 & Stenographer Prelims Admit Card 2026 for 418 posts. Exam scheduled on 23 and 25 November 2026 at mphc.gov.in.',
    focusKeyword: 'MP High Court Admit Card 2026',
    secondaryKeywords: 'MPHC AG3 Admit Card 2026, MP High Court Stenographer Exam Date 2026',
    status: 'published',
    featured: true,
    viewCount: 0,
    createdAt: '2026-11-20T07:45:00Z',
    updatedAt: '2026-11-20T07:45:00Z',
    publishedAt: '2026-11-20T07:45:00Z',
    faqs: [
      {
        question: 'MP High Court AG-3 और स्टेनोग्राफर प्रारंभिक परीक्षा 2026 कब है?',
        answer: 'मध्य प्रदेश उच्च न्यायालय द्वारा जारी कार्यक्रम के अनुसार यह प्रारंभिक परीक्षा 23 नवंबर और 25 नवंबर 2026 को आयोजित की जा रही है।'
      },
      {
        question: 'MPHC एडमिट कार्ड 2026 कैसे डाउनलोड करें?',
        answer: 'अभ्यर्थी mphc.gov.in/recruitment पर जाकर अपनी User ID और Password के माध्यम से प्रवेश पत्र सीधे डाउनलोड कर सकते हैं।'
      }
    ]
  },
  {
    id: 'ssc-chsl-tier-1-admit-card-exam-city-2026',
    title: 'SSC CHSL (10+2) Tier-1 Admit Card & Exam City 2026 – Exam From 30 Nov',
    titleHindi: 'SSC CHSL (10+2) टियर-1 एडमिट कार्ड व एग्जाम सिटी 2026: परीक्षा 30 नवंबर से 31 दिसंबर तक',
    slug: 'ssc-chsl-tier-1-admit-card-exam-city-2026',
    excerpt: 'कर्मचारी चयन आयोग (SSC) द्वारा संयुक्त उच्चतर माध्यमिक स्तर (CHSL 10+2) 2026 के 2,536 संभावित पदों की टियर-1 परीक्षा 30 नवंबर से 31 दिसंबर 2026 के बीच आयोजित की जा रही है। ssc.gov.in पर एग्जाम सिटी व एडमिट कार्ड देखें।',
    content: `कर्मचारी चयन आयोग (SSC) द्वारा लोअर डिवीजन क्लर्क (LDC), जूनियर सेक्रेटेरिएट असिस्टेंट (JSA) तथा डाटा एंट्री ऑपरेटर (DEO) के लगभग 2,536 संभावित पदों पर भर्ती हेतु टियर-1 कंप्यूटर आधारित परीक्षा (CBT) का आयोजन 30 नवंबर 2026 से 31 दिसंबर 2026 तक देशभर के परीक्षा केंद्रों पर किया जा रहा है।

अभ्यर्थी अपनी परीक्षा तिथि से लगभग 7 से 10 दिन पूर्व ssc.gov.in पर लॉगिन करके Exam City Intimation Slip तथा परीक्षा से 3–4 दिन पूर्व अपना Admit Card (प्रवेश पत्र) डाउनलोड कर सकते हैं।`,
    categoryId: 'admit-card',
    categoryName: 'Admit Card',
    postType: 'admit_card',
    organization: 'कर्मचारी चयन आयोग (SSC)',
    vacancy: '2,536 संभावित पद (LDC / JSA / DEO)',
    qualification: 'मान्यता प्राप्त बोर्ड से 12वीं कक्षा उत्तीर्ण (कुछ DEO पदों हेतु विज्ञान एवं गणित विषय)',
    salary: 'LDC/JSA: पे लेवल-2 (₹19,900 – ₹63,200/-) | DEO: पे लेवल-4 व 5 (₹25,500 – ₹92,300/-)',
    ageLimit: '18 से 27 वर्ष (आरक्षित वर्गों को नियमानुसार छूट)',
    applicationStartDate: 'परीक्षा शहर व प्रवेश पत्र पोर्टल सक्रिय',
    applicationLastDate: '31 दिसंबर 2026 (परीक्षा समाप्ति तिथि)',
    examDate: '30 नवंबर से 31 दिसंबर 2026',
    applicationFee: 'आवेदन प्रक्रिया पूर्ण',
    location: 'अखिल भारतीय (मध्य प्रदेश के भोपाल, इंदौर, ग्वालियर, जबलपुर, उज्जैन, सतना व सागर सहित)',
    selectionProcess: '1. टियर-1 कंप्यूटर आधारित परीक्षा (Qualifying)\n2. टियर-2 परीक्षा (कंप्यूटर आधारित + टाइपिंग/स्किल टेस्ट)\n3. दस्तावेज सत्यापन',
    examPattern: 'टियर-1 परीक्षा में 60 मिनट में 100 प्रश्न (200 अंक) पूछे जाएंगे:\n- English Language: 25 प्रश्न (50 अंक)\n- General Intelligence: 25 प्रश्न (50 अंक)\n- Quantitative Aptitude: 25 प्रश्न (50 अंक)\n- General Awareness: 25 प्रश्न (50 अंक)\nगलत उत्तर पर 0.50 अंक की नेगेटिव मार्किंग है।',
    syllabus: 'अंग्रेजी व्याकरण व शब्दावली, रीजनिंग, अंकगणित व एडवांस मैथ्स (त्रिकोणमिति, ज्यामिति, बीजगणित), समसामयिकी, इतिहास, भूगोल, संविधान एवं सामान्य विज्ञान।',
    documentsRequired: '1. SSC CHSL टियर-1 एडमिट कार्ड प्रिंटआउट\n2. मूल फोटो पहचान पत्र (जन्मतिथि एडमिट कार्ड से मेल खाती हो)\n3. 2 पासपोर्ट साइज फोटो',
    howToApply: '1. SSC की आधिकारिक वेबसाइट ssc.gov.in पर जाएं।\n2. Login बटन पर क्लिक कर अपना रजिस्ट्रेशन नंबर और पासवर्ड दर्ज करें।\n3. डैशबोर्ड में "Admission Certificate / Exam City Status" सेक्शन खोलें।\n4. Combined Higher Secondary (10+2) Level Examination 2026 चुनें और अपनी एग्जाम सिटी व एडमिट कार्ड डाउनलोड करें।',
    officialWebsite: 'https://ssc.gov.in',
    applyLink: 'https://ssc.gov.in',
    admitCardLink: 'https://ssc.gov.in',
    seoTitle: 'SSC CHSL Tier-1 Admit Card & Exam City 2026 – Exam Dates 30 Nov to 31 Dec',
    seoDescription: 'Check SSC CHSL 10+2 Tier-1 Exam City Intimation & Admit Card 2026 at ssc.gov.in. Tier-1 CBT exam scheduled from 30 November to 31 December 2026 for 2,536 posts.',
    focusKeyword: 'SSC CHSL Admit Card 2026',
    secondaryKeywords: 'SSC CHSL Exam City 2026, SSC CHSL Tier 1 Exam Date 2026, ssc.gov.in',
    status: 'published',
    featured: false,
    viewCount: 0,
    createdAt: '2026-11-20T07:30:00Z',
    updatedAt: '2026-11-20T07:30:00Z',
    publishedAt: '2026-11-20T07:30:00Z',
    faqs: [
      {
        question: 'SSC CHSL टियर-1 परीक्षा 2026 कब से कब तक होगी?',
        answer: 'SSC CHSL (10+2) 2026 टियर-1 कंप्यूटर आधारित परीक्षा 30 नवंबर 2026 से 31 दिसंबर 2026 तक विभिन्न पालियों में आयोजित की जाएगी।'
      },
      {
        question: 'SSC CHSL एडमिट कार्ड कब डाउनलोड होगा?',
        answer: 'परीक्षा शहर (Exam City) की जानकारी परीक्षा से लगभग 7–10 दिन पहले तथा फाइनल एडमिट कार्ड परीक्षा तिथि से 3–4 दिन पहले ssc.gov.in पर लॉगिन करने पर उपलब्ध होता है।'
      }
    ]
  },
  {
    id: 'mpesb-group-3-sub-engineer-exam-date-2027',
    title: 'MPESB Group-3 Sub-Engineer Exam Date 2026–27 Out – 1,715 Posts Schedule',
    titleHindi: 'MPESB ग्रुप-3 उपयंत्री (Sub-Engineer) परीक्षा तिथि घोषित: 1,715 पदों की परीक्षा 20 जनवरी 2027 से',
    slug: 'mpesb-group-3-sub-engineer-exam-date-2027',
    excerpt: 'मध्य प्रदेश कर्मचारी चयन मंडल (MPESB) द्वारा समूह-3 उपयंत्री, मानचित्रकार एवं समकक्ष 1,715 पदों की भर्ती परीक्षा 20 जनवरी 2027 से आयोजित की जाएगी। परीक्षा पैटर्न व एडमिट कार्ड अपडेट यहां देखें।',
    content: `मध्य प्रदेश कर्मचारी चयन मंडल (MPESB), भोपाल द्वारा समूह-3 के अंतर्गत उपयंत्री (Sub-Engineer), सहायक मानचित्रकार, टेक्नीशियन एवं समकक्ष 1,715 पदों के लिए आयोजित होने वाली संयुक्त भर्ती परीक्षा की तिथि 20 जनवरी 2027 निर्धारित की गई है।

जिन अभ्यर्थियों ने इस भर्ती के लिए सफलतापूर्वक ऑनलाइन आवेदन किया है, वे अपनी तैयारी तेज कर दें। प्रवेश पत्र (Admit Card) परीक्षा से लगभग 7 दिन पूर्व esb.mp.gov.in पर जारी किए जाएंगे।`,
    categoryId: 'mpesb',
    categoryName: 'MPESB (Vyapam)',
    postType: 'admit_card',
    organization: 'मध्य प्रदेश कर्मचारी चयन मंडल, भोपाल (MPESB)',
    vacancy: '1,715 पद (उपयंत्री, सहायक मानचित्रकार एवं तकनीकी पद)',
    qualification: 'संबंधित इंजीनियरिंग शाखा (Civil / Electrical / Mechanical) में डिप्लोमा या डिग्री / पदानुसार तकनीकी योग्यता',
    salary: 'मध्य प्रदेश शासन वेतन मैट्रिक्स लेवल-8 (₹32,800 – ₹1,03,600/- पदानुसार)',
    ageLimit: '18 से 40 वर्ष (आरक्षित वर्गों को नियमानुसार 5 वर्ष छूट)',
    applicationStartDate: 'परीक्षा कार्यक्रम घोषित',
    applicationLastDate: '20 जनवरी 2027 (परीक्षा प्रारंभ तिथि)',
    examDate: '20 जनवरी 2027 से प्रारंभ',
    applicationFee: 'आवेदन प्रक्रिया पूर्ण (प्रवेश पत्र परीक्षा से पूर्व जारी होंगे)',
    location: 'मध्य प्रदेश के विभिन्न ऑनलाइन परीक्षा केंद्र',
    selectionProcess: '1. ऑनलाइन लिखित परीक्षा (200 अंक)\n2. मेरिट सूची एवं विभाग आवंटन\n3. दस्तावेज सत्यापन (Document Verification)',
    examPattern: 'कुल 200 अंकों का एक प्रश्न पत्र (अवधि 3 घंटे, कोई नेगेटिव मार्किंग नहीं):\n- भाग-अ (100 अंक): सामान्य ज्ञान, सामान्य हिंदी, सामान्य अंग्रेजी, सामान्य गणित, तार्किक योग्यता, सामान्य विज्ञान एवं कंप्यूटर ज्ञान\n- भाग-ब (100 अंक): संबंधित इंजीनियरिंग ट्रेड (Civil / Electrical / Mechanical / Technical) विषय',
    syllabus: 'गैर-तकनीकी भाग में म.प्र. सामान्य ज्ञान, हिंदी, अंग्रेजी, गणित, रीजनिंग, विज्ञान व कंप्यूटर तथा तकनीकी भाग में संबंधित डिप्लोमा/डिग्री स्तरीय इंजीनियरिंग पाठ्यक्रम।',
    documentsRequired: '1. MPESB द्वारा जारी TAC / प्रवेश पत्र\n2. मूल आधार कार्ड (बायोमेट्रिक सत्यापन हेतु अनलॉक)\n3. पासपोर्ट साइज फोटो',
    howToApply: '1. परीक्षा से एक सप्ताह पूर्व आधिकारिक वेबसाइट esb.mp.gov.in पर जाएं।\n2. "Admit Card - Group-3 Sub-Engineer Combined Recruitment Test" लिंक पर क्लिक करें।\n3. अपना 13 अंकों का Application Number एवं जन्मतिथि दर्ज करें।\n4. एडमिट कार्ड डाउनलोड कर परीक्षा शहर व शिफ्ट का विवरण जांचें।',
    officialWebsite: 'https://esb.mp.gov.in',
    applyLink: 'https://esb.mp.gov.in',
    admitCardLink: 'https://esb.mp.gov.in',
    seoTitle: 'MPESB Group-3 Sub-Engineer Exam Date 2027 Out – 1715 Posts Admit Card & Pattern',
    seoDescription: 'MPESB Group-3 Sub-Engineer Recruitment exam for 1,715 posts will begin on 20 January 2027. Check exam schedule, 200-mark pattern, syllabus and admit card download process.',
    focusKeyword: 'MPESB Group 3 Sub Engineer Exam Date 2027',
    secondaryKeywords: 'MP Sub Engineer Exam Date, MPESB Group 3 Admit Card, esb.mp.gov.in',
    status: 'published',
    featured: false,
    viewCount: 0,
    createdAt: '2026-11-20T07:15:00Z',
    updatedAt: '2026-11-20T07:15:00Z',
    publishedAt: '2026-11-20T07:15:00Z',
    faqs: [
      {
        question: 'MPESB ग्रुप-3 उपयंत्री (Sub-Engineer) परीक्षा कब आयोजित होगी?',
        answer: 'MPESB द्वारा जारी परीक्षा कार्यक्रम के अनुसार समूह-3 उपयंत्री भर्ती परीक्षा 20 जनवरी 2027 से प्रारंभ होगी।'
      },
      {
        question: 'क्या MPESB उपयंत्री परीक्षा में नेगेटिव मार्किंग होती है?',
        answer: 'नहीं, MPESB ग्रुप-3 परीक्षा 200 अंकों की होती है और इसमें नकारात्मक अंकन (Negative Marking) का प्रावधान नहीं है।'
      }
    ]
  },

  // ==========================================
  // LATEST ANSWER KEY (NOVEMBER 2026)
  // ==========================================
  {
    id: 'mp-police-si-subedar-answer-key-2026',
    title: 'MP Police SI & Subedar Answer Key 2026 Out (MPESB) – 507 Posts Response Sheet',
    titleHindi: 'एमपी पुलिस SI व सूबेदार आंसर की 2026 जारी (507 पद): रिस्पॉन्स शीट व रिजल्ट अपडेट देखें',
    slug: 'mp-police-si-subedar-answer-key-2026',
    excerpt: 'मध्य प्रदेश कर्मचारी चयन मंडल (MPESB) ने 30 अक्टूबर से 05 नवंबर 2026 तक आयोजित एमपी पुलिस सूबेदार एवं उप-निरीक्षक (507 पद) परीक्षा की प्रारंभिक उत्तर कुंजी 10 नवंबर 2026 को जारी कर दी है। फाइनल आंसर की व रिजल्ट शीघ्र।',
    content: `मध्य प्रदेश कर्मचारी चयन मंडल (MPESB) द्वारा मध्य प्रदेश पुलिस विभाग में सूबेदार एवं उप-निरीक्षक (SI) के कुल 507 पदों हेतु आयोजित लिखित परीक्षा (30 अक्टूबर से 05 नवंबर 2026) की प्रारंभिक उत्तर कुंजी (Provisional Answer Key) एवं रिस्पॉन्स शीट 10 नवंबर 2026 को आधिकारिक पोर्टल esb.mp.gov.in पर जारी कर दी गई थी।

प्रश्नों पर ऑनलाइन आपत्ति दर्ज करने की प्रक्रिया 13 नवंबर 2026 को पूर्ण हो चुकी है। अब विषय विशेषज्ञों द्वारा प्राप्त आपत्तियों के निराकरण के उपरांत MPESB द्वारा फाइनल आंसर की और लिखित परीक्षा का परिणाम (Result) जारी किया जाएगा, जिसके बाद चयनित अभ्यर्थियों को शारीरिक दक्षता परीक्षा (PET/PST) के लिए बुलाया जाएगा।`,
    categoryId: 'mp-police',
    categoryName: 'MP Police',
    postType: 'answer_key',
    organization: 'मध्य प्रदेश कर्मचारी चयन मंडल, भोपाल (MPESB)',
    vacancy: '507 पद (सूबेदार एवं उप-निरीक्षक - जिला बल, विशेष सशस्त्र बल, तकनीकी)',
    qualification: 'किसी भी मान्यता प्राप्त विश्वविद्यालय से स्नातक डिग्री (तकनीकी पदों हेतु संबंधित विषय में स्नातक)',
    salary: '₹36,200 – ₹1,14,800/- (वेतनमान मैट्रिक्स लेवल-9)',
    ageLimit: '18 से 33 वर्ष (म.प्र. आरक्षित वर्गों हेतु नियमानुसार छूट)',
    applicationStartDate: '10 नवंबर 2026 (उत्तर कुंजी जारी)',
    applicationLastDate: '13 नवंबर 2026 (आपत्ति अवधि पूर्ण)',
    examDate: '30 अक्टूबर से 05 नवंबर 2026 (परीक्षा संपन्न)',
    applicationFee: 'प्रति प्रश्न आपत्ति शुल्क ₹50/- (आपत्ति विंडो समाप्त)',
    location: 'मध्य प्रदेश (Madhya Pradesh)',
    selectionProcess: '1. लिखित परीक्षा (संपन्न)\n2. फाइनल आंसर की एवं परिणाम (प्रतीक्षित)\n3. शारीरिक प्रवीणता परीक्षा (PET/PST)\n4. साक्षात्कार / दस्तावेज सत्यापन एवं मेडिकल',
    examPattern: 'प्रारंभिक लिखित परीक्षा संपन्न हो चुकी है। अब अगले चरण में कट-ऑफ के आधार पर शॉर्टलिस्ट किए गए उम्मीदवारों की शारीरिक दक्षता परीक्षा (800 मीटर दौड़, लंबी कूद व गोला फेंक) आयोजित की जाएगी।',
    syllabus: 'सामान्य ज्ञान, म.प्र. जीके, तार्किक ज्ञान, सामान्य हिंदी, अंग्रेजी, गणित, विज्ञान एवं तकनीकी पदों हेतु संबंधित विषय।',
    documentsRequired: '1. रोल नंबर (Roll Number)\n2. प्रवेश पत्र पर अंकित TAC कोड\n3. रिजल्ट के उपरांत शारीरिक परीक्षा हेतु सभी मूल दस्तावेज',
    howToApply: '1. MPESB की आधिकारिक वेबसाइट esb.mp.gov.in पर जाएं।\n2. होमपेज पर "Online Question/Answer Objection - Police Subedar & Sub-Inspector Recruitment Test 2026" लिंक चुनें।\n3. अपना Roll Number और TAC Code दर्ज कर लॉगिन करें।\n4. अपनी रिस्पॉन्स शीट देखें और फाइनल रिजल्ट व कट-ऑफ अपडेट के लिए आधिकारिक पोर्टल पर नजर रखें।',
    officialWebsite: 'https://esb.mp.gov.in',
    applyLink: 'https://esb.mp.gov.in',
    answerKeyLink: 'https://esb.mp.gov.in',
    seoTitle: 'MP Police SI & Subedar Answer Key 2026 Out – 507 Posts Response Sheet & Result Update',
    seoDescription: 'MPESB MP Police SI & Subedar (507 Posts) Provisional Answer Key released on 10 Nov 2026 for exams held 30 Oct to 05 Nov 2026. Check response sheet and result update at esb.mp.gov.in.',
    focusKeyword: 'MP Police SI Answer Key 2026',
    secondaryKeywords: 'MP Police Subedar Answer Key 2026, MPESB SI Result 2026, esb.mp.gov.in',
    status: 'published',
    featured: false,
    viewCount: 0,
    createdAt: '2026-11-20T07:00:00Z',
    updatedAt: '2026-11-20T07:00:00Z',
    publishedAt: '2026-11-20T07:00:00Z',
    faqs: [
      {
        question: 'MP Police SI और सूबेदार 2026 की उत्तर कुंजी कब जारी हुई?',
        answer: '30 अक्टूबर से 05 नवंबर 2026 के बीच आयोजित परीक्षा की प्रारंभिक उत्तर कुंजी 10 नवंबर 2026 को जारी की गई थी और 13 नवंबर 2026 तक आपत्तियां ली गई थीं।'
      },
      {
        question: 'MP Police SI 2026 का फाइनल रिजल्ट कब तक आएगा?',
        answer: 'आपत्तियों के निराकरण के बाद MPESB द्वारा आधिकारिक वेबसाइट esb.mp.gov.in पर फाइनल आंसर की और लिखित परीक्षा का परिणाम जारी किया जाएगा।'
      }
    ]
  }
];

export const INITIAL_IMPORTANT_LINKS: ImportantLink[] = [
  {
    id: 'link-1',
    title: 'MPPSC Official Portal',
    titleHindi: 'मध्य प्रदेश लोक सेवा आयोग (MPPSC) आधिकारिक पोर्टल',
    url: 'https://mppsc.mp.gov.in',
    buttonLabel: 'पोर्टल पर जाएं',
    category: 'mppsc',
    active: true
  },
  {
    id: 'link-2',
    title: 'MPESB (व्यापम) Official Website',
    titleHindi: 'कर्मचारी चयन मंडल (MPESB व्यापम) मुख्य वेबसाइट',
    url: 'https://esb.mp.gov.in',
    buttonLabel: 'ESB पोर्टल खोलें',
    category: 'mpesb',
    active: true
  },
  {
    id: 'link-3',
    title: 'MP Online Citizen Portal',
    titleHindi: 'एमपी ऑनलाइन नागरिक सेवा पोर्टल (फॉर्म भरने हेतु)',
    url: 'https://www.mponline.gov.in',
    buttonLabel: 'MPOnline जाएं',
    category: 'mp-govt-jobs',
    active: true
  },
  {
    id: 'link-4',
    title: 'MP Rojgar Panjiyan Portal',
    titleHindi: 'एमपी रोजगार पंजीयन पोर्टल (सक्रिय पंजीयन आवश्यक)',
    url: 'https://mprojgar.gov.in',
    buttonLabel: 'रोजगार पंजीयन करें',
    category: 'mp-govt-jobs',
    active: true
  },
  {
    id: 'link-5',
    title: 'Madhya Pradesh High Court Recruitment',
    titleHindi: 'मध्य प्रदेश उच्च न्यायालय जबलपुर भर्ती प्रभाग',
    url: 'https://mphc.gov.in/recruitment',
    buttonLabel: 'हाईकोर्ट पोर्टल',
    category: 'mp-govt-jobs',
    active: true
  },
  {
    id: 'link-6',
    title: 'MP Samagra Samajik Suraksha Mission',
    titleHindi: 'समग्र सामाजिक सुरक्षा मिशन (समग्र आईडी ई-केवाईसी)',
    url: 'https://samagra.gov.in',
    buttonLabel: 'समग्र पोर्टल',
    category: 'govt-schemes',
    active: true
  }
];

export const INITIAL_AD_SLOTS: AdSlotConfig[] = [
  {
    id: 'header_ad',
    slotKey: 'header_ad',
    label: 'Header Ad (728x90 / Responsive Top Banner)',
    enabled: true,
    format: 'banner',
    minHeight: 90
  },
  {
    id: 'top_content_ad',
    slotKey: 'top_content_ad',
    label: 'Top Content Ad (Above Main Sections)',
    enabled: true,
    format: 'responsive',
    minHeight: 100
  },
  {
    id: 'article_before',
    slotKey: 'article_before',
    label: 'Article Before Content (Job Detail Top)',
    enabled: true,
    format: 'rectangle',
    minHeight: 120
  },
  {
    id: 'article_middle',
    slotKey: 'article_middle',
    label: 'Article Middle (Inside Exam Pattern/Dates)',
    enabled: true,
    format: 'responsive',
    minHeight: 120
  },
  {
    id: 'article_after',
    slotKey: 'article_after',
    label: 'Article After Content (Above Links/FAQs)',
    enabled: true,
    format: 'responsive',
    minHeight: 100
  },
  {
    id: 'sidebar_ad',
    slotKey: 'sidebar_ad',
    label: 'Sidebar Ad (Desktop Right Column)',
    enabled: true,
    format: 'rectangle',
    minHeight: 250
  },
  {
    id: 'between_posts',
    slotKey: 'between_posts',
    label: 'Between Posts (Job Listing Feed)',
    enabled: true,
    format: 'banner',
    minHeight: 90
  },
  {
    id: 'footer_ad',
    slotKey: 'footer_ad',
    label: 'Footer Ad (Above Site Footer)',
    enabled: true,
    format: 'banner',
    minHeight: 90
  },
  {
    id: 'mobile_sticky_ad',
    slotKey: 'mobile_sticky_ad',
    label: 'Mobile Sticky Ad (320x50 Bottom Floating)',
    enabled: false,
    format: 'sticky',
    minHeight: 50
  }
];

export const INITIAL_SITE_SETTINGS: SiteSettings = {
  siteName: 'MP Exam Update',
  siteTagline: 'मध्य प्रदेश सरकारी नौकरी, एडमिट कार्ड व परीक्षा पोर्टल 2026',
  description: 'मध्य प्रदेश की समस्त सरकारी भर्तियां जैसे MPPSC, MPESB (व्यापम), एमपी पुलिस, पटवारी, शिक्षक भर्ती, एडमिट कार्ड, रिजल्ट और आंसर की की सबसे तेज और सटीक जानकारी।',
  contactEmail: 'contact@mpexamupdates.in',
  telegramLink: 'https://t.me/mpexamupdate_official',
  whatsappLink: 'https://whatsapp.com/channel/0029Vb99hA4LNSZz2y8ODd3I',
  youtubeLink: 'https://youtube.com/@mpexamupdate',
  facebookLink: '',
  socialLinks: {
    telegram: 'https://t.me/mpexamupdate_official',
    whatsapp: 'https://whatsapp.com/channel/0029Vb99hA4LNSZz2y8ODd3I',
    youtube: 'https://youtube.com/@mpexamupdate',
    facebook: ''
  },
  googleAnalyticsId: 'G-P5KNLHEMJS',
  adSensePublisherId: '',
  searchConsoleCode: '',
  announcement: {
    text: 'UPSC NDA & NA (I) Examination 2027 (394 पद, अंतिम तिथि 22 Dec 2026) | UPSC CDS (I) Examination 2027 (451 पद, अंतिम तिथि 22 Dec 2026) | RRB NTPC Graduate CBT-1 Exam Date 2026 (परीक्षा 23–31 Dec 2026)',
    link: '/job/upsc-nda-na-examination-i-2027',
    enabled: true,
    items: [
      {
        text: 'UPSC NDA & NA (I) Examination 2027 — 394 पद, अंतिम तिथि 22 Dec 2026',
        link: '/job/upsc-nda-na-examination-i-2027',
      },
      {
        text: 'UPSC CDS (I) Examination 2027 — 451 पद, अंतिम तिथि 22 Dec 2026',
        link: '/job/upsc-cds-examination-i-2027',
      },
      {
        text: 'RRB NTPC Graduate CBT-1 Exam Date 2026 — परीक्षा 23–31 Dec 2026',
        link: '/job/rrb-ntpc-graduate-cbt-1-exam-date-2026',
      },
    ],
  }
};
