import { copyFile } from 'node:fs/promises';

await copyFile('dist/index.html', 'dist/铁血长征.html');
