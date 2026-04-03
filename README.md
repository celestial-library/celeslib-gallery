<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=timeGradient&height=200&section=header&text=Web%20Novel&fontSize=80&animation=fadeIn&fontAlignY=35" width="100%" alt="Header" />
  
  <h3 align="center">
    <img src="https://readme-typing-svg.herokuapp.com?font=Fira+Code&weight=600&size=24&pause=1000&color=3ECF8E&center=true&vCenter=true&width=435&lines=Next-Gen+Web+Novel+Platform;High+Performance+Reader;Built+on+the+Edge+with+Astro" alt="Typing SVG" />
  </h3>

  <p align="center">
    A high-performance, responsive platform for reading and managing web novels, built on the edge.
    <br />
    <a href="#features"><strong>Explore the docs »</strong></a>
    <br />
    <br />
    <a href="#">View Demo</a>
    ·
    <a href="#">Report Bug</a>
    ·
    <a href="#">Request Feature</a>
  </p>
</div>

<!-- ABOUT THE PROJECT -->

## About The Project

WebNovel isn't just another reader. It's built for speed, designed with a dark-mode first aesthetic, and engineered to deliver content seamlessly. We use modern web primitives to ensure lightning-fast page loads and a premium reading experience regardless of the device.

### Built With

Our stack is chosen for maximum performance and rapid iteration:

- [![Astro][Astro.build]][Astro-url]
- [![React][React.js]][React-url]
- [![TailwindCSS][TailwindCSS.com]][Tailwind-url]
- [![Supabase][Supabase.com]][Supabase-url]
- [![Clerk][Clerk.com]][Clerk-url]

<!-- ARCHITECTURE -->

## Architecture

```text
/
├── public/                 # Static assets (images, fonts, etc.)
├── src/
│   ├── components/         # Reusable UI elements (Astro & React)
│   ├── layouts/            # Page wrappers and global layouts
│   ├── pages/              # File-based routing (Admin, Library, etc.)
│   └── lib/                # Utilities, Supabase client, and types
├── package.json
└── astro.config.mjs
```

## Coding Standards

- **Complex Logic**: Always documented with clear, concise comments. Official documentation is the single source of truth.
- **Styling**: Strict adherence to Tailwind CSS utility classes; no manual CSS unless unavoidable.
- **Data Fetching**: Push data fetching as close to the edge/server as possible via Astro.

<!-- MARKDOWN LINKS & IMAGES -->

[Astro.build]: https://img.shields.io/badge/Astro-FF5D01?style=for-the-badge&logo=astro&logoColor=white
[Astro-url]: https://astro.build/
[React.js]: https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[React-url]: https://reactjs.org/
[TailwindCSS.com]: https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white
[Tailwind-url]: https://tailwindcss.com
[Supabase.com]: https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white
[Supabase-url]: https://supabase.com/
[Clerk.com]: https://img.shields.io/badge/Clerk-000000?style=for-the-badge&logo=clerk&logoColor=white
[Clerk-url]: https://clerk.com/
