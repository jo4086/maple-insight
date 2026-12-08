import { cn } from '@/shared/lib/cn';

type CharacterAvatarProps = {
  imageUrl: string;
  name: string;
  className?: string;
};

/** 캐릭터 외형 이미지는 여백이 넓어 확대해서 얼굴과 몸이 보이도록 자릅니다. */
export const CharacterAvatar = ({ imageUrl, name, className }: CharacterAvatarProps) => {
  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-app-border bg-gradient-to-b from-app-surface-2 to-app-bg', className)}>
      {imageUrl && (
        <img src={imageUrl} alt={`${name} 캐릭터 외형`} referrerPolicy="no-referrer" className="no-drag pixelated absolute inset-0 size-full scale-[1.75] object-contain" />
      )}
    </div>
  );
};
