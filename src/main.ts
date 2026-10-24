import { Plugin } from "obsidian";
import type { ConcertArchivesSettings } from "./types";
import { DEFAULT_SETTINGS, ConcertArchivesSettingTab } from "./settings";
import { syncConcerts } from "./notes/sync";

/** Delay before auto-sync on startup (ms) - allows vault to fully load */
const STARTUP_SYNC_DELAY_MS = 3000;

export default class ConcertArchivesPlugin extends Plugin {
	settings: ConcertArchivesSettings;

	async onload(): Promise<void> {
		await this.loadSettings();

		// Register settings tab
		this.addSettingTab(new ConcertArchivesSettingTab(this.app, this));

		// Register sync command
		this.addCommand({
			id: "sync-concerts",
			name: "Sync Concert Archives concerts",
			callback: () => this.syncConcerts(),
		});

		// Add ribbon icon
		this.addRibbonIcon("music", "Sync Concert Archives", () => {
			void this.syncConcerts();
		});

		// Auto-sync on startup if enabled
		if (this.settings.syncOnStartup && this.settings.username) {
			this.registerInterval(
				window.setTimeout(() => {
					void this.syncConcerts();
				}, STARTUP_SYNC_DELAY_MS)
			);
		}
	}

	onunload(): void {
		// Cleanup is handled automatically by register* methods
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/**
	 * Triggers a concert sync by scraping the user's Concert Archives profile
	 */
	async syncConcerts(): Promise<void> {
		await syncConcerts(this);
	}
}
