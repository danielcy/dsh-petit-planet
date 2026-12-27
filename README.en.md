# dsh-petit-planet

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin for *Petit Planet* (《星布谷地》).

English | [简体中文](README.md)

> Bring the game's profile archive, codex, guides, market data and workshop map editor into the DSH right sidebar — plus a **谷地助理** workspace where the Agent queries and edits all of it through tools.

![谷地助理 chat](images/assistant-chat.png)

## Highlight: 谷地助理 (the game assistant)

After the plugin is enabled, DSH prepares a workspace named **谷地助理** (`$DSH_HOME/planet_assistant`) and writes a managed block into its `AGENTS.md`. It is still a general-purpose Agent session with the game context, so it knows which tools to use and when.

- **Query the codex and wiki directly**: search 3051 entries, read entry details, browse by category, or refresh the local codex snapshot.
- **Read guides directly**: flower breeding, fishing, money making and Starsea travel; the Agent and the panel read the same data.
- **Read Starsea data directly**: look up public star codes and prices from the Starsea market, 格连商店, consignment and blueprints by item name.
- **Edit the workshop map by conversation**: the Agent runs scripts in the PetitMaker editor through tools; calling them opens the workshop page automatically. Keep the page open to continue editing, and failed scripts roll back.
- **12 Agent tools**: codex, guides, online data and workshop capabilities are all exposed as `planet_*` tools, not only as sidebar UI.

Try these in the 谷地助理 workspace:

- "Which planets are currently selling Dragon Blood Wood?"
- "What is the best way to build a fishing pond?"
- "Design a 格连商店 and a surrounding plaza at the station entrance, then update the workshop map."

### Guide Q&A

![Guide Q&A](images/guide-qa.png)

### Edit the workshop map by conversation

![Workshop](images/workshop.png)

### Codex and market

<img src="images/codex.png" alt="Codex" width="360"> <img src="images/online.png" alt="Market" width="360">

## Features

The plugin adds one panel with five tabs to the DSH right sidebar.

### Profile

- Bind a miHoYo account by scanning a QR code in the miHoYo app, or paste a cookie manually if scanning is unavailable.
- Shows stay days, the Luca tree level, neighbors, housing score and codex progress, plus the neighbor roster.
- A failing section does not break the whole panel; an expired login guides you to bind again.
- One DSH installation holds one binding. The login is stored locally. Starsea lookups do not need an account; the 好星友市集 reuses the same binding.

### Codex

- The bundled baseline has 3051 entries (3033 items and 18 neighbors) in 11 categories: furniture, outfits, makeup, hairstyles, creatures, plants, dishes, Luca fruits, sundries, planting materials and neighbors.
- Keyword search, category/subcategory filters and entry details, including cooking slots, purchase/sale prices, gather locations and neighbor preferences.
- Data merges the `planet_wiki` public-test codex, the BWIKI codex and game data. Refresh the local overlay through the panel or the `planet_codex_refresh` tool, or reset to the bundled baseline.
- The codex answers "what exists in the game"; no account binding is required. "How is my character doing" belongs to the profile tab.

### Guides

Four modules, shared with the Agent tools:

- **Flower breeding**: color ladders, recipes, self-crosses, breeding chains and layouts for 14 flower species.
- **Fishing master**: unlock chain, fish spots for five water types, pond setup parameters, high-value fish and dish buffs.
- **Money making**: daily order, one-time early income, repeatable loops and long-term routes.
- **Starsea travel**: unlock, zones, regions and islands, with island output for normal, rich and bounty states.

### Market

- **好星友市集** (default): reuses the miHoYo binding from Profile to show your current crops, seeds and 格连商店 goods, with the official crop and shop boards and refresh countdowns below.
- **One-click publishing**: after preview and confirmation, share the whole board's crops, seeds and store goods to both the official 好星友市集 and 星布终端. Each target reports its own result; failures and unknown outcomes are not retried automatically.
- **Starsea market / 格连商店 / consignment / blueprints / wishlist**: read-only public data from 星布终端 ([xbgdtool.com](https://xbgdtool.com)); search by 8-character star code or item name for planets, prices, notes and update times.
- The wishlist is a local list: mark items, then opening Market or refreshing checks whether 格连商店 or consignment has them.
- The 好星友市集 integration uses a non-public event-page API and may change with official updates; published content is public, so preview before confirming. 星布终端 data is community-maintained and not official; a star code may be closed by its owner. Only the China server is covered today.

### Workshop

- A DSH edition of the open-source [PetitMaker](https://github.com/Stry233/PetitMaker), with 2D/3D viewing and editing of planet layouts.
- It sits beside the profile, codex, guides and market tabs as the fifth panel section.
- 谷地助理 can read and write the map through `planet_workshop_guide` and `planet_workshop_run_script`. Scripts only edit the map — no app actions or commands — and roll back on failure.

## Agent tools

Enabling the plugin registers 12 tools in DSH:

| Tool | Purpose |
| --- | --- |
| `planet_codex_search` | Search the codex by keyword, category or subcategory; dishes can also be searched by ingredient or old name |
| `planet_codex_entry` | Read one entry in full (cooking slots, prices, locations, neighbor preferences, and more) |
| `planet_codex_catalog` | List categories, entry counts, subcategories and snapshot version |
| `planet_codex_refresh` | `start` a background codex refresh, poll it with `status`, or `reset` the local overlay |
| `planet_flower_guide` | Look up a species' recipes, a color's breeding chain, or the result of crossing two colors |
| `planet_flower_rules` | Read the general breeding rules and the five planting layouts |
| `planet_fishing_guide` | Look up fishing unlocks, fish spots, pond parameters, high-value fish and collection milestones |
| `planet_dough_guide` | Look up the money-making daily order, one-time income, loops and long-term routes |
| `planet_starsea_guide` | Look up Starsea rules, region summaries and island output for the three states |
| `planet_online_codes` | Look up star codes and prices for 格连商店, consignment and the Starsea market by item name |
| `planet_workshop_guide` | Read workshop script syntax, rules and the capability catalog |
| `planet_workshop_run_script` | Run an edit script in the workshop map editor (rolls back on failure) |

The managed `AGENTS.md` block in the 谷地助理 workspace explains these tools and their caveats. Other sessions can call them too; whether they can depends on the Agent tool permissions in DSH.

## Installation

Requirements:

- DeepSeek Harness `>=0.3.0-rc.1` (declared in `engines.dsh`)
- Node.js `>=20`
- A Web profile with the right sidebar

Install from npm:

```sh
dsh plugin add dsh-petit-planet
```

If the version was published less than 24 hours ago, DSH may not select it automatically — pin it explicitly:

```sh
dsh plugin add dsh-petit-planet@0.2.0
```

Or install directly from GitHub (the repository commits the built `lib/`):

```sh
dsh plugin add github:danielcy/dsh-petit-planet
```

Local development install:

```sh
git clone https://github.com/danielcy/dsh-petit-planet.git
cd dsh-petit-planet
npm install
npm run build
dsh plugin add .
```

After installation, open the 「星布谷地」 panel in the DSH right sidebar; the 谷地助理 workspace appears in the workspace list. The first workshop tool call opens the workshop page automatically.

## Data sources and disclaimers

- This is an unofficial player tool, not affiliated with miHoYo or the game's official team. In-game names and images belong to their respective rights holders.
- Codex data comes from the `planet_wiki` public-test codex, the BWIKI codex and game data. Guide recipes, pond parameters and prices come from community collections or player measurements; they can change between versions — trust the game.
- The 好星友市集 integration uses a non-public event-page API and reuses the existing binding; the short-lived event credential stays in host memory.
- Starsea data comes from 星布终端 (xbgdtool.com), maintained by the player community, not official.
- Publishing to 好星友市集 exposes content publicly under your account; review the preview before confirming. Publishing to 星布终端 is an anonymous public write.
- Character data is read through miHoYo APIs, and the login stays on your machine. The plugin never uploads your credentials.

## Development

```sh
npm install
npm run build      # builds lib/host.js, lib/client.js and the workshop page
npm test           # runs the node:test suite
```

- Domain vocabulary lives in [CONTEXT.md](CONTEXT.md); architecture decisions live in [docs/adr/](docs/adr/).
- Workshop page build notes are in [tools/petit-workshop/README.md](tools/petit-workshop/README.md).

## License

The project's own code is [MIT](LICENSE).

The workshop page includes assets from [PetitMaker](https://github.com/Stry233/PetitMaker), licensed under FSL-1.1-ALv2 with upstream notices preserved. See [vendor/petitmaker/LICENSE](vendor/petitmaker/LICENSE) and [vendor/petitmaker/NOTICE](vendor/petitmaker/NOTICE).
