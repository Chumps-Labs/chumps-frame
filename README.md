# Chumps Motion Lab

Turn a sentence, a link or a few screenshots into a short launch film. You describe the film, the app writes a storyboard, and your browser renders a 1080p video with sound.

The app runs in **demo mode**: a rule-based planner writes the storyboards, and no AI service or API key is needed. Live mode, which would use the separate motion engine, is not connected yet.

## Quick start

You need:

- [Node.js](https://nodejs.org) 20.9 or newer
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), running, or your own PostgreSQL

```bash
git clone https://github.com/Chumps-Labs/chumps-frame.git
cd chumps-frame
npm install
cp .env.example .env
npm run db:up
npm run dev
```

In Windows PowerShell, `cp` works as written. In Command Prompt, use `copy .env.example .env`.

Open <http://localhost:3000>. The database tables are created the first time the server starts.

**Using your own PostgreSQL?** Skip `npm run db:up` and set `DATABASE_URL` in `.env`.

**No database?** The site still runs and films still render, but nothing is saved.

## Pages

| Address | What it is |
| --- | --- |
| `/` | Landing page |
| `/films` | Dashboard, where films are made |
| `/films/<id>` | One saved film |
| `/kit` | Every interface component on one page, for development |
| `/api/health` | Returns `{"ok":true}` when the database is reachable |

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Make a production build |
| `npm start` | Run the production build |
| `npm run lint` | Check the code with ESLint |
| `npm run typecheck` | Check the types with TypeScript |
| `npm run db:up` | Start PostgreSQL in Docker |
| `npm run db:down` | Stop PostgreSQL and keep its data |
| `npm run db:generate` | Write a migration after changing `src/db/schema.ts` |

New migrations in `drizzle/` are applied when the server starts.

## Settings

Settings live in `.env`, which git ignores. [`.env.example`](.env.example) lists all of them.

| Name | Needed | What it is |
| --- | --- | --- |
| `DATABASE_URL` | To save films | PostgreSQL address |
| `NEXT_PUBLIC_SITE_URL` | In production | Public address, used for social sharing links |
| `MGS_API_URL` | No | Motion engine address. Default `http://127.0.0.1:5110` |
| `MGS_MODEL_URL` | No | Planning model address. Default `http://127.0.0.1:8081` |

The password in `.env.example` is for the local Docker database only, which accepts connections from your machine alone. Use a different one anywhere else.

## Folders

```text
drizzle/           Database migrations
public/
  fonts/           Interface fonts, film fonts and their licences
  mascot/          Still renders of the mascot
  video/           Landing page films in AV1 and H.264, with stills
src/
  api/             Browser client, shared types and file storage
    mock/          Demo planner: storyboards, looks and typed changes
  app/             Next.js pages and API routes
  dashboard/       The film-making screen and its state
  db/              Database connection, tables and migration runner
  film/            Film renderer, player, sound and video export
  landing/         Landing page sections
  mascot/          The Three.js mascot
  presets/         The six house styles
  server/          Server-only code: saving films, reading links, validation
  styles/          Design tokens and shared CSS
  ui/              Reusable interface components
```

## How a film is made

1. The dashboard sends your words, link and pictures to `src/api/mgsApiClient.ts`.
2. If there is a link, the server reads the page (`src/server/readSite.ts`). Private addresses are refused.
3. The planner in `src/api/mock/` writes a storyboard and checks that each shot can be read in time.
4. `src/film/render.ts` draws each frame on a canvas. The preview and the exported file use the same code.
5. `src/film/encode.ts` makes the video in the browser: MP4 where supported, otherwise WebM.

Storyboards, messages and versions are saved in PostgreSQL. Finished video files stay in the browser that made them.

## Tap feedback

Buttons, sliders and stickers click like an editing desk, and phones that support it buzz. Turn it off in the dashboard under Settings, Sound, Tap feedback.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Three.js, GSAP, Zustand, Drizzle ORM, PostgreSQL and Mediabunny.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "The database could not be brought up to date" in the terminal | Start Docker Desktop, run `npm run db:up`, then restart the server |
| `DATABASE_URL is not set` | Copy `.env.example` to `.env`, then restart the server |
| Port 5432 is already in use | Change `127.0.0.1:5432:5432` in `docker-compose.yml` to `127.0.0.1:5433:5432`, and use port 5433 in `DATABASE_URL` |
| Port 3000 is already in use | `npm run dev -- --port 3001` |

## Before you host it

This is an early version. There is no sign-in, no usage limit and no way to delete a film yet, so run it locally or behind your own access control.

## Licence

The code is under the [MIT licence](LICENSE). The fonts have their own open licences, listed in [`public/fonts/LICENSES.txt`](public/fonts/LICENSES.txt).
