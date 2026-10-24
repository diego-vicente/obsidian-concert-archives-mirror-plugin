/**
 * Concert Archives HTML scraper
 *
 * Fetches and parses concert data from public Concert Archives profile pages.
 * Concert Archives has no public API, so we scrape the HTML concert list tables.
 */

import { requestUrl } from "obsidian";
import type { ConcertEntry } from "../types";

// ============================================================================
// Constants
// ============================================================================

const BASE_URL = "https://www.concertarchives.org";

/** Only fetch past concerts (exclude upcoming) */
const CONCERTS_PATH_TEMPLATE = "/{username}/concerts?date=past&page={page}";

/** Month abbreviations used in Concert Archives date format (e.g., "Jan 17, 2026") */
const MONTH_ABBREVIATIONS: Record<string, string> = {
	Jan: "01", Feb: "02", Mar: "03", Apr: "04",
	May: "05", Jun: "06", Jul: "07", Aug: "08",
	Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

// ============================================================================
// Progress callback
// ============================================================================

export type ScrapeProgressCallback = (currentPage: number, totalPages: number) => void;

// ============================================================================
// Date Parsing
// ============================================================================

/**
 * Parses a Concert Archives date string (e.g., "Jan 17, 2026") into YYYY-MM-DD format
 * @returns ISO date string or empty string if parsing fails
 */
export function parseConcertDate(dateStr: string): string {
	const trimmed = dateStr.trim();
	// Match format: "MMM DD, YYYY" (e.g., "Jan 17, 2026", "Jul 09, 2025")
	const dateMatch = trimmed.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),\s+(\d{4})$/);
	if (!dateMatch) {
		return "";
	}

	const monthAbbr = dateMatch[1] ?? "";
	const month = MONTH_ABBREVIATIONS[monthAbbr];
	const day = dateMatch[2]?.padStart(2, "0");
	const year = dateMatch[3];

	if (!month || !day || !year) {
		return "";
	}

	return `${year}-${month}-${day}`;
}

// ============================================================================
// HTML Parsing Helpers
// ============================================================================

/**
 * Decodes HTML entities (e.g., &amp; -> &, &#39; -> ')
 */
function decodeHtmlEntities(text: string): string {
	return text
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&#x27;/g, "'")
		.replace(/&nbsp;/g, " ");
}

/**
 * Strips HTML tags from a string, returning only text content
 */
function stripHtmlTags(html: string): string {
	return html.replace(/<[^>]*>/g, "");
}

// ============================================================================
// Row Parsing
// ============================================================================

/**
 * Extracts the date (and optional end date) from the first <td> cell
 *
 * Single date: "Feb 17, 2026"
 * Multi-day:   "Nov 14, 2025 –<br />Nov 15, 2025"
 */
function parseDateCell(cellHtml: string): { date: string; endDate: string } {
	// Extract text inside the <span> element
	const spanMatch = cellHtml.match(/<span[^>]*>([\s\S]*?)<\/span>/);
	if (!spanMatch) {
		return { date: "", endDate: "" };
	}

	const spanContent = stripHtmlTags(spanMatch[1] ?? "");

	// Check for multi-day: look for en dash (–) separating two dates
	const EN_DASH = "–";
	if (spanContent.includes(EN_DASH)) {
		const parts = spanContent.split(EN_DASH).map((s) => s.trim());
		return {
			date: parseConcertDate(parts[0] ?? ""),
			endDate: parseConcertDate(parts[1] ?? ""),
		};
	}

	return {
		date: parseConcertDate(spanContent.trim()),
		endDate: "",
	};
}

/**
 * Extracts concert title, slug, URL, bands, and tour name from the second <td> cell
 */
function parseConcertCell(cellHtml: string, username: string): {
	concertTitle: string;
	concertSlug: string;
	concertUrl: string;
	bands: string[];
	tourName: string;
} {
	// Extract concert link: <strong><a href="/{username}/concerts/{slug}">Title</a></strong>
	const concertLinkPattern = new RegExp(
		`<a\\s+href="/${username}/concerts/([^"]+)"[^>]*>([^<]+)</a>`
	);
	const linkMatch = cellHtml.match(concertLinkPattern);

	const concertSlug = linkMatch?.[1] ?? "";
	const concertTitle = decodeHtmlEntities(linkMatch?.[2]?.trim() ?? "");
	const concertUrl = concertSlug ? `${BASE_URL}/${username}/concerts/${concertSlug}` : "";

	// Extract band list from <span class="display-bands-on-index">
	const bandListMatch = cellHtml.match(
		/<span\s+class="display-bands-on-index[^"]*">\s*([\s\S]*?)\s*<\/span>/
	);
	let bands: string[] = [];
	if (bandListMatch) {
		const BAND_SEPARATOR = " / ";
		bands = bandListMatch[1]
			?.split(BAND_SEPARATOR)
			.map((b) => decodeHtmlEntities(b.trim()))
			.filter((b) => b.length > 0) ?? [];
	}

	// If no band list div but the concert title contains " / ", split as bands
	if (bands.length === 0 && concertTitle.includes(" / ")) {
		bands = concertTitle.split(" / ").map((b) => b.trim());
	}

	// If still no bands, use the concert title itself as a single-band entry
	if (bands.length === 0 && concertTitle) {
		bands = [concertTitle];
	}

	// Extract tour/festival name from <p class="tour-title ...">
	const tourMatch = cellHtml.match(
		/<p\s+class="tour-title[^"]*">\s*<i[^>]*><\/i>\s*([\s\S]*?)\s*<\/p>/
	);
	const tourName = tourMatch ? decodeHtmlEntities(tourMatch[1]?.trim() ?? "") : "";

	return { concertTitle, concertSlug, concertUrl, bands, tourName };
}

/**
 * Extracts venue name from the third <td> cell
 */
function parseVenueCell(cellHtml: string): string {
	const venueMatch = cellHtml.match(/<a[^>]*>([^<]+)<\/a>/);
	return venueMatch ? decodeHtmlEntities(venueMatch[1]?.trim() ?? "") : "";
}

/**
 * Extracts location from the fourth <td> cell
 */
function parseLocationCell(cellHtml: string): string {
	const locationMatch = cellHtml.match(/<a[^>]*>([^<]+)<\/a>/);
	return locationMatch ? decodeHtmlEntities(locationMatch[1]?.trim() ?? "") : "";
}

/**
 * Extracts the concert numeric ID from the fifth <td> cell
 * Pattern: id="concert-seen-{ID}"
 */
function parseConcertIdCell(cellHtml: string): string {
	const idMatch = cellHtml.match(/id="concert-seen-(\d+)"/);
	return idMatch?.[1] ?? "";
}

// ============================================================================
// Page Parsing
// ============================================================================

/**
 * Parses a single concert list page HTML into an array of ConcertEntry objects
 */
export function parseConcertsPage(html: string, username: string): ConcertEntry[] {
	const entries: ConcertEntry[] = [];

	// Find the concert table body
	const tableMatch = html.match(
		/<table\s+id="concerts-list-table"[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/
	);
	if (!tableMatch) {
		return entries;
	}

	const tbody = tableMatch[1];
	if (!tbody) {
		return entries;
	}

	// Split into individual rows
	const ROW_PATTERN = /<tr>([\s\S]*?)<\/tr>/g;
	let rowMatch;
	while ((rowMatch = ROW_PATTERN.exec(tbody)) !== null) {
		const rowHtml = rowMatch[1];
		if (!rowHtml) continue;

		// Split row into cells - find all <td ...>...</td> blocks
		const CELL_PATTERN = /<td[\s\S]*?<\/td>/g;
		const cells: string[] = [];
		let cellMatch;
		while ((cellMatch = CELL_PATTERN.exec(rowHtml)) !== null) {
			cells.push(cellMatch[0]);
		}

		// We expect 5 cells: Date, Concert, Venue, Location, Actions
		const EXPECTED_CELL_COUNT = 5;
		if (cells.length < EXPECTED_CELL_COUNT) {
			continue;
		}

		const dateCell = cells[0]!;
		const concertCell = cells[1]!;
		const venueCell = cells[2]!;
		const locationCell = cells[3]!;
		const actionsCell = cells[4]!;

		const { date, endDate } = parseDateCell(dateCell);
		const { concertTitle, concertSlug, concertUrl, bands, tourName } =
			parseConcertCell(concertCell, username);
		const venue = parseVenueCell(venueCell);
		const location = parseLocationCell(locationCell);
		const concertId = parseConcertIdCell(actionsCell);

		// Skip rows where we couldn't extract essential data
		if (!date || !concertSlug) {
			continue;
		}

		entries.push({
			concertTitle,
			date,
			endDate,
			bands,
			venue,
			location,
			tourName,
			concertSlug,
			concertUrl,
			concertId,
		});
	}

	return entries;
}

/**
 * Checks if there is a next page by looking for the pagination "Next" link
 * @returns The next page URL path, or null if on the last page
 */
function getNextPageUrl(html: string): string | null {
	// Pattern: <li class="next"><a ... href="...">Next →</a></li>
	// When disabled (last page): <li class="next disabled"><span>...</span></li>
	const nextMatch = html.match(
		/<li\s+class="next">\s*<a[^>]*href="([^"]+)"[^>]*>/
	);
	if (!nextMatch) {
		return null;
	}

	// Decode HTML entities in the URL (e.g., &amp; -> &)
	return decodeHtmlEntities(nextMatch[1] ?? "");
}

/**
 * Extracts the total page count from pagination HTML
 * Looks for the highest page number in pagination links
 */
function getTotalPages(html: string): number {
	const paginationMatch = html.match(/<ul\s+class="pagination[^"]*">([\s\S]*?)<\/ul>/);
	if (!paginationMatch) {
		return 1;
	}

	// Find all page number links/spans: <li ...><a ...>N</a></li> or <li ...><span>N</span></li>
	const pageNumbers: number[] = [];
	const PAGE_NUMBER_PATTERN = /<li[^>]*>\s*(?:<a[^>]*>|<span>)(\d+)(?:<\/a>|<\/span>)\s*<\/li>/g;
	let match;
	while ((match = PAGE_NUMBER_PATTERN.exec(paginationMatch[1] ?? "")) !== null) {
		const num = parseInt(match[1] ?? "0", 10);
		if (!isNaN(num)) {
			pageNumbers.push(num);
		}
	}

	return pageNumbers.length > 0 ? Math.max(...pageNumbers) : 1;
}

// ============================================================================
// Main Scraping Function
// ============================================================================

/**
 * Fetches all past concerts for a given Concert Archives user
 * Handles pagination automatically, fetching all pages
 *
 * @param username - Concert Archives username (URL slug)
 * @param onProgress - Optional callback for progress updates
 * @returns Array of ConcertEntry objects, sorted by date descending (newest first)
 */
export async function fetchConcerts(
	username: string,
	onProgress?: ScrapeProgressCallback
): Promise<ConcertEntry[]> {
	const allEntries: ConcertEntry[] = [];
	let currentPage = 1;
	let hasNextPage = true;

	// Fetch first page to determine total pages
	const firstPageUrl = buildPageUrl(username, currentPage);
	const firstPageHtml = await fetchPage(firstPageUrl);
	const totalPages = getTotalPages(firstPageHtml);

	onProgress?.(currentPage, totalPages);

	const firstPageEntries = parseConcertsPage(firstPageHtml, username);
	allEntries.push(...firstPageEntries);

	hasNextPage = getNextPageUrl(firstPageHtml) !== null;

	// Fetch remaining pages
	while (hasNextPage) {
		currentPage++;
		onProgress?.(currentPage, totalPages);

		const pageUrl = buildPageUrl(username, currentPage);
		const pageHtml = await fetchPage(pageUrl);
		const pageEntries = parseConcertsPage(pageHtml, username);
		allEntries.push(...pageEntries);

		hasNextPage = getNextPageUrl(pageHtml) !== null;
	}

	return allEntries;
}

/**
 * Builds the URL for a specific page of the user's past concerts
 */
function buildPageUrl(username: string, page: number): string {
	const path = CONCERTS_PATH_TEMPLATE
		.replace("{username}", username)
		.replace("{page}", String(page));
	return `${BASE_URL}${path}`;
}

/**
 * Fetches a page and returns its HTML content
 */
async function fetchPage(url: string): Promise<string> {
	const response = await requestUrl({ url });
	return response.text;
}
