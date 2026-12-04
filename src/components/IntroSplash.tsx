import { useEffect, useState } from 'react';

interface IntroSplashProps {
  ready: boolean;
  replayKey?: number;
  subtitle?: string | null;
  onComplete?: () => void;
}

type IntroPhase =
  | 'black'
  | 'logo'
  | 'title'
  | 'outro-title'
  | 'outro-logo'
  | 'outro-black'
  | 'outro-fade'
  | 'done';

export function IntroSplash({
  ready,
  replayKey = 0,
  subtitle = null,
  onComplete,
}: IntroSplashProps) {
  const [phase, setPhase] = useState<IntroPhase>('black');
  const [holdComplete, setHoldComplete] = useState(false);

  const isAuthReplay = replayKey > 0;

  useEffect(() => {
    setPhase('black');
    setHoldComplete(false);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setPhase('title');
      const doneTimer = window.setTimeout(() => setPhase('outro-fade'), 220);
      const unmountTimer = window.setTimeout(() => {
        setPhase('done');
        onComplete?.();
      }, 420);
      return () => {
        window.clearTimeout(doneTimer);
        window.clearTimeout(unmountTimer);
      };
    }

    const logoDelay = isAuthReplay ? 180 : 450;
    const titleDelay = isAuthReplay ? 620 : 1300;
    const holdDelay = isAuthReplay ? 1650 : 3000;

    const logoTimer = window.setTimeout(() => setPhase('logo'), logoDelay);
    const titleTimer = window.setTimeout(() => setPhase('title'), titleDelay);
    const holdTimer = window.setTimeout(() => setHoldComplete(true), holdDelay);

    return () => {
      window.clearTimeout(logoTimer);
      window.clearTimeout(titleTimer);
      window.clearTimeout(holdTimer);
    };
  }, [replayKey, isAuthReplay, onComplete]);

  useEffect(() => {
    if (!holdComplete || !ready) return;

    const outroLogoDelay = isAuthReplay ? 460 : 780;
    const outroBlackDelay = isAuthReplay ? 1050 : 1660;
    const outroFadeDelay = isAuthReplay ? 1280 : 2110;
    const doneDelay = isAuthReplay ? 1980 : 3060;

    setPhase('outro-title');
    const outroLogoTimer = window.setTimeout(() => setPhase('outro-logo'), outroLogoDelay);
    const outroBlackTimer = window.setTimeout(() => setPhase('outro-black'), outroBlackDelay);
    const outroFadeTimer = window.setTimeout(() => setPhase('outro-fade'), outroFadeDelay);
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onComplete?.();
    }, doneDelay);

    return () => {
      window.clearTimeout(outroLogoTimer);
      window.clearTimeout(outroBlackTimer);
      window.clearTimeout(outroFadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [holdComplete, ready, isAuthReplay, onComplete]);

  if (phase === 'done') return null;

  const showLogo =
    phase === 'logo' || phase === 'title' || phase === 'outro-title' || phase === 'outro-logo';
  const showTitle = phase === 'title' || phase === 'outro-title';
  const isFadingOut = phase === 'outro-fade';

  const logoAnimClass = phase === 'outro-logo' ? 'animate-outro-logo' : 'animate-intro-logo';
  const auraAnimClass = phase === 'outro-logo' ? 'animate-outro-aura' : 'animate-intro-aura';
  const titleAnimClass = phase === 'outro-title' ? 'animate-outro-title' : 'animate-intro-title';
  const ruleAnimClass = phase === 'outro-title' ? 'animate-outro-rule' : 'animate-intro-rule';

  return (
    <div
      role="presentation"
      aria-hidden="true"
      onClick={() => {
        if (ready && (phase === 'logo' || phase === 'title')) {
          setHoldComplete(true);
        }
      }}
      style={{
        willChange: 'opacity',
        transitionProperty: 'opacity',
        transitionDuration: isAuthReplay ? '700ms' : '920ms',
        transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
      }}
      className={`fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center select-none ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {showLogo && (
        <div className="relative flex flex-col items-center">
          {/* Warm COMER Orange ambient glow behind the emblem */}
          <div
            className={`${auraAnimClass} absolute -top-8 w-44 h-44 rounded-full blur-3xl pointer-events-none`}
            style={{
              background:
                'radial-gradient(circle, rgba(255,107,0,0.48) 0%, rgba(234,88,12,0.14) 55%, transparent 78%)',
            }}
          />

          {/* Crisp White Emblem Framing the COMER Logo */}
          <div
            className={`${logoAnimClass} relative w-24 h-24 sm:w-28 sm:h-28 rounded-[28px] bg-white shadow-[0_20px_70px_rgba(255,107,0,0.28)] border border-white/90 overflow-hidden flex items-center justify-center`}
          >
            <img
              src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
              alt="COMER"
              className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
            />
          </div>

          {/* App Name Under Logo */}
          <div className="mt-7 flex flex-col items-center min-h-[76px]">
            {showTitle && (
              <>
                <h1
                  className={`${titleAnimClass} font-display text-3xl sm:text-4xl font-extrabold tracking-[0.16em] text-white pl-[0.16em]`}
                >
                  COMER
                </h1>
                <span
                  className={`${ruleAnimClass} mt-3 h-[3px] w-12 rounded-full bg-gradient-to-r from-[#FF8B42] via-[#FF6B00] to-[#EA580C]`}
                />
                {subtitle && (
                  <p
                    className={`${titleAnimClass} mt-3 text-xs sm:text-sm font-medium tracking-wide text-white/75`}
                  >
                    {subtitle}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
