// Copies the static UI files (HTML, CSS) next to the compiled UI scripts.
import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('dist/ui', { recursive: true });
cpSync('src/ui/html', 'dist/ui', { recursive: true });
cpSync('src/ui/css', 'dist/ui/css', { recursive: true });
