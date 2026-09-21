# IDE Current Problems Audit

*Generated on: 2026-09-22*

This document contains a summary of the current problems (errors and warnings) detected by the IDE across the codebase.

## 🔴 Errors

### `src/components/navbar/UserProfileMenu.astro`
- **Line 2**: Cannot find module `@clerk/types` or its corresponding type declarations.

### `src/islands/admin/BatchChapterManager.tsx`
- **Line 276**: `'result'` is of type `'unknown'`.

### `src/islands/comments/CommentSection.tsx`
- **Line 58**: `'result'` is of type `'unknown'`.
- **Line 77**: Property `'error'` does not exist on type `'{}'`.
- **Line 80**: Property `'error'` does not exist on type `'{}'`.
- **Line 143**: Type `'CommentLike | { user_id: string; }'` is not assignable to type `'CommentLike'`. Property `'id'` is missing in type `'{ user_id: string; }'` but required in type `'CommentLike'`.
- **Line 143**: Property `'id'` is missing in type `'{ user_id: string; }'` but required in type `'CommentLike'`.

## 🟡 Warnings (Tailwind Classes)

### `src/islands/admin/BatchChapterManager.tsx`
- **Line 488**: The class `min-w-[750px]` can be written as `min-w-187.5`.

### `src/components/home/HeroCarousel.astro`
- **Line 26**: The class `[mask-image:radial-gradient(ellipse_at_100%_20%,black_20%,transparent_75%)]` can be written as `mask-[radial-gradient(ellipse_at_100%_20%,black_20%,transparent_75%)]`.

### `src/components/reader/SettingsModal.astro`
- **Line 9**: The class `z-[100]` can be written as `z-100`.

### `src/components/series/NovelHero.astro`
- **Line 26**: The class `theme-sepia:from-[#f4ecd8]` can be written as `theme-sepia:from-sepia`.
- **Line 34**: The class `theme-sepia:from-[#f4ecd8]` can be written as `theme-sepia:from-sepia`.
- **Line 46**: The class `aspect-[2/3]` can be written as `aspect-2/3`.
