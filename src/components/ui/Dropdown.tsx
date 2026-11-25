import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';

interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  icon?: React.ReactNode;
  tooltip?: string;
  searchable?: boolean;
  optionSubtitle?: (option: DropdownOption) => string | undefined;
}

export function Dropdown({ options, value, onChange, icon, tooltip, searchable, optionSubtitle }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  const selected = options.find((o) => o.value === value) || options[0];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        data-tooltip={tooltip}
        className="flex items-center gap-2 px-3 md:px-4 py-2 md:py-2.5 bg-white/5 hover:bg-white/10 rounded-xl md:rounded-2xl transition-all border border-white/5 hover:border-white/10 group whitespace-nowrap"
      >
        {icon && <span className="opacity-60 text-secondary group-hover:text-primary transition-colors">{icon}</span>}
        <span className="text-xs font-bold text-white group-hover:text-primary transition-colors">{selected?.label}</span>
        <ChevronDown size={10} className="opacity-20 group-hover:opacity-100 transition-opacity" strokeWidth={4} />
      </button>

      {open && (
        <div className="absolute top-full mt-2 left-0 right-0 min-w-[140px] bg-app-panel border border-white/10 rounded-xl py-1 shadow-3xl z-[9999] animate-scale-in origin-top-left">
          {searchable && (
            <div className="p-2 border-b border-white/5">
              <div className="flex items-center gap-2 bg-white/5 rounded-lg px-3 py-2 border border-white/5 focus-within:border-primary/50 transition-colors">
                <Search size={12} className="text-muted shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search..."
                  className="bg-transparent border-none text-xs text-white focus:outline-none w-full p-0 placeholder:text-muted"
                />
              </div>
            </div>
          )}
          <div className={searchable ? 'max-h-[280px] overflow-y-auto' : ''}>
            {(query ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : options).map((opt) => {
              const subtitle = optionSubtitle?.(opt);
              return (
                <button
                  key={opt.value}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-xs font-bold text-left hover:bg-white/10 transition-colors flex items-center justify-between gap-2 ${
                    opt.value === value ? 'text-primary' : 'text-white'
                  }`}
                >
                  <span className="flex flex-col items-start">
                    <span>{opt.label}</span>
                    {subtitle && <span className="text-[9px] font-medium text-muted normal-case">{subtitle}</span>}
                  </span>
                  {opt.value === value && <Check size={13} strokeWidth={3} className="shrink-0" />}
                </button>
              );
            })}
            {query && !options.some((o) => o.label.toLowerCase().includes(query.toLowerCase())) && (
              <div className="px-3 py-3 text-xs text-muted text-center">No results</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
