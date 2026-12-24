# Credits

What in LineLess came from somebody else. Versions are the ones installed on Dec 23, 2026.

## Code

| Package | Version | License | Used for |
| --- | --- | --- | --- |
| next, eslint-config-next | 16.5.3 | MIT | The web framework and its code checks |
| react, react-dom | 19.3.0 | MIT | The screens |
| react-is | 19.3.1 | MIT | Needed by the charts |
| tailwindcss, @tailwindcss/turbopack | 4.3.3 | MIT | Styling |
| shadcn, @base-ui/react | 4.23.0, 1.9.0 | MIT | Starting point for the button and card in `src/components/ui` |
| cn, tw-animate-css | 0.5.1, 1.4.0 | MIT | Small styling helpers |
| class-variance-authority | 0.7.1 | Apache-2.0 | Button styles |
| lucide-react | 1.66.0 | ISC | Icons |
| recharts | 3.10.1 | MIT | Charts on the owner page |
| qrcode.react | 4.2.0 | ISC | QR codes |
| @upstash/redis | 1.41.0 | MIT | Talking to the database |
| web-push | 4.0.0 | MPL-2.0 | Sending the table alert |
| vitest | 4.1.12 | MIT | Unit tests |
| @playwright/test | 1.65.1 | Apache-2.0 | Browser tests |
| typescript, eslint | 5.9.3, 9.39.5 | Apache-2.0, MIT | Checks |

The `@types` packages (MIT) are there for TypeScript only. The packages these pull in are listed in `package-lock.json`.

## Services

Vercel (hosting), Upstash Redis (saved lines), and the browser's own push service, such as Google's, for alerts.

## Fonts

Bricolage Grotesque and Hanken Grotesk, from Google Fonts.

## Music, in the video only

"Wholesome" by Kevin MacLeod (incompetech.com), Creative Commons Attribution 4.0. Details in `submission/VIDEO.md`.

## Data

No outside data. The restaurants, guests, menus and the sample week are made up. The test numbers come from my own test runs.

## AI

Claude Code and Codex wrote the code in November. Claude Code wrote it this week. AI also wrote and ran the tests, reviewed the changes, translated
the Spanish, and helped plan and write the pages. I chose what to build. The app itself has no AI in it.
