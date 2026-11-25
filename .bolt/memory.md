# Project memory

## Product intent & audience

- AI-powered story-to-animation creation studio; users create projects, write/edit stories, break them into episodes, design characters, and generate animation prompts.
- Includes studios: Story Studio, Episode Studio, Character Studio, Animation Prompts; plus a Dashboard, Header, and Provider Settings.
- Target users are creators who generate prompts for AI image/scene generation and may download scene images.
- A server-side provider proxy handles AI API calls (already deployed separately).

## Brand personality & voice

- User expects production-grade, polished UI; detail-oriented and specific about exact styling rules.
- User communicates directly and wants precise adherence to stated requirements.

## Visual design & UX direction

- **Primary action buttons (green pill):** exact pattern — `inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 px-5 py-2.5 text-xs font-bold` (or height variants `h-9 px-5` / `h-10 px-5`). Icon + text must stay on a single row, never wrap, never squish in flex containers.
- **Secondary/small buttons** (Cancel, filter chips, scene toggles, nav pills, header search): intentionally use `px-3 py-1.5` — do not resize these to match primary buttons.
- A shared `Button` component exists; new primary actions should use it rather than ad-hoc classes.
- Studios and dashboard use card/section-based layouts with header rows containing title + primary action button.
- Framework: Vite + React, Tailwind CSS, Lucide React icons, `@/` path alias → `src/`.

## Decisions, constraints & rationale

- **Button standardization:** All green primary action buttons across Dashboard, StoryStudio, EpisodeStudio, CharacterStudio, AnimationPrompts, and ProviderSettings were unified to the exact CSS pattern above to fix fat/oversized, tiny/undersized, and text-wrapping/overflow issues.
- **Provider swap:** Kilo Code fully replaced with Z.AI (GLM) in both client Provider Settings and server-side provider proxy. Z.AI uses a GLM model ID + Z.AI API key configured in Settings → Providers.
- No extra UI/icon packages beyond lucide-react and Tailwind unless explicitly requested.

## Open questions & assumptions

- Exact list of Z.AI/GLM model IDs available is not confirmed; user enters their own.
- Whether additional AI providers beyond Z.AI are still configured or needed is unconfirmed.
- Full app feature roadmap beyond story/episode/character/animation-prompt studios is not yet documented.