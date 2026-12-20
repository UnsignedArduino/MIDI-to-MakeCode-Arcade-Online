# MIDI-to-MakeCode-Arcade-Online

An online version of https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade
to convert a MIDI file to a MakeCode Arcade song!

Currently deployed on Cloudflare at
https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade

# Install

1. Have `nodejs` (v26.15.1) and `pnpm` (12.30.0).
2. Clone this repo.
3. `pnpm install` to install dependencies.
4. Set up optional
   [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/).

# Development

`pnpm run dev` to start a dev serve.

Before commit, make sure to check everything with Biome (`pnpm run check` /
`pnpm run check:fix`).

# Build and serve

`pnpm run build` and `pnpm run preview` to build and preview the build outputs.

To include
[Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/),
copy `.env.example` to `.env` and set `CF_WEB_ANALYTICS_TOKEN` before building.
Without it, the build has no analytics.

`pnpm run deploy` to run a manual deploy to Cloudflare Workers with static
assets.
