import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

// OWASP Argon2id minimum: 19 MiB, 2 iterations, 1 parallel lane (preserved from monolith).
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export const hashPassword = (password: string): Promise<string> =>
  argon2.hash(password, ARGON2_OPTIONS);

const dummyHashPromise = hashPassword(randomBytes(32).toString('hex'));

export async function verifyPassword(
  passwordHash: string | null | undefined,
  password: string,
): Promise<boolean> {
  const hashToCheck = passwordHash || (await dummyHashPromise);
  try {
    return await argon2.verify(hashToCheck, password);
  } catch {
    return false;
  }
}
