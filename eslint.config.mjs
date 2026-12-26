const node = {
  process: 'readonly',
  console: 'readonly',
  Buffer: 'readonly',
      URL: 'readonly',
  fetch: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  AbortSignal: 'readonly',
};
const browser = Object.fromEntries(
  'window document navigator location localStorage indexedDB crypto performance matchMedia innerWidth innerHeight devicePixelRatio addEventListener dispatchEvent requestAnimationFrame CustomEvent WebSocket Blob URL URLSearchParams TextEncoder TextDecoder createImageBitmap fetch AudioContext atob btoa setTimeout clearTimeout setInterval console getComputedStyle'
    .split(' ')
    .map(k => [k, 'readonly']),
);
const rules = {
  'no-undef': 'error',
  'no-const-assign': 'error',
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-unreachable': 'error',
};
export default [
  { ignores: ['node_modules/', 'dist*/', 'data/', 'game/src/'] }, // game/src is checked after joining, see below
  {
    files: ['server/**/*.js', 'server/**/*.mjs', 'tools/**/*.mjs', 'game/*.mjs', '*.mjs'],
    languageOptions: { sourceType: 'module', globals: { ...node } },
    rules,
  },
  { files: ['game/client/*.js'], languageOptions: { sourceType: 'script', globals: browser }, rules },
  { files: ['.lint/game.js'], languageOptions: { sourceType: 'script', globals: browser }, rules },
  { files: ['server/test/browser.mjs', 'server/test/live.mjs'], languageOptions: { sourceType: 'module', globals: { ...node, window: 'readonly', document: 'readonly', __y: 'readonly' } }, rules },
];
