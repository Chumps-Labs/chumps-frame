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

Then open <http://127.0.0.1:5173/films>. Keep the window open; Ctrl+C stops what it started. If the engine or the app ever ends by itself, it is started again, and a film that was being made goes on from what was already done; if a chat says it stopped, write "continue". Logs are in `.local/`. On Windows you can also double-click `start-chumps.bat`.

No database is needed: films are saved as files in `.local/films/`.

## Who plans the film

Pick it with the button beside the format, in the message box. Under each AI you choose its **model** and how hard it **reasons**. Each browser remembers its own choice, and a film keeps the AI and the model it was sent with, whatever you pick for the next one. Settings has the same choices, and shows what each AI needs.

| Choice | What to do once | Cost |
| --- | --- | --- |
| Qwen on this PC | `npm run local -- --qwen`, or start your llama.cpp server on port 8081 | Free, private |
| ChatGPT plan | Install [Codex](https://github.com/openai/codex), then `codex login` | Your plan's usage |
| Claude plan | Install Claude Code, then `claude auth login` | Your plan's usage |
| Antigravity plan | Install Google Antigravity's command line, then `agy login` | Your plan's usage |
| OpenCode plan | Install [OpenCode](https://opencode.ai), then `opencode auth login` | Your plan's usage |
| Your own API key | Pick it in the menu, choose the service (OpenAI, Anthropic, Google, OpenRouter, Groq, DeepSeek, xAI, Mistral or your own server), paste the key, pick a model | That service's price |
| Claude Code with a custom endpoint | Shown only if your Claude Code settings point to another service, such as OpenRouter | That service's price |
| Demo, no AI | Nothing | Free |

The plans are used only as models: their tools are switched off, and your own settings for them are not read for the Claude plan. API keys stay in `.local/ai.json` on your computer.

## Making a film

1. **Send** your words, with a link, screenshots or a photo of the product if you have them. The engine captures your website, the AI marks the buttons in your screenshots, and a photo on a plain background becomes the product in 3D, with its own label and colours.
2. **Check the storyboard.** Each picture is a real frame from the engine. Edit words and lengths, reorder or remove shots; the pictures redraw without asking the AI. The Brand tab has your name, colours and logo.
3. **Ask for changes** in the chat, in any words: "can't see the bowl", "make it 10 sec", "other line at the end", "make it vertical". The AI sees the film you saw and remembers what you asked for before. Picking another style and sending a word does the same film in that style. Every change is a version: "Restore" brings an older one back whole, with the style and the things it was made of. Under each message you sent there are buttons to copy it, to change it and send it again, to go back to before it, or to fork: go on from there in a film of its own, with files of its own.
4. **Render the film**, or a quick draft without motion blur, then download it.

While it works, the chat shows every step, a progress bar, the time left and what the model is doing. Estimates show before you send and before you render, and learn from your computer's own times (`.local/studio/timings.json`). A film goes on being made when you open another one or close the page.

**Several at once.** The AI on this computer makes one film at a time; the next one waits for it. Films by a plan or a key are made beside it, two at a time, and the engine leaves some of the computer's memory for you.

**Launch films.** The AI has every idea: it directs the film, designs its things in 3D, films them, and looks at every shot before you do, to put right what does not work. The style you pick decides how it is made: the six house styles (drawn, sewn, printed, built, poured, machined), or one of 22 more, such as chalkboard, manga, neon sign, stained glass, paper lantern, blueprint or pixel game. A local model gets the work a page at a time, the others as a few large questions. Ask any of them for a change in any words; only what it touches is done again.

**Limits.** When a plan says it has had enough for now, the app waits and goes on by itself. If the wait is long it stops and tells you how long; everything made so far is kept, and "continue" goes on from there, with the same AI or another. The same goes for a film you stopped yourself.

**Reading.** Every shot is looked at before you see the storyboard, and words that could not be read are put right. A render is never refused for them.

**Stories and scripts.** Ask for a story ("in this town...") and the AI writes it, with a narrator, small built figures and a turn at the end; paste a script (names with lines under scene headings) and it is filmed as written, every line kept. Both can be told in any style. A template pasted with its blanks still in it (`[PRODUCT NAME]`) is asked about before anything is made.

## Films and projects

The list on the left keeps every film with its whole chat. Right-click one, or press its **…**, to rename, pin, duplicate, archive or delete it, or to move it to a project. `F2` renames the film in focus, and `Ctrl+K` searches by name of film or project.

A **project** holds the films of one brand. Give it notes (what you sell, who it is for, words never to use) and pictures of the product, and every new film in it starts with them.

Deleting a film removes its chat, its versions and the videos kept with it, for good. Archiving only puts it away. Deleting a project keeps its films.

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
| `npm run local` | Start the engine and the app, built first if its code has changed (`-- --qwen` also starts local Qwen, `-- --dev` uses Next's developer mode) |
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
| `CHUMPS_CODEX_MODEL` | A model for the ChatGPT plan, whatever is picked in the app |
| `NEXT_PUBLIC_SITE_URL` | Public address, for social sharing links |

The launcher also reads `FRAME_PORT`, `CHUMPS_MOTION_REPO`, `CHUMPS_QWEN_SCRIPTS` and `MGS_CHROME`. It keeps the engine's work in `.local/motion/`, and your projects in `.local/film-projects/`.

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
2. Each step is a Chumps Motion command (`new`, `brand`, `screenshot`, `brief`, `cloud` or `local`, `check`, `fix`, `storyboard`, `render`), run over its HTTP API.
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
