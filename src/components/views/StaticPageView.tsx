import React from 'react';
import { Breadcrumbs } from '../common/Breadcrumbs';
import { SEOHead } from '../common/SEOHead';
import { SiteSettings } from '../../types';
import { openCookiePreferences } from '../../utils/analytics';
import { DEFAULT_BASE_URL } from '../../utils/sitemapGenerator';
import { ShieldCheck, Mail, Send, MessageCircle, Phone, AlertTriangle, FileText, Sparkles, Building } from 'lucide-react';

interface Props {
  pageType: 'about' | 'contact' | 'privacy-policy' | 'terms' | 'terms-and-conditions' | 'disclaimer' | 'advertisement';
  settings: SiteSettings;
  onNavigate: (route: string) => void;
}

export const StaticPageView: React.FC<Props> = ({ pageType, settings, onNavigate }) => {
  const telegramUrl = settings.socialLinks?.telegram || settings.telegramLink;
  const whatsappUrl = settings.socialLinks?.whatsapp || settings.whatsappLink;
  const youtubeUrl = settings.socialLinks?.youtube || settings.youtubeLink;
  const facebookUrl = settings.socialLinks?.facebook || settings.facebookLink;

  const pageData = {
    about: {
      title: 'हमारे बारे में (About Us)',
      subtitle: 'मध्य प्रदेश के युवाओं के लिए सबसे तेज़ एवं प्रामाणिक परीक्षा सूचना मंच',
      content: (
        <div className="space-y-5 text-slate-800 text-sm leading-relaxed">
          <p>
            <strong>MP Exam Update (mpexamupdates.in)</strong> मध्य प्रदेश के छात्रों और प्रतियोगी परीक्षाओं की तैयारी कर रहे अभ्यर्थियों के लिए बनाया गया एक स्वतंत्र, विश्वसनीय और समर्पित शैक्षणिक एवं रोजगार सूचना पोर्टल है। हमारा उद्देश्य राज्य और केंद्र सरकार की सरकारी नौकरियों, भर्ती अधिसूचनाओं, प्रवेश पत्र (Admit Card), परीक्षा परिणाम (Result), उत्तर कुंजी (Answer Key) तथा नवीनतम परीक्षा कार्यक्रम की सटीक जानकारी सरल हिंदी में उपलब्ध कराना है।
          </p>

          <div className="space-y-2">
            <h3 className="text-base font-bold text-slate-900">हमारा उद्देश्य एवं दृष्टि (Our Mission)</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
              <li>मध्य प्रदेश के ग्रामीण एवं शहरी क्षेत्रों के अभ्यर्थियों तक आधिकारिक रोजगार अधिसूचनाएं बिना किसी विलंब के पहुँचाना।</li>
              <li>अभ्यर्थियों को भ्रामक व अपुष्ट खबरों से बचाना और केवल आधिकारिक पोर्टल व विभागीय राजपत्र से सत्यापित जानकारी प्रकाशित करना।</li>
              <li>अंग्रेजी या जटिल प्रशासनिक भाषा में जारी नियमपुस्तिकाओं (Rulebooks) की पात्रता, आयु सीमा, शुल्क और चयन प्रक्रिया को आसान हिंदी में समझाना।</li>
              <li>हर भर्ती पेज पर सीधा आधिकारिक आवेदन लिंक, विभाग की वेबसाइट और महत्वपूर्ण तिथियां एक ही स्थान पर उपलब्ध कराना।</li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-bold text-slate-900">हम किन प्रमुख आयोगों और भर्तियों को कवर करते हैं?</h3>
            <p className="text-slate-700">
              MP Exam Update पर मुख्य रूप से मध्य प्रदेश लोक सेवा आयोग (MPPSC इंदौर), मध्य प्रदेश कर्मचारी चयन मंडल (MPESB / व्यापम भोपाल), मध्य प्रदेश उच्च न्यायालय (MPHC जबलपुर), राष्ट्रीय स्वास्थ्य मिशन मध्य प्रदेश (NHM MP), मध्य प्रदेश मेट्रो रेल (MPMRCL), पुलिस विभाग, स्कूल शिक्षा विभाग (TET), राजस्व व पंचायत विभाग तथा मध्य प्रदेश के अभ्यर्थियों के लिए महत्वपूर्ण केंद्रीय भर्तियों जैसे रेलवे भर्ती बोर्ड (RRB) और कर्मचारी चयन आयोग (SSC) की नियमित अपडेट प्रकाशित की जाती हैं।
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-bold text-slate-900">हमारी संपादकीय एवं सत्यापन प्रक्रिया (Editorial Verification)</h3>
            <ol className="list-decimal pl-5 space-y-1.5 text-slate-700">
              <li><strong>आधिकारिक स्रोत की जांच:</strong> किसी भी भर्ती को प्रकाशित करने से पहले संबंधित आयोग की आधिकारिक वेबसाइट (जैसे esb.mp.gov.in, mppsc.mp.gov.in, mponline.gov.in, mphc.gov.in, ssc.gov.in, rrbapply.gov.in) पर जारी मूल विज्ञापन की पुष्टि की जाती है।</li>
              <li><strong>तिथि व पात्रता का मिलान:</strong> आवेदन प्रारंभ तिथि, अंतिम तिथि, आयु गणना तिथि, शैक्षणिक योग्यता और शुल्क विवरण का नियमपुस्तिका से मिलान किया जाता है।</li>
              <li><strong>समयबद्ध अपडेट व सुधार:</strong> परीक्षा तिथि बदलने, एडमिट कार्ड जारी होने या उत्तर कुंजी आने पर संबंधित जानकारी को अद्यतन किया जाता है।</li>
            </ol>
          </div>

          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-xs sm:text-sm text-amber-950">
            <strong>पारदर्शिता एवं स्वतंत्रता:</strong> MP Exam Update (mpexamupdates.in) किसी भी सरकारी विभाग, मंत्रालय या भर्ती बोर्ड का आधिकारिक पोर्टल नहीं है। हम न तो किसी भर्ती के आवेदन स्वीकार करते हैं और न ही किसी प्रकार का शुल्क लेते हैं। किसी भी त्रुटि की सूचना देने या सुझाव के लिए आप हमारे{' '}
            <button type="button" onClick={() => onNavigate('contact')} className="text-blue-700 font-bold underline cursor-pointer">
              संपर्क पृष्ठ (Contact Us)
            </button>{' '}
            पर संदेश भेज सकते हैं।
          </div>
        </div>
      )
    },
    contact: {
      title: 'संपर्क करें (Contact Us)',
      subtitle: 'किसी भी प्रश्न, सुझाव अथवा सहायता के लिए हमसे सीधे संपर्क करें',
      content: (
        <div className="space-y-5 text-slate-800 text-sm leading-relaxed">
          <p>
            यदि आपके पास MP Exam Update पोर्टल के संबंध में कोई सुझाव, प्रश्न, या प्रतिक्रिया है, तो आप नीचे दिए गए माध्यमों से हमारी सहायता टीम से संपर्क कर सकते हैं:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
              <Mail className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
              <div>
                <strong className="block text-slate-900 font-bold">आधिकारिक ई-मेल</strong>
                <a href={`mailto:${settings.contactEmail}`} className="text-blue-700 hover:underline text-xs sm:text-sm break-all">
                  {settings.contactEmail}
                </a>
                <p className="text-xs text-slate-500 mt-0.5">24 से 48 घंटे के भीतर प्रत्युत्तर दिया जाता है</p>
              </div>
            </div>

            {telegramUrl && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                <Send className="w-5 h-5 text-sky-600 mt-0.5 shrink-0" />
                <div>
                  <strong className="block text-slate-900 font-bold">टेलीग्राम हेल्पलाइन</strong>
                  <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="text-sky-600 hover:underline text-xs sm:text-sm">
                    टेलीग्राम चैनल से जुड़ें
                  </a>
                  <p className="text-xs text-slate-500 mt-0.5">ताज़ा अलर्ट व चर्चा के लिए जुड़े</p>
                </div>
              </div>
            )}

            {whatsappUrl && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                <MessageCircle className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <strong className="block text-slate-900 font-bold">व्हाट्सएप चैनल</strong>
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:underline text-xs sm:text-sm">
                    व्हाट्सएप चैनल से जुड़ें
                  </a>
                  <p className="text-xs text-slate-500 mt-0.5">परीक्षा एवं परिणाम सूचनाएं</p>
                </div>
              </div>
            )}

            {settings.contactPhone && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3">
                <Phone className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <strong className="block text-slate-900 font-bold">हेल्पलाइन नंबर</strong>
                  <a href={`tel:${settings.contactPhone}`} className="text-amber-700 hover:underline text-xs sm:text-sm">
                    {settings.contactPhone}
                  </a>
                  <p className="text-xs text-slate-500 mt-0.5">सोमवार से शनिवार: 10 AM - 5 PM</p>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50">
            <h4 className="font-bold text-slate-900 mb-1">कृपया ध्यान दें:</h4>
            <p className="text-xs text-slate-600">
              हम किसी भी सरकारी भर्ती के लिए आवेदन स्वीकार नहीं करते और न ही हम कोई सरकारी आयोग हैं। कृपया अपना एडमिट कार्ड डाउनलोड करने या फॉर्म भरने हेतु संबंधित आधिकारिक वेबसाइट (जैसे MPOnline, MPPSC) का ही उपयोग करें।
            </p>
          </div>
        </div>
      )
    },
    'privacy-policy': {
      title: 'गोपनीयता नीति (Privacy Policy)',
      subtitle: 'आपकी निजता, कुकीज़ और डेटा सुरक्षा के प्रति हमारी प्रतिबद्धता',
      content: (
        <div className="space-y-4 text-slate-800 text-sm leading-relaxed">
          <p>
            <strong>MP Exam Update (mpexamupdates.in)</strong> पर हम अपने पाठकों की गोपनीयता का अत्यधिक सम्मान करते हैं। यह नीति स्पष्ट करती है कि जब आप हमारी वेबसाइट पर आते हैं, तो कौन सी गैर-व्यक्तिगत जानकारी एकत्र की जा सकती है और उसका उपयोग कैसे किया जाता है।
          </p>

          <h4 className="font-bold text-slate-900">1. Google Analytics 4 (GA4) एवं वेबसाइट एनालिटिक्स</h4>
          <p className="text-xs sm:text-sm text-slate-700">
            हम अपनी वेबसाइट के प्रदर्शन को समझने, लोकप्रिय सरकारी भर्तियों व परीक्षा श्रेणियों की पहचान करने और उपयोगकर्ता अनुभव को बेहतर बनाने के लिए <strong>Google Analytics 4 (GA4)</strong> का उपयोग करते हैं। GA4 प्रथम-पक्ष कुकीज़ (जैसे <code className="bg-slate-100 px-1 py-0.5 rounded text-xs">_ga</code>) के माध्यम से निम्नलिखित अनाम एवं समेकित (aggregated) जानकारी एकत्र कर सकता है:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700">
            <li>देखे गए सार्वजनिक पृष्ठ (Page views), श्रेणी ब्राउज़िंग और साइट पर बिताया गया समय।</li>
            <li>वेबसाइट पर किए गए सामान्य इंटरैक्शन जैसे भर्ती विवरण देखना, ऑनलाइन आवेदन/आधिकारिक नोटिफिकेशन लिंक क्लिक, पीडीएफ डाउनलोड, साइट खोज, शेयर और बुकमार्क एक्शन।</li>
            <li>डिवाइस का प्रकार, ब्राउज़र, स्क्रीन रिज़ॉल्यूशन और सामान्य भौगोलिक क्षेत्र (अनुमानित शहर/राज्य स्तर, बिना सटीक व्यक्तिगत पहचान के)।</li>
          </ul>
          <p className="text-xs sm:text-sm text-slate-700">
            <strong>व्यक्तिगत जानकारी (PII) सुरक्षा:</strong> हम कभी भी आपका नाम, ईमेल पता, मोबाइल नंबर, आधार संख्या, रोल नंबर या किसी भी प्रकार की संवेदनशील व्यक्तिगत पहचान योग्य जानकारी (PII) Google Analytics को नहीं भेजते। एडमिन एवं ऑथेंटिकेशन पृष्ठों को एनालिटिक्स ट्रैकिंग से पूर्णतः बाहर रखा गया है।
          </p>

          <h4 className="font-bold text-slate-900">2. कुकी सहमति एवं ऑप्ट-आउट विकल्प (Cookie Consent &amp; Opt-Out)</h4>
          <p className="text-xs sm:text-sm text-slate-700">
            हम <strong>Google Consent Mode v2</strong> का पालन करते हैं। आप किसी भी समय नीचे दिए गए बटन पर क्लिक करके अपनी कुकी प्राथमिकता बदल सकते हैं या एनालिटिक्स ट्रैकिंग को बंद (Decline) कर सकते हैं। अस्वीकार करने पर हमारी वेबसाइट Google Analytics ट्रैकिंग को अक्षम कर देती है और मौजूदा एनालिटिक्स कुकीज़ हटा देती है।
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => openCookiePreferences()}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-2xs"
            >
              कुकी एवं एनालिटिक्स सेटिंग्स बदलें (Manage Cookie Preferences)
            </button>
            <a
              href="https://tools.google.com/dlpage/gaoptout"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Google Analytics Opt-out Browser Add-on ↗
            </a>
          </div>
          <p className="text-xs text-slate-600">
            Google डेटा का उपयोग कैसे करता है, इसके विस्तृत विवरण के लिए{' '}
            <a
              href="https://policies.google.com/technologies/partner-sites"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-700 hover:underline font-medium"
            >
              Google Partner Sites Privacy Policy
            </a>{' '}
            देखें।
          </p>

          <h4 className="font-bold text-slate-900">3. कुकीज़ एवं गूगल एडसेंस (Google AdSense)</h4>
          <p className="text-xs sm:text-sm text-slate-700">
            तृतीय-पक्ष विक्रेता, जिसमें Google शामिल है, हमारी वेबसाइट पर आपके पिछले विज़िट के आधार पर विज्ञापन प्रदर्शित करने के लिए कुकीज़ (DoubleClick DART Cookie) का उपयोग कर सकते हैं। पाठक{' '}
            <a
              href="https://adssettings.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-700 hover:underline font-medium"
            >
              Google Ad Settings
            </a>{' '}
            पर जाकर व्यक्तिगत विज्ञापनों से बाहर निकल सकते हैं।
          </p>

          <h4 className="font-bold text-slate-900">4. स्थानीय स्टोरेज (Local Storage) एवं व्यक्तिगत डेटा सुरक्षा</h4>
          <p className="text-xs sm:text-sm text-slate-700">
            आपकी सुरक्षित की गई नौकरियां (Bookmarks), हाल की खोजें और कुकी प्राथमिकताएं केवल आपके अपने ब्राउज़र के Local Storage में सुरक्षित रहती हैं। हम सामान्य पाठकों से कोई व्यक्तिगत पहचान योग्य जानकारी (जैसे आधार संख्या, बैंक विवरण अथवा पासवर्ड) कभी नहीं मांगते। किसी भी गोपनीयता संबंधी प्रश्न के लिए{' '}
            <a href={`mailto:${settings.contactEmail}`} className="text-blue-700 font-semibold hover:underline">
              {settings.contactEmail}
            </a>{' '}
            पर संपर्क करें।
          </p>
        </div>
      )
    },
    terms: {
      title: 'नियम व शर्तें (Terms & Conditions)',
      subtitle: 'MP Exam Update के उपयोग, जानकारी की सीमा और नीतियों से जुड़ी शर्तें',
      content: (
        <div className="space-y-5 text-slate-800 text-sm leading-relaxed">
          <p>
            <strong>MP Exam Update (mpexamupdates.in)</strong> का उपयोग करके आप नीचे दी गई शर्तों को स्वीकार करते हैं। यदि आप इन शर्तों से सहमत नहीं हैं, तो कृपया इस वेबसाइट का उपयोग न करें। ये शर्तें वेबसाइट पर उपलब्ध सभी पेज, भर्ती अपडेट्स, परीक्षा कैलेंडर और अध्ययन सामग्री पर लागू होती हैं।
          </p>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">1. वेबसाइट का उपयोग</h2>
            <p className="text-xs sm:text-sm text-slate-700">
              यह पोर्टल मध्य प्रदेश और देश की विभिन्न प्रतियोगी परीक्षाओं की तैयारी करने वाले अभ्यर्थियों के लिए सामान्य सूचना के उद्देश्य से संचालित किया जाता है। आप इस वेबसाइट का उपयोग केवल वैध और व्यक्तिगत अध्ययन या जानकारी प्राप्त करने के लिए कर सकते हैं। वेबसाइट की सामग्री को बिना लिखित अनुमति के कॉपी, पुनः प्रकाशित, स्वचालित रूप से स्क्रैप या व्यावसायिक रूप से बेचना वर्जित है। किसी भी प्रकार का स्पैम, भ्रामक गतिविधि या वेबसाइट की तकनीकी कार्यप्रणाली को बाधित करने का प्रयास स्वीकार्य नहीं है।
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">2. जानकारी की सीमा (आधिकारिक नोटिफिकेशन ही अंतिम सत्य)</h2>
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm font-semibold">
              आवेदन करने, शुल्क जमा करने या परीक्षा में शामिल होने से पहले संबंधित आयोग/विभाग की आधिकारिक वेबसाइट और मूल अधिसूचना (Official Notification) की पुष्टि करना पूरी तरह आवश्यक है।
            </div>
            <p className="text-xs sm:text-sm text-slate-700">
              हम हर भर्ती, प्रवेश पत्र, परीक्षा परिणाम, उत्तर कुंजी और परीक्षा तिथि को सटीक एवं समय पर प्रस्तुत करने का पूरा प्रयास करते हैं। फिर भी किसी मुद्रण त्रुटि, अचानक हुए विभागीय बदलाव या अपूर्ण जानकारी के कारण यदि कोई अंतर पाया जाता है, तो संबंधित सरकारी विभाग या परीक्षा मंडल का आधिकारिक नोटिफिकेशन ही अंतिम और मान्य माना जाएगा। MP Exam Update किसी भी सरकारी संस्था का प्रतिनिधि नहीं है और न ही किसी चयन की गारंटी देता है।
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">3. पिछले वर्ष के पेपर (PYQ) और तृतीय-पक्ष लिंक की ज़िम्मेदारी</h2>
            <p className="text-xs sm:text-sm text-slate-700">
              वेबसाइट पर साझा किए गए पिछले वर्ष के प्रश्न पत्र (PYQ), सिलेबस संदर्भ, परीक्षा पैटर्न और अभ्यास संसाधन केवल विद्यार्थियों की सहायता व मार्गदर्शन के लिए हैं। कई पोस्ट में आधिकारिक पोर्टल, डाउनलोड पीडीएफ या अन्य उपयोगी तृतीय-पक्ष वेबसाइटों के बाहरी लिंक दिए जाते हैं। इन बाहरी वेबसाइटों की उपलब्धता, सामग्री, गोपनीयता नीति, सुरक्षा या किसी तकनीकी बदलाव पर हमारा कोई नियंत्रण नहीं है। किसी भी बाहरी लिंक पर जाने या कोई फ़ाइल डाउनलोड करने का निर्णय उपयोगकर्ता अपने विवेक और ज़िम्मेदारी पर लेता है।
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">4. बदलाव का अधिकार</h2>
            <p className="text-xs sm:text-sm text-slate-700">
              MP Exam Update को समय-समय पर इन नियमों व शर्तों, वेबसाइट की किसी भी सेवा, सामग्री या नीति में बिना पूर्व सूचना के संशोधन, अद्यतन या बदलाव करने का पूरा अधिकार सुरक्षित है। संशोधित शर्तें इसी पेज पर प्रकाशित होने के साथ ही प्रभावी मानी जाएंगी। इसलिए उपयोगकर्ताओं को सलाह दी जाती है कि वे समय-समय पर इस पेज को देखते रहें।
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">5. संपर्क एवं सामग्री संशोधन अनुरोध</h2>
            <p className="text-xs sm:text-sm text-slate-700">
              यदि आपको इन शर्तों के संबंध में कोई प्रश्न हो या किसी पोस्ट में सुधार अथवा अधिकार-धारक होने के नाते सामग्री हटाने का अनुरोध करना हो, तो कृपया हमारे{' '}
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="text-blue-700 font-bold underline cursor-pointer"
              >
                संपर्क पृष्ठ
              </button>{' '}
              या <strong>{settings.contactEmail}</strong> पर ईमेल करें।
            </p>
            <p className="text-[11px] text-slate-500 pt-1">
              अंतिम अद्यतन: दिसंबर 2026
            </p>
          </section>
        </div>
      )
    },
    'terms-and-conditions': {
      title: 'नियम एवं शर्तें (Terms and Conditions)',
      subtitle: 'वेबसाइट उपयोग की वैधानिक शर्तें एवं नियम',
      content: (
        <div className="space-y-4 text-slate-800 text-sm leading-relaxed">
          <p>
            इस वेबसाइट का उपयोग करके आप निम्नलिखित नियमों एवं शर्तों से पूरी तरह सहमत होते हैं:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-700 text-xs sm:text-sm">
            <li>MP Exam Update पर प्रकाशित सामग्री केवल सूचनात्मक एवं सामान्य मार्गदर्शन के उद्देश्य से है।</li>
            <li>हम सभी सूचनाओं की प्रामाणिकता सुनिश्चित करने का हर संभव प्रयास करते हैं, परंतु किसी भी त्रुटि या विसंगति के लिए संबंधित विभाग का आधिकारिक गजट/नोटिफिकेशन ही अंतिम रूप से मान्य होगा।</li>
            <li>हमारी वेबसाइट से किसी भी सामग्री को व्यावसायिक लाभ हेतु अनधिकृत रूप से कॉपी या स्क्रैप करना कानूनी अपराध है।</li>
            <li>वेबसाइट पर दिए गए बाहरी लिंक तीसरे पक्ष के हैं; उन पर उपलब्ध सामग्री या सुरक्षा के लिए MP Exam Update उत्तरदायी नहीं है।</li>
          </ul>
          <h4 className="font-bold text-slate-900 pt-2">कॉपीराइट एवं सामग्री हटाने का अनुरोध (Copyright / DMCA Policy)</h4>
          <p className="text-xs sm:text-sm text-slate-700">
            MP Exam Update बौद्धिक संपदा अधिकारों का पूर्ण सम्मान करता है। यदि किसी प्रकाशक, आयोग या अधिकार धारक को लगता है कि इस पोर्टल पर प्रकाशित किसी लिंक, सारांश या संदर्भ से उनके कॉपीराइट का उल्लंघन हुआ है, तो कृपया{' '}
            <button type="button" onClick={() => onNavigate('contact')} className="text-blue-700 font-bold underline cursor-pointer">
              संपर्क पृष्ठ
            </button>{' '}
            अथवा <strong>{settings.contactEmail}</strong> पर संबंधित URL और स्वामित्व विवरण भेजें। सत्यापन के पश्चात सामग्री को शीघ्र संशोधित या हटा दिया जाएगा।
          </p>
        </div>
      )
    },
    disclaimer: {
      title: 'अस्वीकरण (Legal Disclaimer)',
      subtitle: 'महत्वपूर्ण वैधानिक सूचना एवं स्पष्टीकरण',
      content: (
        <div className="space-y-4 text-slate-800 text-sm leading-relaxed">
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-bold flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p>
              "यह जानकारी केवल सामान्य सूचना के उद्देश्य से दी गई है। आवेदन करने से पहले संबंधित विभाग की आधिकारिक वेबसाइट और आधिकारिक नोटिफिकेशन अवश्य देखें।"
            </p>
          </div>
          <p>
            mpexamupdates.in मध्य प्रदेश शासन, भारत सरकार, मध्य प्रदेश लोक सेवा आयोग (MPPSC), मध्य प्रदेश कर्मचारी चयन मंडल (MPESB) या किसी भी अन्य सरकारी निकाय से प्रत्यक्ष अथवा अप्रत्यक्ष रूप से संबद्ध नहीं है।
          </p>
          <p>
            हम किसी भी सरकारी सेवा में चयन कराने का दावा नहीं करते और न ही ऐसी किसी गतिविधि में लिप्त हैं। अभ्यर्थियों को दृढ़ता से सलाह दी जाती है कि वे अंतिम तिथि, पात्रता, शुल्क एवं रिक्तियों की संख्या की पुष्टि सदैव मूल विज्ञापन से करें।
          </p>
        </div>
      )
    },
    advertisement: {
      title: 'विज्ञापन नीति (Advertisement Policy)',
      subtitle: 'पारदर्शी एवं पाठक-हितैषी विज्ञापन नीति',
      content: (
        <div className="space-y-4 text-slate-800 text-sm leading-relaxed">
          <p>
            MP Exam Update पोर्टल के सुचारू संचालन और निरंतर सर्वर लागत को वहन करने के लिए हम स्वच्छ, सुरक्षित एवं प्रासंगिक विज्ञापन (जैसे Google AdSense एवं शैक्षणिक प्रायोजन) प्रदर्शित करते हैं।
          </p>
          <h4 className="font-bold text-slate-900">हमारी विज्ञापन प्रतिबद्धता:</h4>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-700 text-xs sm:text-sm">
            <li>हम किसी भी भ्रामक, अश्लील, सट्टेबाजी या छात्रों के हित के विरुद्ध विज्ञापनों को स्वीकार नहीं करते।</li>
            <li>सभी विज्ञापन स्थानों को स्पष्ट रूप से 'Advertisement' अथवा 'विज्ञापन' के रूप में चिह्नित किया गया है।</li>
            <li>विज्ञापन कभी भी वास्तविक शैक्षणिक सामग्री में बाधा उत्पन्न नहीं करते (कम से कम लेआउट शिफ्ट)।</li>
          </ul>
          <p className="pt-2">
            यदि आप अपनी कोचिंग संस्था, पुस्तक प्रकाशन अथवा शैक्षणिक सेवा का विज्ञापन हमारे पोर्टल पर देना चाहते हैं, तो कृपया हमें <strong>{settings.contactEmail}</strong> पर ईमेल करें।
          </p>
        </div>
      )
    }
  };

  const seoData = {
    about: {
      title: 'हमारे बारे में (About Us) - MP Exam Update',
      description: 'MP Exam Update (mpexamupdates.in) मध्य प्रदेश का समर्पित सरकारी नौकरी व परीक्षा पोर्टल है। हमारी टीम, उद्देश्य एवं प्रामाणिक सूचना मिशन की जानकारी।',
      canonicalUrl: `${DEFAULT_BASE_URL}/about`
    },
    contact: {
      title: 'संपर्क करें (Contact Us) - MP Exam Update',
      description: 'MP Exam Update सहायता टीम से संपर्क करें। ई-मेल, टेलीग्राम, व्हाट्सएप एवं हेल्पलाइन द्वारा भर्ती संबंधी सहायता व सुझाव प्राप्त करें।',
      canonicalUrl: `${DEFAULT_BASE_URL}/contact`
    },
    'privacy-policy': {
      title: 'गोपनीयता नीति (Privacy Policy) - MP Exam Update',
      description: 'MP Exam Update पोर्टल की गोपनीयता नीति। जानें कि हम उपयोगकर्ता की निजता, कुकीज़ और डेटा सुरक्षा का किस प्रकार सम्मान व संरक्षण करते हैं।',
      canonicalUrl: `${DEFAULT_BASE_URL}/privacy-policy`
    },
    terms: {
      title: 'नियम व शर्तें (Terms & Conditions) - MP Exam Update',
      description: 'MP Exam Update के उपयोग की शर्तें, जानकारी की सीमा (आधिकारिक नोटिफिकेशन ही अंतिम), PYQ व तृतीय-पक्ष लिंक की ज़िम्मेदारी और बदलाव के अधिकार।',
      canonicalUrl: `${DEFAULT_BASE_URL}/terms`
    },
    'terms-and-conditions': {
      title: 'नियम एवं शर्तें (Terms & Conditions) - MP Exam Update',
      description: 'MP Exam Update वेबसाइट के वैधानिक नियम, बौद्धिक संपदा अधिकार और सामग्री उपयोग की अनिवार्य शर्तें एवं नियम।',
      canonicalUrl: `${DEFAULT_BASE_URL}/terms-and-conditions`
    },
    disclaimer: {
      title: 'अस्वीकरण (Disclaimer) - MP Exam Update',
      description: 'MP Exam Update का आधिकारिक अस्वीकरण। हम एक स्वतंत्र सूचना मंच हैं। आवेदन करने से पूर्व आधिकारिक विज्ञप्ति से पुष्टि का वैधानिक स्पष्टीकरण।',
      canonicalUrl: `${DEFAULT_BASE_URL}/disclaimer`
    },
    advertisement: {
      title: 'विज्ञापन नीति (Advertisement Policy) - MP Exam Update',
      description: 'MP Exam Update पर विज्ञापन, प्रायोजन एवं शैक्षणिक प्रचार की पारदर्शी विज्ञापन नीति, नियम और संपर्क प्रक्रिया।',
      canonicalUrl: `${DEFAULT_BASE_URL}/advertisement`
    }
  };

  const current = pageData[pageType];
  const currentSeo = seoData[pageType];

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4 space-y-6 animate-fade-in">
      <SEOHead
        title={currentSeo.title}
        description={currentSeo.description}
        canonicalUrl={currentSeo.canonicalUrl}
        ogType="website"
        breadcrumbs={[
          { name: 'होम', item: `${DEFAULT_BASE_URL}/` },
          { name: current.title, item: currentSeo.canonicalUrl }
        ]}
      />

      <Breadcrumbs
        items={[{ label: current.title }]}
        onNavigate={onNavigate}
      />

      <article className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-8 space-y-5">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-xl sm:text-3xl font-black text-slate-900">
            {current.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 font-medium">
            {current.subtitle}
          </p>
        </div>

        {current.content}
      </article>
    </div>
  );
};
