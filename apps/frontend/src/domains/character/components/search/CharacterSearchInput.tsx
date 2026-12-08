import { useState, type FormEvent } from 'react';
import { FiSearch } from 'react-icons/fi';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { cn } from '@/shared/lib/cn';

type CharacterSearchInputProps = {
  /** hero: 홈 화면의 큰 검색창, compact: 캐릭터 화면 상단의 검색창 */
  variant?: 'hero' | 'compact';
  className?: string;
};

export const CharacterSearchInput = ({ variant = 'compact', className }: CharacterSearchInputProps) => {
  const [nick, setNick] = useState('');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isHero = variant === 'hero';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedNick = nick.trim();
    if (!trimmedNick) return;

    const params = new URLSearchParams({ nick: trimmedNick });
    const layout = searchParams.get('layout');
    if (layout) params.set('layout', layout);

    navigate(`/character?${params.toString()}`);
    setNick('');
  };

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={cn(
        'flex min-w-0 items-center gap-2 rounded-lg border border-app-border-strong bg-app-input transition-colors focus-within:border-app-accent-border',
        isHero ? 'h-14 px-4' : 'h-10 w-full max-w-xs px-3',
        className,
      )}
    >
      <FiSearch className={cn('shrink-0 text-app-subtle', isHero ? 'size-5' : 'size-4')} aria-hidden="true" />
      <input
        className={cn('text-input', isHero && 'text-base')}
        value={nick}
        onChange={(event) => setNick(event.currentTarget.value)}
        placeholder="캐릭터 닉네임"
        aria-label="캐릭터 닉네임"
      />
      <button type="submit" className={cn(isHero ? 'action-primary' : 'action-secondary min-h-7 px-3 text-caption')}>
        검색
      </button>
    </form>
  );
};
