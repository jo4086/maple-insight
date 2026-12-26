import { copyFileSync, readdirSync } from 'fs';
import { join, resolve } from 'path';

import alias from 'esbuild-plugin-alias';
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'admin/index': 'src/admin/index.ts',
    'admin/game-skill-query.repo': 'src/admin/game-skill-query.repo.ts',
    'admin/game-data-version.repo': 'src/admin/game-data-version.repo.ts',
    'admin/skill-injection-rule.repo': 'src/admin/skill-injection-rule.repo.ts',
    'admin/skill-group.repo': 'src/admin/skill-group.repo.ts',
    'admin/link-skill.repo': 'src/admin/link-skill.repo.ts',
    'admin/skill-bond.repo': 'src/admin/skill-bond.repo.ts',
    'admin/skill-memo.repo': 'src/admin/skill-memo.repo.ts',
    'admin/client-release.repo': 'src/admin/client-release.repo.ts',
    'admin/notice-skills': 'src/admin/notice-skills.ts',
    'admin/skill-patch': 'src/admin/skill-patch.ts',
    'admin/reset.repo': 'src/admin/reset.repo.ts',
    'admin/seed-boss.repo': 'src/admin/seed-boss.repo.ts',
    'admin/seed-equipment.repo': 'src/admin/seed-equipment.repo.ts',
    'admin/seed-equipment-potential-option.repo': 'src/admin/seed-equipment-potential-option.repo.ts',
    'admin/seed-game-data.repo': 'src/admin/seed-game-data.repo.ts',
    'admin/seed-game-data-raw.repo': 'src/admin/seed-game-data-raw.repo.ts',
    'admin/seed-game-data-bundle.repo': 'src/admin/seed-game-data-bundle.repo.ts',
    'domain/game-data-version': 'src/domain/game-data-version.ts',
    'repositories/character-group.repo': 'src/repositories/character-group.repo.ts',
    'repositories/equipment.repo': 'src/repositories/equipment.repo.ts',
    'repositories/ocid.repo': 'src/repositories/ocid.repo.ts',
    'repositories/ranking-snapshot.repo': 'src/repositories/ranking-snapshot.repo.ts',
    'repositories/search-history.repo': 'src/repositories/search-history.repo.ts',
    'repositories/union-ranking.repo': 'src/repositories/union-ranking.repo.ts',
  },
  format: ['cjs'],
  dts: false,
  sourcemap: true,
  outDir: 'dist',
  clean: true,
  skipNodeModulesBundle: true,
  // 생성 클라이언트가 dist에 번들되므로 Prisma는 dist에서 엔진을 찾는다.
  // 엔진을 복사하지 않으면 생성 시점의 절대경로가 있는 PC(WSL)에서만 동작한다.
  onSuccess: async () => {
    const generated = resolve(__dirname, 'src/generated/prisma');
    for (const name of readdirSync(generated)) {
      if (name.endsWith('.node')) copyFileSync(join(generated, name), resolve(__dirname, 'dist', name));
    }
  },
  esbuildPlugins: [
    alias({
      '@': resolve(__dirname, 'src'),
    }),
  ],
});
