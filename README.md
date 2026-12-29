# Chumps Frame

The chat app for [Chumps Motion](https://github.com/ParthVarekar/Motion_Graphics). Describe your product, paste its link or add screenshots, and an AI plans a launch film. The engine draws the storyboard, you edit it, and it renders the MP4 with sound.

You choose who plans it: a free model on your own computer, your Claude or ChatGPT plan, or any API key.

## Quick start

You need:

- [Node.js](https://nodejs.org) 24 or newer and [FFmpeg](https://ffmpeg.org)
- The Chumps Motion repository, next to this one as `motion_saas`, or set `CHUMPS_MOTION_REPO` to its folder
- At least one AI from the table below

```powershell
npm install
npm run local
```

Then open <http://127.0.0.1:5173/films>. Keep the window open; Ctrl+C stops what it started. Logs are in `.local/`. On Windows you can also double-click `start-chumps.bat`.

No database is needed: films are saved as files in `.local/films/`.

## Who plans the film

Pick it with the button beside the format, in the message box. Settings shows what each one needs.

| Choice | What to do once | Cost |
| --- | --- | --- |
| Qwen on this PC | `npm run local -- --qwen`, or start your llama.cpp server on port 8081 | Free, private |
| ChatGPT plan | Install [Codex](https://github.com/openai/codex), then `codex login` | Your plan's usage |
| Claude plan | Install Claude Code, then `claude auth login` | Your plan's usage |
| Your own API key | Settings: address, model and key of any OpenAI-style service | That service's price |
| Claude Code with a custom endpoint | Shown only if your Claude Code settings point to another service, such as OpenRouter | That service's price |
| Demo, no AI | Nothing | Free |

Claude and ChatGPT are used only as models: their tools are switched off, and your own settings for them are not read for the Claude plan. API keys stay in `.local/ai.json` on your computer.

## Making a film

1. **Send** your words, with a link or screenshots if you have them. The engine captures your website, a model that can see marks the buttons in your screenshots, and the AI plans the shots.
2. **Check the storyboard.** Each picture is a real frame from the engine. Edit words and lengths, reorder or remove shots; the pictures redraw without asking the AI. The Brand tab has your name, colours and logo.
3. **Ask for changes** in the chat, such as "add a line about offline mode before the end".
4. **Render the film**, or a quick draft without motion blur, then download it.

The styles **Draw it**, **Sew it**, **Print it** and **Build it** are drawn shot by shot by the AI. They take much longer (often 15 minutes or more) and use more of your plan. To change a drawn shot, ask "shot 2: bigger letters". **Pour it**, **Machine it** and **My own style** use the engine's built-in shots and take a minute or two.

## Pages

| Address | What it is |
| --- | --- |
| `/` | Landing page |
| `/films` | The film maker |
| `/films/<id>` | One saved film |
| `/kit` | Every interface component on one page, for development |
| `/api/health` | `{"ok":true}` when the app can save films |

## Commands

| Command | What it does |
| --- | --- |
| `npm run local` | Start the engine and the app (`-- --qwen` also starts local Qwen) |
| `npm run dev` | Start only the app |
| `npm run build` | Make a production build |
| `npm start` | Run the production build |
| `npm run lint` | Check the code with ESLint |
| `npm run typecheck` | Check the types with TypeScript |
| `npm run db:up` / `db:down` | Start or stop PostgreSQL in Docker, only for `FRAME_STORE=postgres` |
| `npm run db:generate` | Write a migration after changing `src/db/schema.ts` |

## Settings

All optional. They live in `.env`, which git ignores; [`.env.example`](.env.example) lists them.

| Name | What it is |
| --- | --- |
| `FRAME_STORE` | `postgres` keeps films in the database at `DATABASE_URL` instead of files |
| `MGS_API_URL` | Engine address. Default `http://127.0.0.1:5110` |
| `MGS_MODEL_URL` | Local model address. Default `http://127.0.0.1:8081/v1` |
| `FRAME_DATA_DIR` | Where the app keeps films and settings. Default `.local` |
| `CHUMPS_CODEX_MODEL` | A model for the ChatGPT plan instead of Codex's default |
| `NEXT_PUBLIC_SITE_URL` | Public address, for social sharing links |

The launcher also reads `FRAME_PORT`, `CHUMPS_MOTION_REPO`, `CHUMPS_QWEN_SCRIPTS` and `MGS_CHROME`. It keeps the engine's projects in `.local/motion/`.

## Folders

```text
src/
  api/             Browser client and shared types
    mock/          Demo planner, used without an AI
  app/             Pages, and the API routes (api/studio, api/llm, api/films)
  dashboard/       The film-making screen and its state
  db/              Database connection, only for FRAME_STORE=postgres
  film/            The Demo's canvas renderer, player and export
  landing/         Landing page sections
  mascot/          The Three.js mascot
  presets/         The six house styles
  server/          Saving films, reading links, validation
    studio/        Engine client, AI providers, model bridge and film runs
  styles/, ui/     Design tokens and reusable components
```

## How a film is made

1. The browser sends your request to `/api/studio/runs`, which works through the steps and reports them.
2. Each step is a Chumps Motion command (`new`, `brand`, `screenshot`, `brief`, `plan`, `check`, `fix`, `storyboard`, `render`), run over its HTTP API.
3. When the engine asks a model, it calls this app's model bridge (`/api/llm/<private token>/v1`), which answers with the AI you chose. A token works only while its run is going.

## Tap feedback

Buttons, sliders and stickers click like an editing desk, and phones that support it buzz. Turn it off in the dashboard under Settings, Sound, Tap feedback.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Three.js, GSAP, Zustand, Drizzle ORM, Mediabunny and Chumps Motion.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Engine off" in the status bar | Run `npm run local`; see `.local/motion.log` |
| An AI shows "Not signed in" | Run the command shown beside it, then "Check again" |
| Qwen "Not running" | `npm run local -- --qwen` |
| A change to styles does not show | Stop the app, delete `.next/dev`, start again |

## Before you host it

This is a tool for your own computer. The engine and AI routes answer only requests made from the same computer, there is no sign-in, and it uses your own AI accounts. Do not put it on the internet as it is.

## Licence

The code is under the [MIT licence](LICENSE). The fonts have their own open licences, listed in [`public/fonts/LICENSES.txt`](public/fonts/LICENSES.txt).
