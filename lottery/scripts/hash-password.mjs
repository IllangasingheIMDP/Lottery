import { text } from 'node:stream/consumers';
import { hashPassword, newPasswordAllowed, PASSWORD_REQUIREMENTS } from '../src/lib/passwords.mjs';
import { readSecret } from './read-secret.mjs';

if (process.argv.length !== 2) {
  console.error('Run this script without arguments and enter your password at the prompt.');
  process.exitCode = 1;
} else {
  try {
    const password = process.stdin.isTTY
      ? await readSecret('Password (input hidden): ')
      : (await text(process.stdin)).replace(/\r?\n$/, '');
    if (!newPasswordAllowed(password)) {
      console.error(PASSWORD_REQUIREMENTS);
      process.exitCode = 1;
    } else {
      console.log(await hashPassword(password));
    }
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
    process.exitCode = 130;
  }
}
