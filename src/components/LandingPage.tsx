import {useEffect, useState} from 'react';
import {ChevronLeft, ChevronRight, Lock, Mail, MapPin, Phone, ShieldCheck} from 'lucide-react';
import type {Language, PublicBranding} from '../types.ts';
import {UI_TEXT} from '../i18n.ts';
import {DynamicLogo} from './DynamicLogo.tsx';

interface LandingPageProps {
  branding: PublicBranding;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onEnterSystem: () => void;
  isPreviewMode?: boolean;
  onClosePreview?: () => void;
}

export function LandingPage({
  branding,
  lang,
  onChangeLang,
  onEnterSystem,
  isPreviewMode = false,
  onClosePreview,
}: LandingPageProps) {
  const t = UI_TEXT[lang];
  const slides =
    branding.slideshowEnabled && branding.slideshowImages.length > 0
      ? branding.slideshowImages
      : branding.mainImage
        ? [branding.mainImage]
        : branding.allHomepageImages.slice(0, 1);

  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveSlideIdx(0);
  }, [slides.length, branding.slideshowEnabled]);

  useEffect(() => {
    if (!branding.slideshowEnabled || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % slides.length);
    }, branding.slideshowIntervalMs || 6000);
    return () => window.clearInterval(timer);
  }, [branding.slideshowEnabled, branding.slideshowIntervalMs, slides.length]);

  const currentHero = slides[activeSlideIdx] || branding.mainImage || branding.allHomepageImages[0];

  // Showcase gallery uses unique images not repeated trivially
  const galleryImages = branding.allHomepageImages;

  const pillars =
    lang === 'so'
      ? [
          {
            num: '01',
            title: 'Diiwaanka Dhexe ee Dambiilayaasha',
            desc: 'Kaydinta aqoonsiga, taariikhda dembiyada, heerka khatarta, iyo xaaladda baaritaanka iyadoo la ilaalinayo sirta rasmiga ah.',
          },
          {
            num: '02',
            title: 'Maamulka Kiisaska & Baaritaanka',
            desc: 'Furiinka gal-dacwadeedyada, u xilsaaridda saraakiisha baaritaanka, iyo la socodka horumarka kiisaska ilaa maxkamadda.',
          },
          {
            num: '03',
            title: 'Silsiladda Ilaalinta Caddaymaha',
            desc: 'Diiwaangelinta caddaymaha muuqaalka iyo qalabka, goobta lagu hayo, iyo cidda mas’uulka ka ah mar kasta.',
          },
          {
            num: '04',
            title: 'Xakamaynta Doorka & Diiwaanka Amniga',
            desc: 'Awoodda Maamulaha Sare oo keliya u xaddidan iyo la socodka dhammaan dhaqdhaqaaqyada nidaamka (Audit Logs).',
          },
        ]
      : [
          {
            num: '01',
            title: 'Central Criminal Registry',
            desc: 'Securely track subject profiles, offense histories, risk classifications, and custody statuses across Puntland.',
          },
          {
            num: '02',
            title: 'Case & Investigation Workflow',
            desc: 'Open case files, assign lead CID officers, and track investigations from initial report through court prosecution.',
          },
          {
            num: '03',
            title: 'Evidence Chain of Custody',
            desc: 'Log physical and digital evidence items with strict storage locations and verifiable custody handovers.',
          },
          {
            num: '04',
            title: 'Role-Based Access & Audit Trail',
            desc: 'Single Super Admin governance with module-level user permissions and immutable security audit logs.',
          },
        ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {isPreviewMode && (
        <div className="bg-gold-500 text-navy-950 px-6 py-2.5 flex items-center justify-between gap-4 text-sm font-semibold sticky top-0 z-50">
          <span>
            {lang === 'so'
              ? 'Habka Horudhaca Bogga Hore (Landing Page Preview)'
              : 'Landing Page Live Preview Mode'}
          </span>
          {onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              className="px-3.5 py-1.5 bg-navy-900 text-white rounded-md text-xs font-semibold hover:bg-navy-800 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'so' ? 'Xir Horudhaca' : 'Close Preview'}
            </button>
          )}
        </div>
      )}

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="bg-navy-950 text-white border-b border-white/10 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-20 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title & Dynamic Logo */}
          <a href="#purpose" className="flex items-center gap-3.5 whitespace-nowrap shrink-0">
            <DynamicLogo
              logo={branding.activeLogo}
              alt={branding.organizationName}
              sizeClass="h-11 w-11"
              roundedClass="rounded-lg"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              {branding.systemShortName || 'PPCMS'}
            </span>
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-200">
            <a
              href="#purpose"
              className="hover:text-gold-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navPurpose}
            </a>
            <a
              href="#capabilities"
              className="hover:text-gold-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navCapabilities}
            </a>
            <a
              href="#gallery"
              className="hover:text-gold-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navGallery}
            </a>
            <a
              href="#contact"
              className="hover:text-gold-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navContact}
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onEnterSystem}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{t.enterSystem}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Configurable Main Image / Rotating Slideshow */}
      <section
        id="purpose"
        className="relative min-h-[600px] lg:min-h-[660px] flex items-center bg-navy-950 text-white overflow-hidden"
      >
        {/* Background Media */}
        {currentHero && !failedImages[currentHero.id] ? (
          <img
            key={currentHero.id}
            src={currentHero.file_path}
            alt={currentHero.title}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedImages((prev) => ({...prev, [currentHero.id]: true}))
            }
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800" />
        )}

        {/* Measured Contrast Scrim */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6,19,37,0.92) 0%, rgba(11,31,58,0.80) 52%, rgba(6,19,37,0.52) 100%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-16 lg:py-24 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
            <div className="lg:col-span-8 space-y-6">
              <div className="flex items-center gap-4">
                <DynamicLogo
                  logo={branding.activeLogo}
                  alt={branding.organizationName}
                  sizeClass="h-16 w-16 sm:h-20 sm:w-20"
                  roundedClass="rounded-xl"
                />
                <div>
                  <p className="text-xs sm:text-sm font-medium text-gold-400 tracking-wide">
                    {branding.organizationName}
                  </p>
                  <p className="text-xs text-slate-300 mt-1">{t.heroTagline}</p>
                </div>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-white max-w-3xl"
                style={{fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', lineHeight: 1.12, textWrap: 'balance'}}
              >
                {branding.systemName}
              </h1>

              <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                {t.heroDescription}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onEnterSystem}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold text-base rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>{t.enterSystem}</span>
                </button>

                <div className="inline-flex items-center bg-navy-900/90 border border-white/15 rounded-lg p-1">
                  <button
                    type="button"
                    onClick={() => onChangeLang('so')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      lang === 'so'
                        ? 'bg-white text-navy-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Soomaali
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang('en')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      lang === 'en'
                        ? 'bg-white text-navy-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>
            </div>

            {/* Slideshow Caption & Manual Controls */}
            {currentHero && (
              <div className="lg:col-span-4 bg-navy-950/80 border border-white/15 rounded-xl p-5 backdrop-blur-sm">
                <p className="text-xs font-medium text-gold-400">
                  {branding.slideshowEnabled && slides.length > 1
                    ? `${activeSlideIdx + 1} / ${slides.length} · ${lang === 'so' ? 'Muuqaalka Taliska' : 'Command Gallery'}`
                    : lang === 'so'
                      ? 'Muuqaalka Rasmiga ah'
                      : 'Official View'}
                </p>
                <p className="font-display font-semibold text-white mt-1.5 text-base">
                  {currentHero.title}
                </p>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  {currentHero.caption}
                </p>
                {branding.slideshowEnabled && slides.length > 1 && (
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/10">
                    <div className="flex items-center gap-1.5">
                      {slides.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setActiveSlideIdx(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === activeSlideIdx
                              ? 'w-6 bg-gold-400'
                              : 'w-2 bg-white/30 hover:bg-white/50'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
                        }
                        className="p-1.5 rounded-md border border-white/15 text-slate-200 hover:bg-white/10 cursor-pointer"
                        aria-label="Previous slide"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSlideIdx((prev) => (prev + 1) % slides.length)}
                        className="p-1.5 rounded-md border border-white/15 text-slate-200 hover:bg-white/10 cursor-pointer"
                        aria-label="Next slide"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Core Capabilities Section */}
      <section id="capabilities" className="py-16 lg:py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
              {t.capabilitiesTitle}
            </h2>
            <p className="text-slate-600 mt-2.5 text-base leading-relaxed">
              {t.capabilitiesSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {pillars.map((item) => (
              <div
                key={item.num}
                className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-xs font-semibold text-gold-600 tabular-nums">
                    {item.num}.
                  </span>
                  <h3 className="font-display text-lg font-bold text-navy-900 mt-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Official Puntland Police Photography Showcase */}
      <section id="gallery" className="py-16 lg:py-20 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
                {t.galleryTitle}
              </h2>
              <p className="text-slate-600 mt-2 text-base">{t.gallerySubtitle}</p>
            </div>
            <button
              type="button"
              onClick={onEnterSystem}
              className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.enterSystem}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {galleryImages.map((img, idx) => (
              <article
                key={img.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-video w-full bg-navy-900 relative overflow-hidden">
                  {!failedImages[img.id] ? (
                    <img
                      src={img.file_path}
                      alt={img.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({...prev, [img.id]: true}))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300 text-sm">
                      {img.title}
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500 flex items-center gap-2 font-mono tabular-nums">
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {img.is_main === 1
                        ? lang === 'so'
                          ? 'Sawirka Weyn'
                          : 'Main Hero'
                        : lang === 'so'
                          ? 'Sawir Rasmi ah'
                          : 'Official Photo'}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-navy-900 mt-1.5">
                    {img.title}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {img.caption}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Official Footer */}
      <footer id="contact" className="bg-navy-950 text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pb-10 border-b border-white/10">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <DynamicLogo
                  logo={branding.activeLogo}
                  alt={branding.organizationName}
                  sizeClass="h-12 w-12"
                  roundedClass="rounded-lg"
                />
                <div>
                  <p className="font-display font-bold text-white text-base">
                    {branding.systemShortName}
                  </p>
                  <p className="text-xs text-gold-400">{branding.organizationName}</p>
                </div>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">
                {branding.systemName}
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <p className="font-display font-semibold text-white mb-3">
                {lang === 'so' ? 'Xiriirka Taliska Guud' : 'Headquarters Contact'}
              </p>
              <div className="flex items-center gap-2.5 text-slate-300">
                <MapPin className="w-4 h-4 text-gold-400 shrink-0" />
                <span>{branding.contactAddress}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300">
                <Phone className="w-4 h-4 text-gold-400 shrink-0" />
                <span className="font-mono tabular-nums">{branding.contactPhone}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300">
                <Mail className="w-4 h-4 text-gold-400 shrink-0" />
                <span>{branding.contactEmail}</span>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <p className="font-display font-semibold text-white">
                {lang === 'so' ? 'Gelitaanka Saraakiisha' : 'Authorized Personnel'}
              </p>
              <p className="text-slate-400 text-xs leading-relaxed">
                {lang === 'so'
                  ? 'Nidaamkan waxaa u gaar ah saraakiisha iyo shaqaalaha la oggol yahay ee Ciidanka Booliska Dowladda Puntland.'
                  : 'Access is restricted to authorized Puntland Police Force personnel and the Super Administrator.'}
              </p>
              <button
                type="button"
                onClick={onEnterSystem}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{t.enterSystem}</span>
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>
              © {new Date().getFullYear()} {branding.organizationName}.{' '}
              {lang === 'so' ? 'Dhammaan xuquuqdu way dhowran tahay.' : 'All rights reserved.'}
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onChangeLang(lang === 'so' ? 'en' : 'so')}
                className="text-slate-300 hover:text-gold-400 transition-colors cursor-pointer"
              >
                {lang === 'so' ? 'Switch to English' : 'U Beddel Soomaali'}
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
