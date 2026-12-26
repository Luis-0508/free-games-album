// One claim run without the app, for the daily task or cron: node src/run.js
import { runJob } from './jobs.js';

try {
  const { ok } = await runJob('claim', { onLine: line => console.log(line) });
  process.exitCode = ok ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
