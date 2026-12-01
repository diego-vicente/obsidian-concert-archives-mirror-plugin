# Concert Archives Mirror

Status: in use in the author's vault. Not published in the Obsidian community plugin list.

Mirror your [Concert Archives](https://www.concertarchives.org) concert history as notes in [Obsidian](https://obsidian.md).

## What it does

- Reads the **past concerts** on your public Concert Archives profile and creates one note per concert.
- Concert Archives has no public API, so the plugin scrapes the HTML of `concertarchives.org/<username>/concerts?date=past`, following every page of results.
- Creates notes only for concerts that are new. A concert whose slug is already in the frontmatter of a note in the concerts folder is skipped, so existing notes are never changed.
- Renders filenames and note content from **[Eta](https://eta.js.org) templates** that you can edit.
- Can **sync on startup**, 3 seconds after Obsidian loads.

Start a sync from the music icon in the ribbon or the **Sync Concert Archives concerts** command.

The only network requests go to `concertarchives.org`.

## Install from source

```bash
npm ci && npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` to `<vault>/.obsidian/plugins/concert-archives-mirror/`, reload Obsidian and enable **Concert Archives Mirror** in **Settings → Community plugins**.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Concert Archives username | (empty) | The URL slug of your profile, e.g. `diego-vicente`. Sync does nothing until it is set. |
| Concerts folder | `Concerts` | Folder for the notes. It is created if missing. |
| Sync on startup | On | Sync when Obsidian starts. |
| Notifications | Verbose | `Silent`, `Verbose` (progress, results and errors) or `New files only`. |
| Filename template | `<%= it.date %> - <%= it.concertTitle %>` | Eta template for the filename. Characters invalid in filenames are removed. |
| Note template | See below | Edited in a modal with a **Reset to default** button. |
| Concert slug frontmatter key | `concert_slug` | Frontmatter key that holds the slug used to detect existing notes. Change the note template to match. |

## Note format

Each template receives these variables:

| Variable | Content |
| --- | --- |
| `it.concertTitle` | Headliner or festival name |
| `it.date` | Start date, `YYYY-MM-DD` |
| `it.endDate` | End date of a multi-day event, otherwise empty |
| `it.bands` | List of bands |
| `it.venue` | Venue name |
| `it.location` | City, region, country |
| `it.tourName` | Tour or festival name, or empty |
| `it.concertSlug` | Slug from the concert URL (the dedup key) |
| `it.concertUrl` | Full URL of the concert page |
| `it.concertId` | Numeric Concert Archives ID |
| `it.isMultiDay` | True when `endDate` is set |
| `it.hasTour` | True when `tourName` is set |

Values are fluent wrappers with chainable helpers:

- Strings: `link()`, `bold()`, `italic()`, `yaml()`, `quote()`, `prefix()`, `suffix()`, `split()`, `skipEmpty()`, `isEmpty()`.
- Lists: `top(n)`, `link()`, `bold()`, `italic()`, `map()`, `filter()`, `join()`, `bullet()`, `yaml()`, `yamlMultiline()`.
- Booleans: `isTrue()`, `isFalse()`, `ifElse(a, b)`.

The default template writes this frontmatter and body:

```markdown
---
concert: "Band A / Band B"
date: 2025-11-14
end_date: 2025-11-15
bands: ["Band A", "Band B"]
venue: "Venue"
location: "City, Region, Country"
tour: "Tour name"
concert_url: "https://www.concertarchives.org/<username>/concerts/<slug>"
concert_slug: <slug>
concert_id: 123456
---

# Band A / Band B

**Date**: 2025-11-14 to 2025-11-15
**Tour**: Tour name
**Venue**: Venue
**Location**: City, Region, Country

## Bands

- [[Band A]]
- [[Band B]]

---
[View on Concert Archives](https://www.concertarchives.org/<username>/concerts/<slug>)
```

`end_date` and `tour` appear only when the concert has them. If a file with the rendered name already exists, the new note gets a timestamp suffix.

## Development

```bash
npm ci
npm run dev     # esbuild in watch mode
npm run build   # type check and production build
npm run lint    # eslint
```

Source lives in `src/`: `concert-archives/scraper.ts` parses the profile pages, `notes/sync.ts` creates the notes, and `eta/` holds the template engine and fluent helpers.

## License

See [LICENSE](LICENSE).
