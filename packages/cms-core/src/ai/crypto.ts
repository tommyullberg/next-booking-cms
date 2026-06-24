import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "crypto";

const CIPHER_ALGORITHM = "aes-256-gcm";
const PAYLOAD_VERSION = "v1";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const KEY_LENGTH_BYTES = 32;
const KEY_DERIVATION_SALT = "next-booking-cms-ai-key-v1";

function deriveEncryptionKey(): Buffer {
  const secret =
    process.env.CMS_ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET ||
    "development-secret-change-in-production";

  return scryptSync(secret, KEY_DERIVATION_SALT, KEY_LENGTH_BYTES);
}

/**
 * Encrypts a secret string using AES-256-GCM.
 * Returns a versioned payload: v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>.
 */
export function encryptSecret(plaintext: string): string {
  const key = deriveEncryptionKey();
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(CIPHER_ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    PAYLOAD_VERSION,
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

/**
 * Decrypts a versioned AES-256-GCM payload created by encryptSecret().
 * Throws an error if the payload format is invalid or authentication fails.
 */
export function decryptSecret(payload: string): string {
  if (typeof payload !== "string" || !payload.startsWith(`${PAYLOAD_VERSION}:`)) {
    throw new Error("Invalid encrypted secret format.");
  }

  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
    throw new Error("Invalid encrypted secret payload structure.");
  }

  const [, ivB64, authTagB64, ciphertextB64] = parts;
  if (!ivB64 || !authTagB64 || !ciphertextB64) {
    throw new Error("Encrypted secret payload is missing required components.");
  }

  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error("Invalid encrypted secret IV length.");
  }
  if (authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error("Invalid encrypted secret authentication tag length.");
  }

  const key = deriveEncryptionKey();
  const decipher = createDecipheriv(CIPHER_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

/**
 * Masks an API key for safe display in the admin UI.
 */
export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
  }
  return "••••";
}
