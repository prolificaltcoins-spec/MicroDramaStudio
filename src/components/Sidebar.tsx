import {
  LayoutDashboard, BookOpen, Film, Users, MapPin, Clapperboard,
  Image as ImageIcon, Video, AudioLines, GalleryHorizontalEnd, Settings, MonitorPlay, Wrench, Clapperboard as RenderIcon,
} from 'lucide-react';
import type { SectionId } from '../types';

interface SidebarProps {
  active: SectionId;
  onNavigate: (section: SectionId) => void;
  onOpenSettings: () => void;
  format: 'recap' | 'dialogue' | null;
}

const ALL_NAV: { id: SectionId; icon: React.ElementType; label: string }[] = [
  { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { id: 'reference', icon: MonitorPlay, label: 'Reference Movie' },
  { id: 'story', icon: BookOpen, label: 'Story' },
  { id: 'episodes', icon: Film, label: 'Episodes' },
  { id: 'characters', icon: Users, label: 'Characters' },
  { id: 'locations', icon: MapPin, label: 'Locations' },
  { id: 'scenes', icon: Clapperboard, label: 'Scenes' },
  { id: 'image', icon: ImageIcon, label: 'Image' },
  { id: 'animation', icon: Video, label: 'Animation' },
  { id: 'audio', icon: AudioLines, label: 'Audio' },
  {
    id: 'gallery', icon: GalleryHorizontalEnd, label: 'Gallery' },
  { id: 'render', icon: RenderIcon, label: 'Render Studio' },
  { id: 'tools', icon: Wrench, label: 'Creator Tools' },
];

export function Sidebar({ active, onNavigate, onOpenSettings, format }: SidebarProps) {
  const navItems = ALL_NAV.filter((item) => {
    if (item.id === 'episodes' && format === 'recap') return false;
    return true;
  });

  return (
    <aside className="w-[72px] md:w-[220px] shrink-0 h-full flex flex-col bg-app-panel border-r border-white/5 z-50 transition-all duration-300">
      {/* Logo — Higgsfield mark */}
      <div className="flex items-center justify-center md:justify-start px-0 md:px-5 h-16 border-b border-white/5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center p-1.5 shadow-lg shrink-0">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="black" />
              <path d="M2 17L12 22L22 17" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2 12L12 17L22 12" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="hidden md:block text-sm font-black text-white tracking-wider uppercase">Higgsfield</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex flex-col flex-1 py-4 px-0 md:px-3 overflow-y-auto no-scrollbar gap-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              data-tooltip={item.label}
              className={`group relative flex items-center gap-3 px-0 md:px-3 py-2.5 rounded-xl transition-all mx-0 md:mx-1 ${
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-secondary hover:bg-white/5 hover:text-white'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-full hidden md:block" />
              )}
              <span className="flex items-center justify-center w-10 md:w-5 shrink-0">
                <Icon size={20} strokeWidth={2} className={isActive ? 'text-primary' : ''} />
              </span>
              <span className="hidden md:block text-[13px] font-bold">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Settings */}
      <div className="border-t border-white/5 p-0 md:p-3">
        <button
          onClick={onOpenSettings}
          data-tooltip="Settings"
          className="group flex items-center gap-3 w-full px-0 md:px-3 py-2.5 rounded-xl text-secondary hover:bg-white/5 hover:text-white transition-all mx-0 md:mx-1"
        >
          <span className="flex items-center justify-center w-10 md:w-5 shrink-0">
            <Settings size={20} strokeWidth={2} />
          </span>
          <span className="hidden md:block text-[13px] font-bold">Settings</span>
        </button>
      </div>
    </aside>
  );
}
