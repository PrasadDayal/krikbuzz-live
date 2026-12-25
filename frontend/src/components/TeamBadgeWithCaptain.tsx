import { useEffect, useState, type ReactElement } from 'react';

interface TeamMeta {
  code: string;
  iso: string;
  captainName: string;
  wikiSlug: string;
  jersey: string;
  accent: string;
  flag: ReactElement;
}

const TEAM_META: Record<string, TeamMeta> = {
  IND: {
    code: 'IND',
    iso: 'in',
    captainName: 'R. Sharma (C)',
    wikiSlug: 'Rohit_Sharma',
    jersey: '#1D4ED8',
    accent: '#F97316',
    flag: (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="64" height="21.3" fill="#FF9933" />
        <rect y="21.3" width="64" height="21.4" fill="#FFFFFF" />
        <rect y="42.7" width="64" height="21.3" fill="#138808" />
        <circle cx="32" cy="32" r="7.5" fill="none" stroke="#000080" strokeWidth="2" />
        <circle cx="32" cy="32" r="1.8" fill="#000080" />
      </svg>
    ),
  },
  AUS: {
    code: 'AUS',
    iso: 'au',
    captainName: 'P. Cummins (C)',
    wikiSlug: 'Pat_Cummins',
    jersey: '#EAB308',
    accent: '#15803D',
    flag: (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="64" height="64" fill="#012169" />
        <path d="M0,0 L28,28 M28,0 L0,28" stroke="#FFF" strokeWidth="4" />
        <path d="M14,0 V28 M0,14 H28" stroke="#FFF" strokeWidth="6" />
        <path d="M14,0 V28 M0,14 H28" stroke="#C8102E" strokeWidth="3.5" />
        <circle cx="48" cy="20" r="2.5" fill="#FFF" />
        <circle cx="42" cy="34" r="2.5" fill="#FFF" />
        <circle cx="54" cy="32" r="2.5" fill="#FFF" />
        <circle cx="48" cy="46" r="3" fill="#FFF" />
        <circle cx="14" cy="46" r="4.5" fill="#FFF" />
      </svg>
    ),
  },
  ENG: {
    code: 'ENG',
    iso: 'gb-eng',
    captainName: 'J. Buttler (C)',
    wikiSlug: 'Jos_Buttler',
    jersey: '#2563EB',
    accent: '#EF4444',
    flag: (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="64" height="64" fill="#FFFFFF" />
        <path d="M32,0 V64 M0,32 H64" stroke="#CE1124" strokeWidth="12" />
      </svg>
    ),
  },
  SA: {
    code: 'SA',
    iso: 'za',
    captainName: 'A. Markram (C)',
    wikiSlug: 'Aiden_Markram',
    jersey: '#15803D',
    accent: '#FACC15',
    flag: (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="64" height="32" fill="#E03C31" />
        <rect y="32" width="64" height="32" fill="#001489" />
        <polygon points="0,0 32,32 0,64" fill="#007749" />
        <polygon points="0,8 22,32 0,56" fill="#FFB81C" />
        <polygon points="0,14 16,32 0,50" fill="#000000" />
      </svg>
    ),
  },
  NZ: {
    code: 'NZ',
    iso: 'nz',
    captainName: 'M. Santner (C)',
    wikiSlug: 'Mitchell_Santner',
    jersey: '#18181B',
    accent: '#E4E4E7',
    flag: (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="64" height="64" fill="#00247D" />
        <path d="M0,0 L28,28 M28,0 L0,28" stroke="#FFF" strokeWidth="4" />
        <path d="M14,0 V28 M0,14 H28" stroke="#CC142B" strokeWidth="3.5" />
        <circle cx="48" cy="18" r="3" fill="#CC142B" stroke="#FFF" strokeWidth="1" />
        <circle cx="42" cy="34" r="2.5" fill="#CC142B" stroke="#FFF" strokeWidth="1" />
        <circle cx="52" cy="32" r="2.5" fill="#CC142B" stroke="#FFF" strokeWidth="1" />
        <circle cx="48" cy="48" r="3.2" fill="#CC142B" stroke="#FFF" strokeWidth="1" />
      </svg>
    ),
  },
  PAK: {
    code: 'PAK',
    iso: 'pk',
    captainName: 'M. Rizwan (C)',
    wikiSlug: 'Mohammad_Rizwan',
    jersey: '#166534',
    accent: '#FACC15',
    flag: (
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <rect width="16" height="64" fill="#FFFFFF" />
        <rect x="16" width="48" height="64" fill="#01411C" />
        <circle cx="40" cy="32" r="11" fill="#FFFFFF" />
        <circle cx="43" cy="29" r="9.5" fill="#01411C" />
      </svg>
    ),
  },
};

export function getTeamCaptainLabel(teamCode: string): string {
  return TEAM_META[teamCode.toUpperCase()]?.captainName ?? `${teamCode} (C)`;
}

function RealFlag({ teamCode, className }: { teamCode: string; className?: string }) {
  const meta = TEAM_META[teamCode.toUpperCase()];
  const [failed, setFailed] = useState(false);
  if (!meta) return null;
  if (failed) {
    return <div className={className}>{meta.flag}</div>;
  }
  return (
    <img
      src={`https://flagcdn.com/w640/${meta.iso}.png`}
      alt={`${meta.code} flag`}
      onError={() => setFailed(true)}
      className={className ?? 'h-full w-full object-cover'}
    />
  );
}

function WavingBgFlag({ teamCode, className }: { teamCode: string; className?: string }) {
  const code = teamCode.toUpperCase();
  const meta = TEAM_META[code];
  const [useCdn, setUseCdn] = useState(false);

  if (!meta) return null;
  if (useCdn) {
    return (
      <div className="relative h-full w-full">
        <RealFlag teamCode={code} className={className} />
        <div className="flag-folds absolute inset-0 mix-blend-overlay" />
      </div>
    );
  }
  return (
    <img
      src={`/flags/${code.toLowerCase()}.jpg`}
      alt={`${meta.code} waving flag`}
      onError={() => setUseCdn(true)}
      className={className ?? 'h-full w-full object-cover'}
    />
  );
}

export function TeamFlagBackground({ teamA, teamB }: { teamA: string; teamB: string }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-90 saturate-115">
        <div
          className="absolute inset-y-0 left-0 w-[55%] overflow-hidden"
          style={{ clipPath: 'polygon(0 0, 100% 0, 82% 100%, 0 100%)' }}
        >
          <WavingBgFlag teamCode={teamA} className="flag-wave-left h-full w-full object-cover object-center" />
        </div>
        <div
          className="absolute inset-y-0 right-0 w-[55%] overflow-hidden"
          style={{ clipPath: 'polygon(18% 0, 100% 0, 100% 100%, 0 100%)' }}
        >
          <WavingBgFlag teamCode={teamB} className="flag-wave-right h-full w-full object-cover object-center" />
        </div>
      </div>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,12,15,0.22) 0%, rgba(11,12,15,0.62) 50%, rgba(11,12,15,0.22) 100%), linear-gradient(180deg, rgba(11,12,15,0.34) 0%, rgba(11,12,15,0.14) 50%, rgba(11,12,15,0.52) 100%)',
        }}
      />
    </>
  );
}

export function TeamBadgeWithCaptain({
  teamCode,
  flagSide = 'right',
}: {
  teamCode: string;
  flagSide?: 'left' | 'right';
}) {
  const code = teamCode.toUpperCase();
  const meta = TEAM_META[code];
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => {
    if (!meta) return null;
    try {
      return localStorage.getItem(`captain_photo_${meta.wikiSlug}`);
    } catch {
      return null;
    }
  });
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!meta || photoUrl) return;
    let active = true;
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${meta.wikiSlug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { thumbnail?: { source?: string } } | null) => {
        const src = data?.thumbnail?.source;
        if (active && src) {
          setPhotoUrl(src);
          try {
            localStorage.setItem(`captain_photo_${meta.wikiSlug}`, src);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [meta, photoUrl]);

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <div className="relative h-16 w-16">
        <div className="h-16 w-16 overflow-hidden rounded-full border-2 border-white/80 bg-[#14161C] shadow-lg">
          {photoUrl && !imgFailed ? (
            <img
              src={photoUrl}
              alt={meta?.captainName ?? code}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#EA580C]/40 to-[#0B0C0F] text-xs font-black text-white">
              {code}
            </div>
          )}
        </div>

        {meta && (
          <div
            className={`absolute bottom-0 ${
              flagSide === 'right' ? '-right-1' : '-left-1'
            } h-5 w-5 overflow-hidden rounded-full border-2 border-white shadow`}
          >
            <RealFlag teamCode={code} className="h-full w-full object-cover" />
          </div>
        )}
      </div>
      <span className="text-[11px] font-semibold text-white/95 whitespace-nowrap">
        {meta?.captainName ?? `${code} (C)`}
      </span>
    </div>
  );
}
