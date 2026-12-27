# Shipped

A card for your GitHub README that says what you recently built, in plain sentences. There are no stars, streaks or grades on it, and it updates itself.

**[Make your card](https://shipped.pavlin-patrik.workers.dev)**

<a href="https://shipped.pavlin-patrik.workers.dev/u/PatrikPavlin">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://shipped.pavlin-patrik.workers.dev/shipped/PatrikPavlin.svg?theme=dark">
    <img alt="What PatrikPavlin recently shipped" src="https://shipped.pavlin-patrik.workers.dev/shipped/PatrikPavlin.svg?theme=light">
  </picture>
</a>

This one is live.

## Use it

Open [the website](https://shipped.pavlin-patrik.workers.dev), enter your GitHub username, pick a look and copy the code. It looks like this:

```markdown
[![What I recently shipped](https://shipped.pavlin-patrik.workers.dev/shipped/USERNAME.svg)](https://shipped.pavlin-patrik.workers.dev/u/USERNAME)
```

Clicking the card opens a page with up to 24 pieces of work, each linked to GitHub.

| Option      | Values                                                              | Default         |
| ----------- | ------------------------------------------------------------------- | --------------- |
| `theme`     | `auto`, `light`, `dark`, `midnight`, `sunset`, `forest`, `lavender` | `dark`          |
| `accent`    | A hex colour without the `#`, such as `ff66cc`                      | The theme's own |
| `size`      | `full` (840 pixels wide), `compact` (420 pixels wide)               | `full`          |
| `ai`        | `on`, `off`                                                         | `on`            |
| `animation` | `on`, `off`                                                         | `on`            |

For example: `/shipped/USERNAME.svg?theme=midnight&size=compact`

`auto` follows the viewer's device. To follow the theme they chose on GitHub, use the code from the website, which has one picture for light and one for dark.

<img alt="The midnight theme in the compact size" src="docs/card-midnight.svg"> <img alt="The sunset theme in the compact size" src="docs/card-sunset.svg">

<img alt="The forest theme in the compact size" src="docs/card-forest.svg"> <img alt="The lavender theme in the compact size" src="docs/card-lavender.svg">

## What goes on the card

1. Releases of your own public projects, and your merged pull requests in any public project.
2. If those don't fill the card, commits you pushed straight to your own projects.
3. If there is still room, upkeep such as refactoring.

Only work from the last year counts. Merges, version bumps and titles such as "wip" are left out, and private work is never shown.

## How it works

```mermaid
flowchart LR
  readme[README] --> worker[Cloudflare Worker]
  worker --> db[(D1 database)]
  worker -- "at most every 4 hours per person" --> github[GitHub API]
  worker -- "once per piece of work" --> ai[AI]
```

- **Fast:** cards come from the database. Old ones are refreshed in the background, so nobody waits for GitHub or the AI.
- **Never broken:** if GitHub is down, the last card stays. If the AI fails, the sentence is made from the original title by simple rules.
- **Checked:** an AI sentence is dropped if it is too long, has a link, or has a number that isn't in the original.
- **Cheap:** each AI sentence is saved and reused, a first visit only writes the six on the card, and there are limits on AI calls and new lookups.

## Run your own

You need Node 22.19 or later, a free [Cloudflare account](https://dash.cloudflare.com/sign-up) and a [GitHub token](https://github.com/settings/personal-access-tokens/new). Give the token public read-only access and add no permissions.

```sh
npm install
npx wrangler login
npm run deploy
npx wrangler secret put GITHUB_TOKEN
```

The deploy creates the database and prints the address of your site.

This button does the same from the browser:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/PatrikPavlin/Shipped)

### Choose who writes the sentences

| Setup                                                          | Writer                | Cost                                                                             |
| -------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------- |
| As it is                                                       | Cloudflare Workers AI | Free up to Cloudflare's daily allowance, then plain sentences until the next day |
| With a Claude key: `npx wrangler secret put ANTHROPIC_API_KEY` | Claude                | Billed to your Anthropic account                                                 |
| Without the `ai` line in `wrangler.jsonc`, and no key          | Simple rules, no AI   | Free                                                                             |

These can be set under `vars` in `wrangler.jsonc`:

| Name               | Meaning                      | Default                                    |
| ------------------ | ---------------------------- | ------------------------------------------ |
| `AI_DAILY_LIMIT`   | The most AI calls in one day | `200`                                      |
| `CLAUDE_MODEL`     | The Claude model             | `claude-opus-5-6`                          |
| `WORKERS_AI_MODEL` | The Workers AI model         | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |

## Develop

```sh
cp .dev.vars.example .dev.vars   # then paste in your GitHub token
npm run dev
npm test
npm run check
```

Workers AI is off in local development, so you see the plain sentences unless you add `ANTHROPIC_API_KEY` to `.dev.vars`.

## API

| Address                      | Answer                                         |
| ---------------------------- | ---------------------------------------------- |
| `/shipped/USERNAME.svg`      | The card                                       |
| `/u/USERNAME`                | The public page                                |
| `/api/shipped/USERNAME.json` | The same work as JSON, usable from any website |

## Licence

Made by [Patrik Pavlin](https://github.com/PatrikPavlin). [MIT](LICENSE). The font is JetBrains Mono, under the [Apache License 2.0](public/fonts/LICENSE.txt).
