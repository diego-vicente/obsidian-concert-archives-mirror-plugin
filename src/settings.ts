import { App, normalizePath, PluginSettingTab, Setting, debounce } from "obsidian";
import type ConcertArchivesPlugin from "./main";
import type { ConcertArchivesSettings, NotificationLevel } from "./types";
import { TemplateEditorModal } from "./ui/template-editor-modal";

/** Debounce delay for saving settings (ms) */
const SETTINGS_SAVE_DEBOUNCE_MS = 500;

/** Default note template using Eta syntax */
const DEFAULT_NOTE_TEMPLATE = `---
concert: <%= it.concertTitle.yaml() %>
date: <%= it.date %>
<% if (it.isMultiDay.isTrue()) { %>end_date: <%= it.endDate %>
<% } %>bands: <%= it.bands.yaml() %>
venue: <%= it.venue.yaml() %>
location: <%= it.location.yaml() %>
<% if (it.hasTour.isTrue()) { %>tour: <%= it.tourName.yaml() %>
<% } %>concert_url: <%= it.concertUrl.yaml() %>
concert_slug: <%= it.concertSlug %>
concert_id: <%= it.concertId %>
---

# <%= it.concertTitle %>

**Date**: <%= it.date %><% if (it.isMultiDay.isTrue()) { %> to <%= it.endDate %><% } %>
<% if (it.hasTour.isTrue()) { %>**Tour**: <%= it.tourName %>
<% } %>**Venue**: <%= it.venue %>
**Location**: <%= it.location %>

## Bands

<%= it.bands.link().bullet() %>

---
[View on Concert Archives](<%= it.concertUrl %>)
`;

/** Default filename template using Eta syntax */
const DEFAULT_FILENAME_TEMPLATE = "<%= it.date %> - <%= it.concertTitle %>";

/** Default folder for concert notes */
const DEFAULT_FOLDER_PATH = "Concerts";

/** Default frontmatter key for concert slug */
const DEFAULT_SLUG_KEY = "concert_slug";

/** Default notification level */
const DEFAULT_NOTIFICATION_LEVEL: NotificationLevel = "verbose";

/**
 * Notification level options for dropdown
 * Maps display name to NotificationLevel value
 */
const NOTIFICATION_LEVELS: Record<string, NotificationLevel> = {
	Silent: "silent",
	Verbose: "verbose",
	"New files only": "newFilesOnly",
};

export const DEFAULT_SETTINGS: ConcertArchivesSettings = {
	username: "",
	folderPath: DEFAULT_FOLDER_PATH,
	filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
	noteTemplate: DEFAULT_NOTE_TEMPLATE,
	syncOnStartup: true,
	notificationLevel: DEFAULT_NOTIFICATION_LEVEL,
	slugFrontmatterKey: DEFAULT_SLUG_KEY,
};

export class ConcertArchivesSettingTab extends PluginSettingTab {
	plugin: ConcertArchivesPlugin;
	private debouncedSave: () => void;

	constructor(app: App, plugin: ConcertArchivesPlugin) {
		super(app, plugin);
		this.plugin = plugin;
		// Create debounced save function to avoid excessive disk writes on each keystroke
		this.debouncedSave = debounce(
			() => this.plugin.saveSettings(),
			SETTINGS_SAVE_DEBOUNCE_MS,
			true
		);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		// Network disclosure
		const networkDesc = document.createDocumentFragment();
		networkDesc.appendText("This plugin fetches data from ");
		networkDesc.createEl("code", { text: "concertarchives.org" });
		networkDesc.appendText(" to sync your concert history.");

		new Setting(containerEl).setDesc(networkDesc);

		// ============================================================================
		// General settings
		// ============================================================================

		new Setting(containerEl)
			.setName("Concert Archives username")
			.setDesc("Your Concert Archives username (URL slug, e.g. \"diego-vicente\")")
			.addText((text) =>
				text
					.setPlaceholder("Username")
					.setValue(this.plugin.settings.username)
					.onChange((value) => {
						this.plugin.settings.username = value.trim();
						this.debouncedSave();
					})
			);

		new Setting(containerEl)
			.setName("Concerts folder")
			.setDesc("Folder where concert notes will be created")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_FOLDER_PATH)
					.setValue(this.plugin.settings.folderPath)
					.onChange((value) => {
						this.plugin.settings.folderPath = normalizePath(
							value.trim() || DEFAULT_FOLDER_PATH
						);
						this.debouncedSave();
					})
			);

		new Setting(containerEl)
			.setName("Sync on startup")
			.setDesc("Automatically sync concerts when Obsidian starts")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.syncOnStartup).onChange((value) => {
					this.plugin.settings.syncOnStartup = value;
					this.debouncedSave();
				})
			);

		new Setting(containerEl)
			.setName("Notifications")
			.setDesc("Control when sync notifications are shown")
			.addDropdown((dropdown) => {
				for (const [displayName, value] of Object.entries(NOTIFICATION_LEVELS)) {
					dropdown.addOption(value, displayName);
				}
				dropdown
					.setValue(this.plugin.settings.notificationLevel)
					.onChange((value: NotificationLevel) => {
						this.plugin.settings.notificationLevel = value;
						this.debouncedSave();
					});
			});

		// ============================================================================
		// Templates section
		// ============================================================================

		new Setting(containerEl).setName("Templates").setHeading();

		new Setting(containerEl)
			.setName("Filename template")
			.setDesc(
				createDescWithVariables("Available: ", [
					"it.concertTitle",
					"it.date",
					"it.venue",
					"it.concertId",
				])
			)
			.addText((text) => {
				text.setPlaceholder(DEFAULT_FILENAME_TEMPLATE)
					.setValue(this.plugin.settings.filenameTemplate)
					.onChange((value) => {
						this.plugin.settings.filenameTemplate =
							value.trim() || DEFAULT_FILENAME_TEMPLATE;
						this.debouncedSave();
					});
				text.inputEl.addClass("concert-archives-monospace-input");
			});

		// Note template - button to open modal
		new Setting(containerEl)
			.setName("Note template")
			.setDesc("Template for concert note content")
			.addButton((button) =>
				button.setButtonText("Edit template").onClick(() => {
					new TemplateEditorModal(this.app, {
						title: "Edit concert note template",
						template: this.plugin.settings.noteTemplate,
						defaultTemplate: DEFAULT_NOTE_TEMPLATE,
						onSave: (template) => {
							this.plugin.settings.noteTemplate = template;
							void this.plugin.saveSettings();
						},
					}).open();
				})
			);

		// ============================================================================
		// Advanced section
		// ============================================================================

		new Setting(containerEl).setName("Advanced").setHeading();

		const slugKeyDesc = document.createDocumentFragment();
		slugKeyDesc.appendText("Frontmatter key for concert slug (dedup key). Default: ");
		slugKeyDesc.createEl("code", { text: DEFAULT_SLUG_KEY });

		new Setting(containerEl)
			.setName("Concert slug frontmatter key")
			.setDesc(slugKeyDesc)
			.addText((text) => {
				text.setPlaceholder(DEFAULT_SLUG_KEY)
					.setValue(this.plugin.settings.slugFrontmatterKey)
					.onChange((value) => {
						this.plugin.settings.slugFrontmatterKey = value.trim() || DEFAULT_SLUG_KEY;
						this.debouncedSave();
					});
				text.inputEl.addClass("concert-archives-monospace-input");
			});
	}
}

/**
 * Creates a description with code-formatted variables
 * @param prefix - Text before the variables
 * @param variables - Array of variable names (will be wrapped in code tags)
 */
function createDescWithVariables(prefix: string, variables: string[]): DocumentFragment {
	const desc = document.createDocumentFragment();
	desc.appendText(prefix);
	variables.forEach((variable, index) => {
		desc.createEl("code", { text: variable });
		if (index < variables.length - 1) {
			desc.appendText(", ");
		}
	});
	return desc;
}
