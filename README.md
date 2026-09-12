<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=timeGradient&height=200&section=header&text=%20CELESLIB&fontSize=60&animation=fadeIn&fontAlignY=35" width="100%" alt="Header" />
  
  <h3 align="center">
    <img src="https://readme-typing-svg.herokuapp.com?font=Fira+Code&weight=600&size=24&pause=1000&color=3ECF8E&center=true&vCenter=true&width=500&lines=Next-Gen+Web+Novel+Platform;Lightning+Fast+Reader;Built+on+the+Edge+with+Astro;Read+Your+Favorite+Novels" alt="Typing SVG" />
  </h3>

  <p align="center">
    <strong>A high-performance, responsive platform for reading and managing web novels, built on the edge.</strong>
    <br />
    <br />
    <a href="#features"><strong>Explore Features</strong></a>
    ·
    <a href="#getting-started"><strong>Getting Started</strong></a>
    ·
    <a href="#architecture"><strong>Architecture</strong></a>
  </p>

  <p align="center">
    <img src="https://img.shields.io/badge/License-MIT-3ECF8E?style=for-the-badge" alt="License" />
    <img src="https://img.shields.io/badge/Status-Private_Repo-FF5D01?style=for-the-badge" alt="Status" />
  </p>
</div>

<hr />

## About The Project

**Celeslib** isn't just another reader. It's built for speed, designed with a dark-mode first aesthetic, and engineered to deliver content seamlessly. We use modern web primitives to ensure lightning-fast page loads and a premium reading experience regardless of the device.

### Built With

Our stack is carefully chosen to provide maximum performance and an incredible developer experience:

| Technology | Description |
| --- | --- |
| [![Astro][Astro.build]][Astro-url] | **Astro**: For lightning-fast static site generation and edge rendering. |
| [![React][React.js]][React-url] | **React**: Powering complex, interactive UI components seamlessly. |
| [![TailwindCSS][TailwindCSS.com]][Tailwind-url] | **Tailwind CSS**: Rapid, utility-first styling for a gorgeous dark-mode UI. |
| [![Supabase][Supabase.com]][Supabase-url] | **Supabase**: Open source Firebase alternative for robust data management. |
| [![Clerk][Clerk.com]][Clerk-url] | **Clerk**: Secure and modern authentication, out of the box. |

## Features

- **Edge-Rendered Speed:** Pages load instantly thanks to Astro's edge capabilities.
- **Dark-Mode First:** A stunning, eye-friendly reading experience designed for the night owls.
- **Fully Responsive:** Looks and works flawlessly on desktop, tablet, and mobile.
- **Secure Authentication:** User data is protected with Clerk.
- **Seamless Library Management:** Track, manage, and read your novels with a smooth UI.

## AI Agent Onboarding

This repository is designed to be highly friendly to AI assistants (like Cursor, Copilot, or Antigravity). 
If you are an AI agent starting a new task, **you must read `.agents/ONBOARDING.md` first** to understand the project's core rules, custom skills, workflows, and strict architectural guardrails.


## Architecture

```text
├── public/                 # Static assets (images, fonts, etc.)
├── src/
│   ├── components/         # Reusable UI elements (Astro & React)
│   ├── layouts/            # Page wrappers and global layouts
│   ├── pages/              # File-based routing (Admin, Library, etc.)
│   └── lib/                # Utilities, Supabase client, and types
├── package.json
└── astro.config.mjs
```

## Getting Started

To get a local copy up and running, follow these simple steps.

### Prerequisites
- Node.js (v18 or higher recommended)
- npm, yarn, or pnpm

### Installation

1. Clone the repo
   ```sh
   git clone https://github.com/whis-e/whishiwasomkegas.git
   ```
2. Install NPM packages
   ```sh
   npm install
   ```
3. Configure your environment variables in `.env` based on `.env.example`.
4. Start the development server
   ```sh
   npm run dev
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
