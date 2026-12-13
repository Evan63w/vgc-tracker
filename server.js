import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/scoring.js': ['scoring.js', 'text/javascript; charset=utf-8'],
  '/team-sprites.js': ['team-sprites.js', 'text/javascript; charset=utf-8'],
  '/published-results.json': ['published-results.json', 'application/json; charset=utf-8'],
  '/sprite-index.json': ['sprite-index.json', 'application/json; charset=utf-8']
};
const port = Number(process.env.PORT || 4179);

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = files[path];
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(join(root, file[0]));
    res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' }).end(body);
  } catch (error) {
    console.error('Could not serve file:', error);
    res.writeHead(500).end('Could not load the app');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Road to Chicago running at http://localhost:${port}`);
});
