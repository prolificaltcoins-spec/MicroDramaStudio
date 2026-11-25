import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type Size = 'sm' | 'md' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children?: ReactNode;
}

const base =
  'inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap font-bold rounded-lg transition-all duration-150 ' +
  'focus:outline-none focus-visible:ring-1 focus-visible:ring-primary/60 ' +
  'active:scale-[0.98] disabled:opacity-65 disabled:pointer-events-none select-none';

const variants: Record<Variant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm hover:shadow-glow-sm text-xs',
  secondary:
    'bg-white/[0.05] text-white/80 border border-white/[0.08] hover:bg-white/[0.09] hover:text-white hover:border-white/15 text-xs',
  ghost:
    'text-secondary hover:text-white hover:bg-white/[0.06] text-xs',
  danger:
    'bg-error/10 text-error border border-error/25 hover:bg-error/20 text-xs',
  success:
    'bg-success/10 text-success border border-success/25 hover:bg-success/20 text-xs',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3',
  md: 'h-9 px-4',
  icon: 'h-8 w-8 p-0',
};

export function Button({ variant = 'secondary', size = 'md', className = '', children, ...rest }: ButtonProps) {
  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...rest}>
      {children}
    </button>
  );
}
