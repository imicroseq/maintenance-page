// Sets the banners of the exported maintenance site from Netlify's environment variables.
//
// Runs at deploy time (see netlify.toml), with no dependencies. Reads two variables, each a JSON list
// of alerts such as [{"id": "maintenance", "message": "..."}], and unset or empty means no alerts:
//
//   NEXT_PUBLIC_SYSTEM_ALERTS           every page except /virusseq
//   NEXT_PUBLIC_VIRUSSEQ_SYSTEM_ALERTS  /virusseq, shown above its fixed transition banner
//
// Each page embeds its public settings as JSON in <script id="__NEXT_DATA__">, and the banner component
// reads them from there, so rewriting that JSON in every .html file changes the banners without
// rebuilding the site. Nothing else in a file changes.
//
// Usage: node set-banners.mjs [root folder, default: the folder this script is in]
// Exits non-zero, writing no file, if a variable is invalid, so Netlify keeps serving the previous deploy.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SETTINGS = ['NEXT_PUBLIC_SYSTEM_ALERTS', 'NEXT_PUBLIC_VIRUSSEQ_SYSTEM_ALERTS'];
const IGNORED_FOLDERS = new Set(['.git', 'node_modules']);
const NEXT_DATA = /(<script id="__NEXT_DATA__" type="application\/json">)([\s\S]*?)(<\/script>)/;

const fail = (message) => {
	console.error(`set-banners: ${message}`);
	process.exit(1);
};

const isAlert = (alert) =>
	typeof alert === 'object' &&
	alert !== null &&
	!Array.isArray(alert) &&
	typeof alert.id === 'string' &&
	alert.id !== '' &&
	typeof alert.message === 'string' &&
	alert.message !== '';

const readAlerts = (name) => {
	const raw = (process.env[name] ?? '').trim();
	if (raw === '') {
		return [];
	}

	let alerts;
	try {
		alerts = JSON.parse(raw);
	} catch (error) {
		return fail(`${name} is not valid JSON (${error.message})`);
	}
	if (!Array.isArray(alerts)) {
		return fail(`${name} must be a JSON list of alerts`);
	}
	const invalid = alerts.findIndex((alert) => !isAlert(alert));
	if (invalid !== -1) {
		return fail(`${name} item ${invalid + 1} must be an object with a non-empty string "id" and "message"`);
	}
	return alerts;
};

// Escapes what Next escapes, so the rest of the JSON stays as built, and no message can close the script tag
const toScriptJson = (value) =>
	JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);

const findHtmlFiles = (folder) =>
	readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
		const fullPath = path.join(folder, entry.name);
		if (entry.isDirectory()) {
			return IGNORED_FOLDERS.has(entry.name) ? [] : findHtmlFiles(fullPath);
		}
		return entry.isFile() && entry.name.endsWith('.html') ? [fullPath] : [];
	});

const root = path.resolve(process.argv[2] ?? path.dirname(fileURLToPath(import.meta.url)));
const alertsBySetting = Object.fromEntries(SETTINGS.map((name) => [name, readAlerts(name)]));
// The values SystemAlerts parses: a JSON string holding the list
const runtimeValues = Object.fromEntries(SETTINGS.map((name) => [name, JSON.stringify(alertsBySetting[name])]));

// Everything is prepared before anything is written, so a bad file leaves the site untouched
const updates = findHtmlFiles(root).flatMap((file) => {
	const html = readFileSync(file, 'utf8');
	const match = NEXT_DATA.exec(html);
	if (!match) {
		return [];
	}

	let data;
	try {
		data = JSON.parse(match[2]);
	} catch (error) {
		return fail(`${path.relative(root, file)} has unreadable __NEXT_DATA__ (${error.message})`);
	}
	if (typeof data.runtimeConfig !== 'object' || data.runtimeConfig === null) {
		return fail(`${path.relative(root, file)} has no runtimeConfig in __NEXT_DATA__`);
	}

	data.runtimeConfig = { ...data.runtimeConfig, ...runtimeValues };
	const updated = html.replace(NEXT_DATA, (_, open, _json, close) => `${open}${toScriptJson(data)}${close}`);
	return [{ file, updated }];
});

if (updates.length === 0) {
	fail(`no page with __NEXT_DATA__ found under ${root}`);
}

updates.forEach(({ file, updated }) => writeFileSync(file, updated));

const ids = (name) => alertsBySetting[name].map(({ id }) => id).join(', ') || 'none';
console.log(`set-banners: updated ${updates.length} files`);
console.log(`set-banners: ${SETTINGS[0]} (every page except /virusseq): ${ids(SETTINGS[0])}`);
console.log(`set-banners: ${SETTINGS[1]} (/virusseq): ${ids(SETTINGS[1])}`);
