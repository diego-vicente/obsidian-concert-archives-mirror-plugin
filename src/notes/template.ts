import type { ConcertEntry } from "../types";
import {
	renderTemplate as etaRender,
	generateFilename as etaGenerateFilename,
} from "../eta/engine";
import { str, arr, bool } from "../eta/fluent";
import type {
	FluentString,
	FluentBoolean,
	FluentArray,
} from "../eta/fluent";

/**
 * Wrapped concert entry data for Eta templates
 * All properties are fluent wrappers enabling chainable methods
 */
interface WrappedConcertEntry {
	concertTitle: FluentString;
	date: FluentString;
	endDate: FluentString;
	bands: FluentArray;
	venue: FluentString;
	location: FluentString;
	tourName: FluentString;
	concertSlug: FluentString;
	concertUrl: FluentString;
	concertId: FluentString;
	/** Whether this is a multi-day event (endDate is not empty) */
	isMultiDay: FluentBoolean;
	/** Whether this concert has a tour/festival name */
	hasTour: FluentBoolean;
}

/**
 * Transforms a ConcertEntry into wrapped data for Eta templates
 */
function wrapConcertEntry(entry: ConcertEntry): WrappedConcertEntry {
	return {
		concertTitle: str(entry.concertTitle),
		date: str(entry.date),
		endDate: str(entry.endDate),
		bands: arr(entry.bands),
		venue: str(entry.venue),
		location: str(entry.location),
		tourName: str(entry.tourName),
		concertSlug: str(entry.concertSlug),
		concertUrl: str(entry.concertUrl),
		concertId: str(entry.concertId),
		isMultiDay: bool(entry.endDate !== ""),
		hasTour: bool(entry.tourName !== ""),
	};
}

/**
 * Renders a template with the given concert entry data
 * @param template - Eta template string with <%= it.variable %> syntax
 * @param entry - Concert entry data
 * @returns Rendered template string
 */
export function renderTemplate(template: string, entry: ConcertEntry): string {
	const data = wrapConcertEntry(entry);
	return etaRender(template, data);
}

/**
 * Generates a filename from the template and entry data
 * @param filenameTemplate - Eta filename template with <%= it.variable %> syntax
 * @param entry - Concert entry data
 * @returns Safe filename (without .md extension)
 */
export function generateFilename(filenameTemplate: string, entry: ConcertEntry): string {
	const data = wrapConcertEntry(entry);
	return etaGenerateFilename(filenameTemplate, data);
}
