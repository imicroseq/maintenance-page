// Builds and exports the portal-ui maintenance site into <portal-ui>/out.
//
// Usage: node build.mjs <path to portal-ui checkout> <path to production portal-ui values.yaml>
//
// The NEXT_PUBLIC_* values come from the Helm values' extraEnv. Any NEXT_PUBLIC_* variable already
// set in the caller's environment overrides the value from values.yaml. The Google Analytics ID and
// both banner settings are always left out: the export carries no analytics and no banners, and
// set-banners.mjs applies the banners from Netlify's environment variables at deploy time.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [, , portalUi, valuesPath] = process.argv;

if (!portalUi || !valuesPath) {
	console.error('Usage: node build.mjs <path to portal-ui checkout> <path to production portal-ui values.yaml>');
	process.exit(1);
}

const portalRoot = path.resolve(portalUi);
// js-yaml is already installed in portal-ui, so this script needs no dependencies of its own
const yaml = createRequire(path.join(portalRoot, 'package.json'))('js-yaml');

// Left out of every build, whatever values.yaml or the caller's environment say
const EXCLUDED = ['NEXT_PUBLIC_GOOGLE_ANALYTICS_ID', 'NEXT_PUBLIC_SYSTEM_ALERTS', 'NEXT_PUBLIC_VIRUSSEQ_SYSTEM_ALERTS'];

const { extraEnv = {} } = yaml.load(readFileSync(valuesPath, 'utf8'));
const valuesEnv = Object.fromEntries(
	Object.entries(extraEnv)
		.filter(([key]) => key.startsWith('NEXT_PUBLIC_') && !EXCLUDED.includes(key))
		.map(([key, value]) => [key, String(value)]),
);

const env = {
	...process.env,
	...valuesEnv,
	...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('NEXT_PUBLIC_'))),
	// Next 12 still reads buffer.SlowBuffer, which Node 26 no longer provides
	NODE_OPTIONS: [
		process.env.NODE_OPTIONS,
		"--import=data:text/javascript,process.getBuiltinModule('buffer').SlowBuffer??=function(){}",
	]
		.filter(Boolean)
		.join(' '),
};
for (const key of EXCLUDED) {
	delete env[key];
}

const overridden = Object.keys(valuesEnv).filter((key) => key in process.env);
const added = Object.keys(process.env).filter(
	(key) => key.startsWith('NEXT_PUBLIC_') && !EXCLUDED.includes(key) && !(key in valuesEnv),
);
console.log('Public settings from values.yaml:', Object.keys(valuesEnv).length);
console.log('Overridden or added by the environment:', [...overridden, ...added].sort().join(', ') || 'none');

for (const args of [
	['next', 'build'],
	['next', 'export'],
]) {
	const { status } = spawnSync('npx', args, { cwd: portalRoot, env, stdio: 'inherit' });
	if (status !== 0) {
		process.exit(status ?? 1);
	}
}
