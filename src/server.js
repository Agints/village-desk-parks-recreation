import path from 'node:path';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3002);
const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'data/parks-recreation.db');

const app = createApp({ dbPath: DB_PATH });

app.listen(PORT, () => {
  console.log(`Village Desk Parks & Recreation Lite listening on http://localhost:${PORT}`);
});
