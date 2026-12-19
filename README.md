<div align="center">

# phantom.

**Games, movies, music, YouTube, AI and a web proxy. One tab.**

Free and ad-free.

</div>

---

## What's inside

| | |
|---|---|
| **Games** | Thousands of browser games from several libraries, with search, filters, favorites and live player counts. |
| **Movies & TV** | A featured spotlight, browsable rows, My List and resume where you left off. |
| **Watch** | YouTube and Twitch, with continue watching. |
| **Music** | Search any song, build playlists, and keep listening from the topbar miniplayer while you browse. |
| **Cloud gaming** | Big games like Fortnite and Roblox, streamed through CloudMoon. Nothing to install. |
| **AI Chat** | A built-in assistant with live web search, image generation and file uploads. |
| **Community chat** | Rooms, DMs, mentions and notifications, built into every page. |
| **Search** | A web proxy powered by Scramjet and Wisp. |

Everything starts from one search box on the homepage: type a game, a movie or a website and go.

## Shortcuts

| Keys | Does |
|---|---|
| `/` | Focus search on most pages |
| `Ctrl` + `Y` | Command menu: jump to any page or change a setting |
| `Ctrl` + `X` | Panic key: instantly swap to a safe page (key and page are configurable) |

## Make it yours

- **Themes**: Obsidian, Phantom, Arctic, Ember, Crimson, Twilight, Rose, Nord and Sand, or build your own.
- **Backgrounds**: 24 built-in wallpapers, or use your own image or video.
- **Tab cloaking**: make the tab look like Classroom, Docs, Canvas, Gmail and more, with optional rotation.
- **about:blank launch**: open Phantom in a blank tab that stays out of your history.

Every page follows your theme, and stays readable on any wallpaper.

## Hosting your own

This branch is the built, minified site: plain HTML, CSS and JS with no build step and no server. Drop it on any static host (GitHub Pages, Cloudflare Pages, Netlify, Surge) and it works.

Customize it by editing `config.js`:

| Key | Controls |
|---|---|
| `name`, `brandName` | Site name and logo text |
| `pages`, `disabledPages` | Which pages exist and which show in the topbar |
| `defaults` | Starting settings: panic key, cloak, game library, search engine and more |
| `themePresets`, `backgroundPresets`, `cloakPresets` | The themes, wallpapers and disguises people can pick |
| `wispServers` | Proxy servers for the Search page |
| `quotes`, `greetingQuotes`, `changelog` | The copy around the site |
| `ai`, `news` | AI models and the daily news ticker |
| `discord` | Your invite link |

Community chat, AI, news and video search run on Phantom's hosted services, so they keep working on a fork.

## License

Phantom is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE). In short:

1. **No commercial use.** Don't sell it or make money from it.
2. **Give credit.** If you host a modified version, include a visible "Modified from Phantom" link back to this repo.
3. **Keep the notices.** Leave existing copyright and license notices in place.

## Credits

Phantom is built on a lot of other people's work: gn-math, Ultimate Game Stash, PeteZah Games, TMDB, Titanium Network, Mercury Workshop, Groq, Pollinations, CloudMoon and more. The full list is on the **About** page.