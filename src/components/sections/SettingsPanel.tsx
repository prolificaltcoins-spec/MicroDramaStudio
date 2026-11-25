import { useState } from 'react';
import { User, Palette, Cpu, Bell, Globe, Youtube } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { ProviderSettings } from './ProviderSettings';
import { TranscriptProviderSettings } from './TranscriptProviderSettings';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
}

const tabs = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'providers', label: 'AI Providers', icon: Cpu },
  { id: 'transcript', label: 'Transcript API', icon: Youtube },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'language', label: 'Language', icon: Globe },
];

export function SettingsPanel({ open, onClose }: SettingsPanelProps) {
  const [activeTab, setActiveTab] = useState('profile');

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-5xl" title="Settings">
      <div className="flex flex-col md:flex-row min-h-[400px]">
        {/* Tab sidebar */}
        <div className="md:w-48 shrink-0 border-b md:border-b-0 md:border-r border-white/5 p-3 flex md:flex-col gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  isActive ? 'bg-primary/10 text-primary' : 'text-secondary hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 p-6">
          {activeTab === 'profile' && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/30 to-accent/30 border border-white/10 flex items-center justify-center text-lg font-black text-white">
                  HF
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Higgsfield Creator</div>
                  <div className="text-xs text-secondary">Studio Creator</div>
                </div>
              </div>
              <Field label="Display Name" value="Higgsfield Creator" />
              <Field label="Email" value="creator@higgsfield.studio" />
              <Field label="Studio Name" value="Higgsfield Studio" />
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-4 animate-fade-in">
              <p className="text-sm text-secondary mb-4">Customize the look of your studio.</p>
              <div>
                <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Theme</label>
                <div className="grid grid-cols-2 gap-3">
                  {['Dark Cinema', 'Midnight'].map((t, i) => (
                    <button
                      key={t}
                      className={`p-4 rounded-xl border text-left transition-all ${i === 0 ? 'bg-primary/10 border-primary/40' : 'bg-white/5 border-white/10 hover:border-white/20'}`}
                    >
                      <div className={`w-full h-12 rounded-lg mb-2 ${i === 0 ? 'bg-gradient-to-br from-app-bg to-app-card' : 'bg-gradient-to-br from-gray-900 to-gray-800'}`} />
                      <div className={`text-sm font-bold ${i === 0 ? 'text-primary' : 'text-white'}`}>{t}</div>
                    </button>
                  ))}
                </div>
              </div>
              <Toggle label="Reduce Motion" desc="Minimize animations and transitions" defaultOn={false} />
              <Toggle label="Compact Sidebar" desc="Always show collapsed sidebar" defaultOn={false} />
            </div>
          )}

          {activeTab === 'providers' && (
            <div className="animate-fade-in">
              <ProviderSettings />
            </div>
          )}

          {activeTab === 'transcript' && (
            <div className="animate-fade-in">
              <TranscriptProviderSettings />
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-3 animate-fade-in">
              <Toggle label="Generation Complete" desc="Notify when image generation finishes" defaultOn={true} />
              <Toggle label="Stage Approvals" desc="Notify when a production stage is approved" defaultOn={true} />
              <Toggle label="Project Updates" desc="Notify about project milestones" defaultOn={false} />
            </div>
          )}

          {activeTab === 'language' && (
            <div className="space-y-3 animate-fade-in">
              <p className="text-sm text-secondary mb-4">Choose your preferred language.</p>
              {['English', '中文 (Chinese)', '한국어 (Korean)', '日本語 (Japanese)'].map((lang, i) => (
                <button
                  key={lang}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left ${
                    i === 0 ? 'bg-primary/10 border-primary/40' : 'bg-white/5 border-white/10 hover:border-white/20'
                  }`}
                >
                  <span className={`text-sm font-bold ${i === 0 ? 'text-primary' : 'text-white'}`}>{lang}</span>
                  {i === 0 && <div className="w-2 h-2 rounded-full bg-primary" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, value, placeholder, type = 'text' }: { label: string; value: string; placeholder?: string; type?: string }) {
  return (
    <div>
      <label className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">{label}</label>
      <input
        type={type}
        defaultValue={value}
        placeholder={placeholder}
        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors"
      />
    </div>
  );
}

function Toggle({ label, desc, defaultOn }: { label: string; desc: string; defaultOn: boolean }) {
  const [on, setOn] = useState(defaultOn);
  return (
    <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
      <div>
        <div className="text-sm font-bold text-white">{label}</div>
        <div className="text-xs text-secondary mt-0.5">{desc}</div>
      </div>
      <button
        onClick={() => setOn(!on)}
        className={`w-11 h-6 rounded-full transition-all relative ${on ? 'bg-primary' : 'bg-white/10'}`}
      >
        <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? 'left-5.5' : 'left-0.5'}`} style={{ left: on ? '22px' : '2px' }} />
      </button>
    </div>
  );
}
