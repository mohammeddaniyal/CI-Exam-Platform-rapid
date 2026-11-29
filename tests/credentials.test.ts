import crypto from 'crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  generateStudentReference,
  isValidStudentReference,
  normalizeStudentReference,
  generatePrivateAccessCode,
  isValidAccessCode,
  normalizeAccessCode,
  hashAccessCode,
  verifyAccessCode,
} from '../src/lib/security/credentials';
import { ExamRepository } from '../src/lib/data/exam-repository';

describe('Phase 1: Cryptographic Credentials & Identity Architecture', () => {
  const currentYear = new Date().getFullYear();

  describe('1. Student Reference Number Generation & Validation', () => {
    it('generates references matching CI-YYYY-XXXXX format', () => {
      const ref = generateStudentReference();
      expect(ref).toMatch(new RegExp(`^CI-${currentYear}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$`));
      expect(isValidStudentReference(ref)).toBe(true);
    });

    it('generates non-sequential, random references with high entropy', () => {
      const count = 200;
      const set = new Set<string>();
      for (let i = 0; i < count; i++) {
        const ref = generateStudentReference();
        expect(set.has(ref)).toBe(false); // Zero collisions across 200 rapid samples
        set.add(ref);
      }
      expect(set.size).toBe(count);
    });

    it('normalizes references with whitespace and lowercase', () => {
      const raw = `  ci-${currentYear}-7k9px  `;
      expect(normalizeStudentReference(raw)).toBe(`CI-${currentYear}-7K9PX`);
      expect(isValidStudentReference(raw)).toBe(true);
    });

    it('rejects invalid or ambiguous reference numbers', () => {
      expect(isValidStudentReference('')).toBe(false);
      expect(isValidStudentReference('ROLL-102')).toBe(false);
      expect(isValidStudentReference(`CI-${currentYear}-01234`)).toBe(false); // '0' and '1' are excluded
      expect(isValidStudentReference(`CI-${currentYear}-ABCD`)).toBe(false);   // Too short (4 chars)
      expect(isValidStudentReference(`CI-${currentYear}-ABCDEFG`)).toBe(false); // Too long (7 chars)
    });
  });

  describe('2. Private Access Code Generation & Validation', () => {
    it('generates 8-character codes in XXXX-XXXX format from unambiguous alphabet', () => {
      const code = generatePrivateAccessCode();
      expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
      expect(isValidAccessCode(code)).toBe(true);
    });

    it('normalizes access codes by removing hyphens and whitespace', () => {
      expect(normalizeAccessCode(' 7k9p - x2md ')).toBe('7K9PX2MD');
      expect(normalizeAccessCode('7K9P-X2MD')).toBe('7K9PX2MD');
    });

    it('validates codes with or without hyphens and in any casing', () => {
      expect(isValidAccessCode('7k9p-x2md')).toBe(true);
      expect(isValidAccessCode('7K9PX2MD')).toBe(true);
      expect(isValidAccessCode('7K9P-X2M')).toBe(false); // 7 chars (too short)
      expect(isValidAccessCode('7K9P-X2MD9')).toBe(false); // 9 chars (too long)
      expect(isValidAccessCode('7K9P-01IL')).toBe(false); // Contains forbidden ambiguous chars: 0, 1, I
    });
  });

  describe('3. Memory-Hard scrypt Hashing & Constant-Time Verification', () => {
    it('hashes access code with unique salt on every invocation', async () => {
      const code = '7K9P-X2MD';
      const hash1 = await hashAccessCode(code);
      const hash2 = await hashAccessCode(code);

      expect(hash1.hash).toBeDefined();
      expect(hash1.salt).toBeDefined();
      expect(hash1.hash.length).toBe(128); // 64 bytes = 128 hex chars
      expect(hash1.salt.length).toBe(32);  // 16 bytes = 32 hex chars

      // Different random salt ensures distinct hashes for identical passwords
      expect(hash1.salt).not.toBe(hash2.salt);
      expect(hash1.hash).not.toBe(hash2.hash);
    });

    it('verifies valid candidate code against stored scrypt hash and salt', async () => {
      const code = generatePrivateAccessCode();
      const { hash, salt } = await hashAccessCode(code);

      // Exact match
      expect(await verifyAccessCode(code, hash, salt)).toBe(true);

      // Case-insensitive & hyphen-agnostic match
      const unhyphenated = normalizeAccessCode(code).toLowerCase();
      expect(await verifyAccessCode(unhyphenated, hash, salt)).toBe(true);
    });

    it('preserves full compatibility with previously stored scrypt hashes and handles concurrent async verification cleanly', async () => {
      const legacyCode = '7K9P-X2MD';
      const normalized = normalizeAccessCode(legacyCode);
      const legacySalt = '00112233445566778899aabbccddeeff';
      const legacyHash = crypto
        .scryptSync(normalized, legacySalt, 64, { N: 16384, r: 8, p: 1 })
        .toString('hex');

      const codes = ['7K9P-X2MD', '2B3C-4D5E', '9X8Y-7W6Z', '4M5N-6P7Q'];
      const generatedHashes = await Promise.all(codes.map((c) => hashAccessCode(c)));
      const checks = await Promise.all([
        verifyAccessCode(legacyCode, legacyHash, legacySalt),
        verifyAccessCode('WRONG-CODE', legacyHash, legacySalt),
        ...generatedHashes.map((entry, idx) => verifyAccessCode(codes[idx], entry.hash, entry.salt)),
      ]);

      expect(checks).toEqual([true, false, true, true, true, true]);
    });

    it('rejects incorrect access codes in constant time', async () => {
      const code = '7K9P-X2MD';
      const wrongCode = '8M3Q-Y4NP';
      const { hash, salt } = await hashAccessCode(code);

      expect(await verifyAccessCode(wrongCode, hash, salt)).toBe(false);
      expect(await verifyAccessCode('7K9P-X2ME', hash, salt)).toBe(false); // 1 character difference
    });

    it('safely handles empty or malformed inputs without throwing', async () => {
      expect(await verifyAccessCode('', '', '')).toBe(false);
      expect(await verifyAccessCode('invalid', 'short', 'salt')).toBe(false);
    });
  });

  describe('4. ExamRepository Credential Lifecycle & Invariants', () => {
    let examId: string;

    beforeEach(async () => {
      const exam = await ExamRepository.createExam({
        title: 'Phase 1 Credential Lifecycle Test Exam',
        description: 'Verifying automatic credentials and access code security.',
        instructions: 'Test instructions',
        durationMinutes: 60,
        status: 'published',
        sections: [
          {
            id: 'sec-1',
            title: 'Section 1',
            order: 1,
            questionIds: ['HTML-D01-S02-001']
          }
        ]
      });
      examId = exam.id;
    });

    it('automatically assigns unique Student Reference Number and scrypt credentials on registration', async () => {
      const result = await ExamRepository.startSubmission(examId, {
        studentName: 'Jordan Vance',
        studentEmail: 'jordan.vance@example.com'
      });

      expect(result.id).toBeDefined();
      expect(result.studentReference).toMatch(new RegExp(`^CI-${currentYear}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$`));
      expect(result.accessCode).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
      expect(result.accessCodeHash).toBeDefined();
      expect(result.accessCodeSalt).toBeDefined();

      // Verify that the plaintext access code can be validated against the stored hash
      expect(await verifyAccessCode(result.accessCode, result.accessCodeHash!, result.accessCodeSalt!)).toBe(true);
    });

    it('CRITICAL SECURITY INVARIANT: never persists plaintext access code in repository store', async () => {
      const result = await ExamRepository.startSubmission(examId, {
        studentName: 'Taylor Morgan'
      });

      const retrieved = await ExamRepository.getSubmission(result.id);
      expect(retrieved).toBeDefined();
      // Plaintext accessCode must NOT exist on retrieved submission from storage
      expect((retrieved as any).accessCode).toBeUndefined();
      // Hash and salt must be present
      expect(retrieved?.accessCodeHash).toBeDefined();
      expect(retrieved?.accessCodeSalt).toBeDefined();
    });

    it('retrieves submission by Student Reference Number', async () => {
      const result = await ExamRepository.startSubmission(examId, {
        studentName: 'Morgan Riley'
      });

      const found = await ExamRepository.getSubmissionByReference(result.studentReference);
      expect(found).toBeDefined();
      expect(found?.id).toBe(result.id);
      expect(found?.studentName).toBe('Morgan Riley');

      // Normalization check: lowercase lookup succeeds
      const lowerFound = await ExamRepository.getSubmissionByReference(result.studentReference.toLowerCase());
      expect(lowerFound?.id).toBe(result.id);
    });

    it('enforces idempotency when clientAttemptKey is provided on network retry', async () => {
      const attemptKey = `att-test-${Date.now()}`;

      // First call
      const sub1 = await ExamRepository.startSubmission(examId, {
        studentName: 'Casey Diaz',
        clientAttemptKey: attemptKey
      });

      // Simulated network retry with identical attempt key
      const sub2 = await ExamRepository.startSubmission(examId, {
        studentName: 'Casey Diaz',
        clientAttemptKey: attemptKey
      });

      // Must return the existing active submission, not create a duplicate
      expect(sub2.id).toBe(sub1.id);
      expect(sub2.studentReference).toBe(sub1.studentReference);
      expect(sub2.isExistingAttempt).toBe(true);
    });

    it('rejects registration with missing or empty student name', async () => {
      await expect(
        ExamRepository.startSubmission(examId, {
          studentName: '   '
        })
      ).rejects.toThrow('Student name is required');
    });
  });
});
