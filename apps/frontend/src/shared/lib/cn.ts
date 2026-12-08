import { twMerge } from 'tailwind-merge';

type ClassValue = string | false | null | undefined;

/** 조건부 클래스 이름을 합치고 Tailwind 충돌을 정리합니다. */
export function cn(...classes: ClassValue[]): string {
  return twMerge(classes.filter(Boolean).join(' '));
}
