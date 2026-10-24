import { normalizePath, TFile, TFolder } from "obsidian";
import type ConcertArchivesPlugin from "../main";
import type { ConcertEntry } from "../types";
import { fetchConcerts } from "../concert-archives/scraper";
import { renderTemplate, generateFilename } from "./template";
import { ensureFolderExists } from "../utils/vault";
import { createFrontmatterKeyRegex } from "../utils/frontmatter";
import { notify } from "../utils/notify";

// ============================================================================
// Types
// ============================================================================

export interface SyncResult {
	created: number;
	skipped: number;
	errors: number;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Gets all existing concert slugs from markdown files in the concerts folder
 */
async function getExistingSlugs(plugin: ConcertArchivesPlugin): Promise<Set<string>> {
	const { vault } = plugin.app;
	const { folderPath, slugFrontmatterKey } = plugin.settings;
	const slugs = new Set<string>();

	const folder = vault.getAbstractFileByPath(folderPath);
	if (!(folder instanceof TFolder)) {
		return slugs;
	}

	const slugRegex = createFrontmatterKeyRegex(slugFrontmatterKey);
	const files = folder.children.filter(
		(f): f is TFile => f instanceof TFile && f.extension === "md"
	);

	for (const file of files) {
		try {
			const content = await vault.cachedRead(file);
			const slugMatch = content.match(slugRegex);
			if (slugMatch) {
				slugs.add(slugMatch[1]!.trim());
			}
		} catch {
			// Skip unreadable files
		}
	}

	return slugs;
}

/**
 * Creates a note for a concert entry
 */
async function createNote(plugin: ConcertArchivesPlugin, entry: ConcertEntry): Promise<void> {
	const { vault } = plugin.app;
	const { folderPath, filenameTemplate, noteTemplate } = plugin.settings;

	const filename = generateFilename(filenameTemplate, entry);
	const content = renderTemplate(noteTemplate, entry);
	const filePath = normalizePath(`${folderPath}/${filename}.md`);

	const existingFile = vault.getAbstractFileByPath(filePath);
	if (existingFile) {
		// Add timestamp suffix to avoid collision
		const timestamp = Date.now();
		await vault.create(normalizePath(`${folderPath}/${filename} (${timestamp}).md`), content);
	} else {
		await vault.create(filePath, content);
	}
}

// ============================================================================
// Sync
// ============================================================================

/**
 * Syncs Concert Archives concerts by scraping the user's profile
 */
export async function syncConcerts(plugin: ConcertArchivesPlugin): Promise<SyncResult> {
	const { username, folderPath, notificationLevel } = plugin.settings;

	const result: SyncResult = { created: 0, skipped: 0, errors: 0 };

	if (!username) {
		notify("Concert Archives: Please set your username in settings", notificationLevel, "error");
		return result;
	}

	try {
		notify("Concert Archives: Fetching concerts...", notificationLevel, "progress");

		const entries = await fetchConcerts(username, (currentPage, totalPages) => {
			notify(
				`Concert Archives: Fetching page ${currentPage}/${totalPages}...`,
				notificationLevel,
				"progress"
			);
		});

		if (entries.length === 0) {
			notify("Concert Archives: No concerts found", notificationLevel, "progress");
			return result;
		}

		await ensureFolderExists(plugin, folderPath);

		const existingSlugs = await getExistingSlugs(plugin);

		for (const entry of entries) {
			if (existingSlugs.has(entry.concertSlug)) {
				result.skipped++;
				continue;
			}

			try {
				await createNote(plugin, entry);
				result.created++;
			} catch (error) {
				console.error(`Concert Archives: Failed to create "${entry.concertTitle}"`, error);
				result.errors++;
			}
		}

		notify(
			buildResultMessage(result),
			notificationLevel,
			"result",
			result.created > 0
		);
	} catch (error) {
		const msg = error instanceof Error ? error.message : "Unknown error";
		notify(`Concert Archives: Sync failed - ${msg}`, notificationLevel, "error");
		console.error("Concert Archives sync error:", error);
	}

	return result;
}

function buildResultMessage(result: SyncResult): string {
	const parts: string[] = [];
	if (result.created > 0) parts.push(`${result.created} created`);
	if (result.skipped > 0) parts.push(`${result.skipped} skipped`);
	if (result.errors > 0) parts.push(`${result.errors} errors`);
	return parts.length
		? `Concert Archives: ${parts.join(", ")}`
		: "Concert Archives: No changes";
}
