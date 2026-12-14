import { initials } from '@/lib/format';

const SIZES = { sm: 'size-9 text-sm', md: 'size-11 text-base', lg: 'size-16 text-xl' } as const;

export function Avatar({ name, color, online, size = 'md' }: { name: string; color: string; online?: boolean; size?: keyof typeof SIZES }) {
  return (
    <span className="relative inline-flex shrink-0" aria-label={online ? `${name}, online` : name} role="img">
      <span className={`${SIZES[size]} inline-flex items-center justify-center rounded-full font-semibold text-white`} style={{ backgroundColor: color }}>
        {initials(name)}
      </span>
      {online && (
        <span data-testid="online-dot" className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900" />
      )}
    </span>
  );
}
