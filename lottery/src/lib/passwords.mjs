import { Algorithm, hash, verify } from '@node-rs/argon2';

const argonOptions = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
// Use a dummy hash so unknown accounts still perform Argon2id verification.
const dummyArgon = '$argon2id$v=19$m=19456,t=2,p=1$kBvNiD+3KdYNJ3l3ufk4Cg$6kfBsiEAAVAT1YZSpesmdNf7NFFLQ6rseHk6foLHDw4';

export const PASSWORD_REQUIREMENTS = 'Use between 15 and 128 characters.';

export function newPasswordAllowed(password) {
  if (typeof password !== 'string') return false;
  const length = [...password].length;
  return length >= 15 && length <= 128;
}

export function hashPassword(password) {
  return hash(password, argonOptions);
}

export async function verifyPassword(password, storedHash) {
  const isArgon2id = typeof storedHash === 'string' && storedHash.startsWith('$argon2id$');
  const matches = await verify(isArgon2id ? storedHash : dummyArgon, password).catch(() => false);
  return isArgon2id && matches;
}
