import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

export interface VixoraNavbarProps {
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenAccessibility: () => void;
  onOpenGlobalApi: () => void;
  onOpenExportModal: () => void;
  onOpenPageLocks?: () => void;
  lockedCount?: number;
  isLiveActive?: boolean;
  fullBleed?: boolean;
}

export const MAIN_NAV_ITEMS = [
  { path: '/studio', label: 'Studio', icon: 'fa-microphone-lines', badge: 'Live AI', color: 'from-amber-500 to-orange-500' },
  { path: '/ai-models', label: 'AI Models', icon: 'fa-brain', badge: 'Models & Memory', color: 'from-orange-500 to-amber-500' },
  { path: '/browser', label: 'Browser Agent', icon: 'fa-globe', badge: 'Chrome Live', color: 'from-emerald-500 to-teal-500' },
  { path: '/mcp', label: 'MCP Server', icon: 'fa-plug', badge: 'Claude/ChatGPT', color: 'from-sky-500 to-indigo-500' },
  { path: '/cloud-run', label: 'Cloud Run Apps', icon: 'fa-server', badge: 'Full-Stack', color: 'from-cyan-500 to-blue-600' },
  { path: '/goodgift-agency', label: 'Goodgift Digital', icon: 'fa-bullhorn', badge: 'Agency Hub', color: 'from-orange-500 to-amber-600' },
  { path: '/ngozi-lab', label: 'Teacher Ngozi Lab', icon: 'fa-chalkboard-user', badge: 'Phonics Lab', color: 'from-amber-500 to-teal-500' },
  { path: '/chat', label: 'AI Chat', icon: 'fa-comments', badge: 'Agent Studio', color: 'from-orange-500 to-amber-500' },
  { path: '/mini-apps', label: 'Mini Apps', icon: 'fa-cubes', badge: 'In-App', color: 'from-violet-500 to-indigo-600' },
  { path: '/videos', label: 'Video Creator', icon: 'fa-film', badge: 'HD Sourcing', color: 'from-orange-500 to-red-500' },
  { path: '/flyer-ad', label: 'Flyer Ad Studio', icon: 'fa-wand-magic-sparkles', badge: 'Flyer-to-Ad', color: 'from-fuchsia-500 to-pink-500' },
  { path: '/scripts', label: 'AI Scripts', icon: 'fa-scroll', badge: 'Viral SEO', color: 'from-purple-500 to-indigo-500' },
  { path: '/autopilot', label: 'Autopilot', icon: 'fa-wand-magic-sparkles', badge: '1-Click', color: 'from-rose-500 to-pink-600' },
  { path: '/voiceover', label: 'Voiceover', icon: 'fa-waveform-lines', badge: 'TTS HD', color: 'from-cyan-500 to-teal-500' },
  { path: '/bgmusic', label: 'Music HQ', icon: 'fa-music', badge: 'Tracks', color: 'from-amber-400 to-yellow-500' },
  { path: '/growth', label: 'Growth SEO', icon: 'fa-bolt-lightning', badge: 'Tags & Hooks', color: 'from-emerald-500 to-teal-600' },
  { path: '/tools', label: 'All Tools', icon: 'fa-shapes', badge: '13+ Tools', color: 'from-blue-500 to-indigo-600' },
  { path: '/developer', label: 'Dev API', icon: 'fa-code', badge: 'v1 REST', color: 'from-violet-500 to-purple-600' },
  { path: '/profile', label: 'Profile', icon: 'fa-user-gear', badge: 'Settings', color: 'from-slate-500 to-slate-700' },
  { path: '/contact', label: 'Contact', icon: 'fa-headset', badge: 'Support', color: 'from-green-500 to-emerald-600' },
];

const QUICK_TOP_PATHS = ['/studio', '/ai-models', '/ngozi-lab', '/chat', '/mini-apps', '/tools'];

export const VixoraNavbar: React.FC<VixoraNavbarProps> = ({
  themeMode,
  onToggleTheme,
  onOpenAccessibility,
  onOpenGlobalApi,
  onOpenExportModal,
  onOpenPageLocks,
  lockedCount = 0,
  fullBleed = false,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const currentPath = location.pathname.toLowerCase().replace(/\/$/, '') || '/studio';

  const isCurrentActive = (path: string) => {
    if (path === '/studio' && (currentPath === '/' || currentPath === '/studio')) return true;
    if (path === '/ai-models' && (currentPath === '/ai-models' || currentPath === '/memory' || currentPath === '/models')) return true;
    if (path === '/browser' && (currentPath === '/browser' || currentPath === '/browser-agent' || currentPath === '/chrome')) return true;
    if (path === '/mcp' && (currentPath === '/mcp' || currentPath === '/mcp-servers' || currentPath === '/mcp-server')) return true;
    if (path === '/mini-apps' && (currentPath === '/miniapp' || currentPath === '/apps')) return true;
    if (path === '/ngozi-lab' && (currentPath === '/teacher-ngozi-lab' || currentPath === '/ngozi')) return true;
    return currentPath === path;
  };

  const quickNavItems = MAIN_NAV_ITEMS.filter(item => QUICK_TOP_PATHS.includes(item.path));

  return (
    <header className={`w-full z-40 sticky relative ${fullBleed ? 'top-0 mb-0' : 'top-2 mb-4'}`}>
      <div className={`w-full border backdrop-blur-xl transition-all shadow-sm px-3 py-2.5 ${fullBleed ? 'rounded-none border-x-0 border-t-0' : 'rounded-2xl'} ${themeMode === 'light' ? 'bg-white/95 border-slate-200 text-slate-900' : 'bg-slate-900/90 border-white/10 text-white'}`}>
        <div className="flex items-center justify-between gap-4">
          <NavLink to="/studio" className="text-base font-black tracking-tight text-orange-500 whitespace-nowrap shrink-0 outline-none">
            Vixora
          </NavLink>

          <nav className="hidden md:flex items-center gap-5">
            {quickNavItems.map(item => {
              const active = isCurrentActive(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    navigate(item.path);
                    setIsMoreMenuOpen(false);
                  }}
                  className={`text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
                    active
                      ? 'border-orange-500 text-orange-500'
                      : themeMode === 'light'
                      ? 'border-transparent text-slate-600 hover:text-slate-900'
                      : 'border-transparent text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <i className={`fa-solid ${themeMode === 'light' ? 'fa-moon' : 'fa-sun'}`}></i>
            </button>
            <button
              type="button"
              onClick={() => setIsMoreMenuOpen(prev => !prev)}
              aria-expanded={isMoreMenuOpen}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100' : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
              }`}
            >
              <i className={`fa-solid ${isMoreMenuOpen ? 'fa-xmark' : 'fa-bars'} text-xs`}></i>
              <span>Menu</span>
            </button>
          </div>
        </div>
      </div>

      {isMoreMenuOpen && (
        <div
          className={`absolute right-0 left-0 mt-2 rounded-2xl border shadow-2xl p-4 z-50 space-y-3 ${
            themeMode === 'light' ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-white/15 text-white'
          }`}
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {MAIN_NAV_ITEMS.map(item => {
              const active = isCurrentActive(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    navigate(item.path);
                    setIsMoreMenuOpen(false);
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-orange-500/15 border-orange-500 text-orange-500 font-semibold'
                      : themeMode === 'light'
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                  }`}
                >
                  <i className={`fa-solid ${item.icon} text-xs shrink-0`}></i>
                  <span className="text-xs truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className={`pt-3 border-t flex flex-wrap items-center gap-2 ${themeMode === 'light' ? 'border-slate-200' : 'border-white/10'}`}>
            <button
              type="button"
              onClick={() => {
                setIsMoreMenuOpen(false);
                onOpenAccessibility();
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-white/5 border-white/10 text-slate-200'
              }`}
            >
              Appearance &amp; Accessibility
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMoreMenuOpen(false);
                onOpenGlobalApi();
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-white/5 border-white/10 text-slate-200'
              }`}
            >
              REST API &amp; Embed
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMoreMenuOpen(false);
                navigate('/browser');
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                themeMode === 'light'
                  ? 'bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100'
                  : 'bg-[#E67E22]/15 border-[#E67E22]/35 text-[#E67E22] hover:bg-[#E67E22]/25'
              }`}
            >
              <i className="fa-brands fa-android text-xs"></i>
              <span>Download Android App</span>
            </button>
            {onOpenPageLocks && (
              <button
                type="button"
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  onOpenPageLocks();
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  lockedCount > 0
                    ? themeMode === 'light'
                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                    : themeMode === 'light'
                    ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                }`}
              >
                <i className="fa-solid fa-lock text-xs"></i>
                <span>Page Locks{lockedCount > 0 ? ` (${lockedCount})` : ''}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsMoreMenuOpen(false);
                onOpenExportModal();
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                themeMode === 'light' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-white/5 border-white/10 text-slate-200'
              }`}
            >
              Export Project
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
