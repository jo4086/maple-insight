import { useState } from 'react';
import { Link } from 'react-router-dom';

import { LoginModal } from '@/domains/auth';
import { CharacterSearchInput } from '@/domains/character';
import { BrandLink } from '@/shared/ui/BrandLink';

const NOTICES = [
  { type: '게임 공지', title: '업데이트 공지 연동 준비 중', date: 'API 연결 예정' },
  { type: '게임 공지', title: '이벤트 공지 연동 준비 중', date: 'API 연결 예정' },
  { type: '서비스 공지', title: 'Maple Insight 개인 공지 영역입니다.', date: '관리자 작성 예정' },
];

const isAdminEnabled = import.meta.env.VITE_ENABLE_ADMIN === 'true';

export const HomePage = () => {
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="absolute inset-0 bg-[url('/banner.png')] bg-cover bg-center opacity-25" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-b from-app-bg/40 via-app-bg/80 to-app-bg" aria-hidden="true" />

      <header className="relative flex h-header items-center justify-between gap-3 px-4 md:px-8">
        <BrandLink />
        <div className="flex gap-2">
          {isAdminEnabled && (
            <Link to="/admin" className="action-secondary">
              관리자
            </Link>
          )}
          <button type="button" className="action-secondary" onClick={() => setIsLoginModalOpen(true)}>
            로그인
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center gap-10 px-4 py-12">
        <div className="flex w-full max-w-3xl flex-col items-center text-center">
          <p className="eyebrow">Character Search</p>
          <h1 className="mt-3 text-3xl font-black break-keep sm:text-5xl">캐릭터 정보를 한눈에</h1>
          <p className="muted-text mt-4 max-w-xl sm:text-base">닉네임으로 장비, 능력치, 심볼과 성장 정보를 확인합니다.</p>
          <CharacterSearchInput variant="hero" className="mt-8 w-full" />
          <Link to="/character?sample=1" className="mt-3 text-caption text-app-muted underline underline-offset-4 hover:text-app-accent">
            샘플 캐릭터로 화면 둘러보기
          </Link>
        </div>

        <section className="panel w-full max-w-3xl" aria-label="공지사항">
          <header className="panel-header">
            <h2 className="section-title">공지사항</h2>
          </header>
          <ul className="divide-y divide-app-border">
            {NOTICES.map((notice) => (
              <li key={notice.title} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <span className="text-caption font-medium text-app-accent">{notice.type}</span>
                  <p className="truncate text-body">{notice.title}</p>
                </div>
                <span className="shrink-0 text-caption text-app-subtle">{notice.date}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} />
    </div>
  );
};
