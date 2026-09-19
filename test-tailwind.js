const isReadPage = true;
const str = `fixed inset-0 z-100 hidden ${isReadPage ? 'bg-black/40 dark:bg-black/60 backdrop-blur-xs md:bg-transparent md:dark:bg-transparent md:backdrop-blur-none items-end justify-center p-0 md:pb-36 [&.opacity-0>div]:translate-y-full md:[&.opacity-0>div]:translate-y-0' : 'bg-transparent items-end justify-end pb-6 pr-[84px] md:p-10 [&.opacity-0>div]:translate-x-8 [&.opacity-0>div]:opacity-0 md:[&.opacity-0>div]:translate-x-0 md:[&.opacity-0>div]:opacity-100'} opacity-0 transition-opacity duration-300`;
console.log(str);
