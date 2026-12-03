# TYPEWELD — Letterpress Word-Tempering Game

[![make.fun competition](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/c/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/MakeFunWithSuuto/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-202612030554/rank.svg)](https://make.fun/c/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/MakeFunWithSuuto/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-202612030554/reward.svg)](https://make.fun/c/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

**TYPEWELD** is a self-contained, offline browser word game built for [make.fun](https://make.fun/c/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

## Core Wordplay Twist
- **Inherit & Temper Heat**: Keep 2+ letters from the current press word in any order. Kept letters gain Heat (`1x → 2x → 3x → 4x`) to multiply your word score.
- **Forge 5 Mutations**: Spend 1+ tiles from your 8-tile Type Case to weld a new English word (`SWAP`, `GROW`, `TRIM`, `RECAST`, `WELD`).
- **Quench Bursts & Press Orders**: Drop a Hot (`3x`) or Molten (`4x`) letter to trigger a Quench Burst (`+140`/`+260`) and forge a Brass Wild `★` slug, while stamping 12 named Press Orders for bonus points, Ink Tokens, and extra turns.

## Play Locally
```bash
node serve.ts
# Open http://localhost:8080 in desktop Chrome
```

## Build Dossier Output
```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
