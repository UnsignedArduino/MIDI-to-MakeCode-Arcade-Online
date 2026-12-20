# MIDI-to-MakeCode-Arcade-Online

An online version of https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade
to convert a MIDI file to a MakeCode Arcade song!

Currently deployed on Cloudflare at
https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade

# Install

1. Have `nodejs` (v26.15.1) and `pnpm` (12.30.0).
2. Clone this repo.
3. `pnpm install` to install dependencies.

# Development

`pnpm run dev` to start a dev serve.

Before commit, make sure to check everything with Biome (`pnpm run check` /
`pnpm run check:fix`).

# Build and serve

`pnpm run build` and `pnpm run preview` to build and preview the build outputs.

`pnpm run deploy` to run a manual deploy to Cloudflare Workers with static
assets.
