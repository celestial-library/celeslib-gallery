const fs = require('fs');

// 1. Modify NovelCard.astro
let novelCard = fs.readFileSync('src/components/ui/NovelCard.astro', 'utf8');

novelCard = novelCard.replace(
  'showTimeAgo?: boolean;',
  "showTimeAgo?: boolean;\n  variant?: 'default' | 'detailed';"
);

novelCard = novelCard.replace(
  'const { novel, showChapterBadge = true, showTimeAgo = true } = Astro.props;',
  "const { novel, showChapterBadge = true, showTimeAgo = true, variant = 'default' } = Astro.props;"
);

// Replace floating badge logic
novelCard = novelCard.replace(
  '{showChapterBadge && latestCh > 0 && (',
  "{variant === 'default' && showChapterBadge && latestCh > 0 && ("
);

// Replace title and time ago logic
const newBottomSection = `
  <div class="px-0.5">
    <h3 class="text-zinc-900 dark:text-zinc-200 text-[11px] font-semibold line-clamp-2 leading-tight m-0 mb-0.5 group-hover:text-indigo-500 dark:group-hover:text-indigo-400 transition-colors">{novel.title}</h3>
    {variant === 'default' && showTimeAgo && (
      <span class="text-zinc-600 text-[9px] font-medium">{novel.updated_at ? timeAgo(novel.updated_at) : ''}</span>
    )}
    {variant === 'detailed' && (
      <div class="flex items-center gap-1.5 mt-1.5 border border-zinc-200 dark:border-white/10 bg-zinc-100 dark:bg-white/5 rounded-md px-1.5 py-1 w-max transition-colors">
        {latestCh > 0 && <span class="text-[10px] font-semibold text-zinc-800 dark:text-zinc-200">Ch. {latestCh}</span>}
        {latestCh > 0 && showTimeAgo && <span class="text-zinc-400 dark:text-zinc-600 text-[9px]">|</span>}
        {showTimeAgo && <span class="text-[9px] font-medium text-zinc-500 dark:text-zinc-500">{novel.updated_at ? timeAgo(novel.updated_at) : ''}</span>}
      </div>
    )}
  </div>
</a>
`;

// Extract everything before <div class="px-0.5">
const parts = novelCard.split('<div class="px-0.5">');
novelCard = parts[0] + newBottomSection;

fs.writeFileSync('src/components/ui/NovelCard.astro', novelCard);

// 2. Modify index.astro
let indexAstro = fs.readFileSync('src/pages/index.astro', 'utf8');
indexAstro = indexAstro.replace(/<NovelCard novel=\{novel\} \/>/g, '<NovelCard novel={novel} variant="detailed" />');
fs.writeFileSync('src/pages/index.astro', indexAstro);

console.log('Patch applied successfully.');
