/**
 * Notification verbosity levels for sync operations
 * - silent: No notifications during sync
 * - verbose: All messages (start, complete, errors, counts)
 * - newFilesOnly: Only notify when new files are created (count > 0)
 */
export type NotificationLevel = "silent" | "verbose" | "newFilesOnly";

/**
 * Represents a single concert from Concert Archives
 */
export interface ConcertEntry {
	/** Concert title (headliner or festival name) */
	concertTitle: string;
	/** Start date in YYYY-MM-DD format */
	date: string;
	/** End date in YYYY-MM-DD format for multi-day events, empty string otherwise */
	endDate: string;
	/** List of bands/artists performing */
	bands: string[];
	/** Venue name */
	venue: string;
	/** Location (city, region, country) */
	location: string;
	/** Tour or festival name, empty string if none */
	tourName: string;
	/** URL slug from concert link (used as dedup key) */
	concertSlug: string;
	/** Full URL to the concert page on Concert Archives */
	concertUrl: string;
	/** Numeric concert ID from Concert Archives */
	concertId: string;
}

/**
 * Plugin settings persisted to data.json
 */
export interface ConcertArchivesSettings {
	/** Concert Archives username (URL slug, e.g. "diego-vicente") */
	username: string;
	/** Folder path within vault where concert notes will be created */
	folderPath: string;
	/** Template for note filenames (Eta syntax) */
	filenameTemplate: string;
	/** Template for note content (Eta syntax) */
	noteTemplate: string;
	/** Whether to sync automatically when Obsidian starts */
	syncOnStartup: boolean;
	/** Notification verbosity level for sync operations */
	notificationLevel: NotificationLevel;
	/** Frontmatter key used to store the concert slug for deduplication */
	slugFrontmatterKey: string;
}
