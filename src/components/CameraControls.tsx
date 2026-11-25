import { useRef, useEffect } from 'react';
import { CAMERA_TYPES, LENS_TYPES, FOCAL_LENGTHS, APERTURES } from '../lib/cinemaData';
import type { CameraSettings } from '../types';

interface CameraControlsProps {
  settings: CameraSettings;
  onChange: (settings: CameraSettings) => void;
}

const columns: { title: string; key: keyof CameraSettings; items: (string | number)[] }[] = [
  { title: 'Camera', key: 'camera', items: CAMERA_TYPES },
  { title: 'Lens', key: 'lens', items: LENS_TYPES },
  { title: 'Focal Length', key: 'focal', items: FOCAL_LENGTHS },
  { title: 'Aperture', key: 'aperture', items: APERTURES },
];

export function CameraControls({ settings, onChange }: CameraControlsProps) {
  return (
    <div className="w-full flex justify-start md:justify-center gap-3 md:gap-6 py-4 md:py-8 overflow-x-auto no-scrollbar snap-x px-4 md:px-0">
      {columns.map((col) => (
        <ScrollColumn
          key={col.key}
          title={col.title}
          items={col.items}
          selectedValue={settings[col.key]}
          onSelect={(val) => onChange({ ...settings, [col.key]: col.key === 'focal' ? Number(val) : val })}
        />
      ))}
    </div>
  );
}

interface ScrollColumnProps {
  title: string;
  items: (string | number)[];
  selectedValue: string | number;
  onSelect: (value: string) => void;
}

function ScrollColumn({ title, items, selectedValue, onSelect }: ScrollColumnProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  const handleScroll = () => {
    const list = listRef.current;
    if (!list) return;

    const centerY = list.scrollTop + list.clientHeight / 2;
    let closestIdx = 0;
    let minDist = Infinity;

    itemRefs.current.forEach((el, idx) => {
      if (!el) return;
      const childCenter = el.offsetTop + el.offsetHeight / 2;
      const dist = Math.abs(centerY - childCenter);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = idx;
      }
    });

    itemRefs.current.forEach((el, idx) => {
      if (!el) return;
      const isActive = idx === closestIdx;
      const imgBox = el.querySelector('[data-imgbox]') as HTMLElement;
      const label = el.querySelector('[data-label]') as HTMLElement;

      if (isActive) {
        el.style.opacity = '1';
        el.style.transform = 'scale(1)';
        el.style.filter = 'blur(0px)';
        if (imgBox) {
          imgBox.style.borderColor = 'rgba(34, 211, 238, 0.5)';
          imgBox.style.boxShadow = '0 0 12px rgba(34, 211, 238, 0.3)';
          imgBox.style.transform = 'scale(1.1)';
        }
        if (label) {
          label.style.color = 'rgb(34, 211, 238)';
        }
      } else {
        el.style.opacity = '0.3';
        el.style.transform = 'scale(0.75)';
        el.style.filter = 'blur(1px)';
        if (imgBox) {
          imgBox.style.borderColor = 'rgba(255, 255, 255, 0.1)';
          imgBox.style.boxShadow = 'none';
          imgBox.style.transform = 'scale(1)';
        }
        if (label) {
          label.style.color = 'rgb(161, 161, 170)';
        }
      }
    });

    const closest = items[closestIdx];
    if (closest !== undefined && String(closest) !== String(selectedValue)) {
      onSelect(String(closest));
    }
  };

  // Scroll to selected item on mount
  useEffect(() => {
    const idx = items.findIndex((it) => String(it) === String(selectedValue));
    if (idx >= 0 && itemRefs.current[idx]) {
      itemRefs.current[idx]!.scrollIntoView({ block: 'center' });
    }
    // Run initial highlight
    setTimeout(handleScroll, 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col items-center relative w-[140px] md:w-[160px] shrink-0 snap-center">
      <div className="mb-3 text-[9px] font-black text-white/40 uppercase tracking-[0.2em] text-center">{title}</div>
      <div className="relative overflow-hidden w-full h-[40vh] md:h-[320px] bg-[#1a1a1a]/80 rounded-[2rem] border border-white/5 shadow-3xl backdrop-blur-xl">
        {/* Gradient masks */}
        <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-[#1a1a1a] via-[#1a1a1a]/80 to-transparent z-20 pointer-events-none rounded-t-[2rem]" />
        <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-[#1a1a1a] via-[#1a1a1a]/80 to-transparent z-20 pointer-events-none rounded-b-[2rem]" />
        {/* Glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4/5 h-[80px] bg-primary/5 blur-xl rounded-full pointer-events-none z-0" />

        <div
          ref={listRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto no-scrollbar snap-y snap-mandatory relative z-10"
        >
          {/* Top spacer */}
          <div style={{ height: 'calc(50% - 50px)' }} />

          {items.map((item, idx) => (
            <div
              key={String(item) + idx}
              ref={(el) => { itemRefs.current[idx] = el; }}
              onClick={() => itemRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="h-[100px] flex flex-col items-center justify-center gap-3 snap-center cursor-pointer transition-all duration-500 ease-out text-white p-2 select-none"
              style={{ opacity: 0.3, transform: 'scale(0.75)', filter: 'blur(1px)' }}
            >
              <div
                data-imgbox
                className="w-14 h-14 rounded-xl border bg-white/5 flex items-center justify-center transition-all duration-500 overflow-hidden relative"
                style={{ borderColor: 'rgba(255,255,255,0.1)' }}
              >
                {typeof item === 'number' ? (
                  <span className="text-lg font-bold text-white/50">{item}</span>
                ) : (
                  <div className="w-3 h-3 bg-white/20 rounded-full" />
                )}
              </div>
              <span
                data-label
                className="text-[9px] md:text-[10px] font-bold uppercase text-center leading-tight max-w-full truncate px-1 tracking-wider"
                style={{ color: 'rgb(161, 161, 170)' }}
              >
                {typeof item === 'number' ? `${item}mm` : item}
              </span>
            </div>
          ))}

          {/* Bottom spacer */}
          <div style={{ height: 'calc(50% - 50px)' }} />
        </div>
      </div>
    </div>
  );
}
