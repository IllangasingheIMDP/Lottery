import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

export async function readSecret(message) {
  if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal to enter the password.');

  const sink = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const prompt = createInterface({ input: process.stdin, output: sink, terminal: true, historySize: 0 });
  const abort = new AbortController();
  prompt.once('SIGINT', () => abort.abort());
  process.stderr.write(message);
  try {
    return await prompt.question('', { signal: abort.signal });
  } finally {
    prompt.close();
    process.stderr.write('\n');
  }
}
