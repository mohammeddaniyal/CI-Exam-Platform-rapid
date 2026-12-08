import crypto from 'crypto';

/**
 * Security & Credential Engine for Code Impact Exam
 * 
 * Cryptographically secure generation, scrypt hashing, and constant-time verification
 * for Student Reference Numbers and Private Access Codes.
 * 
 * Standards:
 * - Student Reference: CI-YYYY-XXXXX (Cryptographically random, collision-checked, non-sequential).
 * - Private Access Code: XXXX-XXXX (Cryptographically random, unambiguous alphabet, 32^8 entropy).
 * - Hash: scrypt (RFC 7914) with unique 16-byte salt per credential.
 * - Verification: Constant-time timingSafeEqual comparison.
 * - Storage: Plaintext access codes are NEVER persisted.
 */

// Unambiguous alphabet omitting 0, O, 1, I to eliminate student reading/transcription errors
const SAFE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 characters

// scrypt memory-hard cost parameters (OWASP recommended baseline)
const SCRYPT_PARAMS = {
  N: 16384, // CPU/memory cost parameter (2^14)
  r: 8,     // Block size
  p: 1,     // Parallelization
};
const KEY_LEN = 64; // 64 bytes = 128 hex chars
const SALT_BYTES = 16;

/**
 * Generates random characters from the unambiguous 32-character alphabet
 * using Node.js crypto.randomBytes (unbiased rejection-free selection).
 */
function generateRandomAlphabetString(length: number): string {
  const bytes = crypto.randomBytes(length);
  let result = '';
  for (let i = 0; i < length; i++) {
    // 32 divides 256 evenly (256 / 32 = 8), so `byte % 32` has ZERO modulo bias.
    const index = bytes[i] % SAFE_ALPHABET.length;
    result += SAFE_ALPHABET[index];
  }
  return result;
}

/**
 * Generates a unique, non-sequential Student Reference Number.
 * Format: CI-{YEAR}-{XXXXX} (e.g., CI-2026-7KM9P)
 */
export function generateStudentReference(year: number = new Date().getFullYear()): string {
  const randomSuffix = generateRandomAlphabetString(5);
  return `CI-${year}-${randomSuffix}`;
}

/**
 * Normalizes a student reference number (uppercase, trimmed).
 */
export function normalizeStudentReference(ref: string): string {
  return ref.trim().toUpperCase();
}

/**
 * Validates the format of a Student Reference Number.
 * Must match CI-YYYY-XXXXX where X is in SAFE_ALPHABET.
 */
export function isValidStudentReference(ref: string): boolean {
  if (!ref || typeof ref !== 'string') return false;
  const normalized = normalizeStudentReference(ref);
  const regex = /^CI-\d{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/;
  return regex.test(normalized);
}

/**
 * Generates a cryptographically secure, random Private Access Code.
 * Format: XXXX-XXXX (e.g. 7K9P-X2MD)
 * Entropy: 32^8 = 1,099,511,627,776 combinations (~40 bits of entropy).
 */
export function generatePrivateAccessCode(): string {
  const part1 = generateRandomAlphabetString(4);
  const part2 = generateRandomAlphabetString(4);
  return `${part1}-${part2}`;
}

/**
 * Normalizes a private access code for validation / checking:
 * Removes spaces and hyphens, converts to uppercase.
 */
export function normalizeAccessCode(code: string): string {
  return code.replace(/[\s-]/g, '').trim().toUpperCase();
}

/**
 * Validates the syntax of a candidate access code (with or without hyphen).
 */
export function isValidAccessCode(code: string): boolean {
  if (!code || typeof code !== 'string') return false;
  const normalized = normalizeAccessCode(code);
  const regex = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;
  return regex.test(normalized);
}

function scryptAsync(
  password: string,
  salt: string,
  keyLen: number,
  options: crypto.ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

/**
 * Hashes a plaintext Private Access Code using async scrypt with a fresh cryptographic salt.
 * Plaintext is never persisted.
 */
export async function hashAccessCode(plainCode: string): Promise<{ hash: string; salt: string }> {
  const normalized = normalizeAccessCode(plainCode);
  if (!isValidAccessCode(normalized)) {
    throw new Error('Cannot hash invalid access code format.');
  }

  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derivedKey = await scryptAsync(normalized, salt, KEY_LEN, SCRYPT_PARAMS);

  return {
    hash: derivedKey.toString('hex'),
    salt,
  };
}

/**
 * Verifies a candidate Private Access Code against a stored scrypt hash and salt
 * using async scrypt and constant-time timingSafeEqual comparison.
 */
export async function verifyAccessCode(
  candidateCode: string,
  storedHash: string,
  salt: string
): Promise<boolean> {
  try {
    if (!candidateCode || !storedHash || !salt) return false;
    const normalized = normalizeAccessCode(candidateCode);
    if (!isValidAccessCode(normalized)) return false;

    const candidateKey = await scryptAsync(normalized, salt, KEY_LEN, SCRYPT_PARAMS);
    const storedBuffer = Buffer.from(storedHash, 'hex');

    if (candidateKey.length !== storedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(candidateKey, storedBuffer);
  } catch {
    return false;
  }
}

/**
 * Generates an unpredictable 192-bit CSPRNG URL-safe invitation token for exam sessions.
 */
export function generateSessionInvitationToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Computes a deterministic SHA-256 hex hash of a high-entropy session invitation token.
 */
export function hashSessionInvitationToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

/**
 * Validates URL-safe invitation token syntax cleanly before querying.
 */
export function isValidSessionInvitationTokenFormat(rawToken: string): boolean {
  return typeof rawToken === 'string' && /^[A-Za-z0-9_-]{24,128}$/.test(rawToken.trim());
}

/**
 * Generates a fresh unbiased XXXX-XXXX access code for an exam session.
 */
export function generateSessionAccessCode(): string {
  return generatePrivateAccessCode();
}

/**
 * Hashes a session access code into `scrypt:<saltHex>:<hashHex>` using RFC 7914 scrypt.
 */
export async function hashSessionAccessCode(plainCode: string): Promise<string> {
  const { hash, salt } = await hashAccessCode(plainCode);
  return `scrypt:${salt}:${hash}`;
}

/**
 * Constant-time verification of a student-entered session access code against
 * stored `scrypt:<saltHex>:<hashHex>`.
 */
export async function verifySessionAccessCode(
  candidateCode: string,
  storedEncodedHash: string
): Promise<boolean> {
  if (!candidateCode || !storedEncodedHash || typeof storedEncodedHash !== 'string') {
    return false;
  }
  const parts = storedEncodedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hash] = parts;
  return verifyAccessCode(candidateCode, hash, salt);
}

/**
 * Normalizes student enrollment/roll numbers consistently across validation & uniqueness checks.
 */
export function normalizeEnrollmentNumber(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function isValidEnrollmentNumber(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length >= 2 && trimmed.length <= 64 && /^[A-Za-z0-9][A-Za-z0-9._/\-\s]*$/.test(trimmed);
}
