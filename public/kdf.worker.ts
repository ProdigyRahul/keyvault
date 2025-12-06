// Web Worker for PBKDF2 Key Derivation + AES-GCM Wrapping + Recovery Key Generation
// This runs in a separate thread to avoid blocking the UI during intensive crypto operations

// 256-word recovery key wordlist (NATO phonetic alphabet + BIP39 subset)
const RECOVERY_WORDLIST = [
  'ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL',
  'INDIA', 'JULIET', 'KILO', 'LIMA', 'MIKE', 'NOVEMBER', 'OSCAR', 'PAPA',
  'QUEBEC', 'ROMEO', 'SIERRA', 'TANGO', 'UNIFORM', 'VICTOR', 'WHISKEY', 'XRAY',
  'YANKEE', 'ZULU', 'ABANDON', 'ABILITY', 'ABLE', 'ABOUT', 'ABOVE', 'ABSENT',
  'ABSORB', 'ABSTRACT', 'ABSURD', 'ABUSE', 'ACCESS', 'ACCIDENT', 'ACCOUNT', 'ACCUSE',
  'ACHIEVE', 'ACID', 'ACOUSTIC', 'ACQUIRE', 'ACROSS', 'ACT', 'ACTION', 'ACTOR',
  'ACTRESS', 'ACTUAL', 'ADAPT', 'ADD', 'ADDICT', 'ADDRESS', 'ADJUST', 'ADMIT',
  'ADULT', 'ADVANCE', 'ADVICE', 'AEROBIC', 'AFFORD', 'AFRAID', 'AGAIN', 'AGE',
  'AGENT', 'AGREE', 'AHEAD', 'AIM', 'AIR', 'AIRPORT', 'AISLE', 'ALARM',
  'ALBUM', 'ALCOHOL', 'ALERT', 'ALIEN', 'ALL', 'ALLEY', 'ALLOW', 'ALMOST',
  'ALONE', 'ALREADY', 'ALSO', 'ALTER', 'ALWAYS', 'AMATEUR', 'AMAZING', 'AMONG',
  'AMOUNT', 'AMUSED', 'ANALYST', 'ANCHOR', 'ANCIENT', 'ANGER', 'ANGLE', 'ANGRY',
  'ANIMAL', 'ANKLE', 'ANNOUNCE', 'ANNUAL', 'ANOTHER', 'ANSWER', 'ANTENNA', 'ANTIQUE',
  'ANXIETY', 'ANY', 'APART', 'APOLOGY', 'APPEAR', 'APPLE', 'APPROVE', 'APRIL',
  'ARCH', 'ARCTIC', 'AREA', 'ARENA', 'ARGUE', 'ARM', 'ARMED', 'ARMOR',
  'ARMY', 'AROUND', 'ARRANGE', 'ARREST', 'ARRIVE', 'ARROW', 'ART', 'ARTEFACT',
  'ARTIST', 'ARTWORK', 'ASK', 'ASPECT', 'ASSAULT', 'ASSET', 'ASSIST', 'ASSUME',
  'ASTHMA', 'ATHLETE', 'ATOM', 'ATTACK', 'ATTEND', 'ATTITUDE', 'ATTRACT', 'AUCTION',
  'AUDIT', 'AUGUST', 'AUNT', 'AUTHOR', 'AUTO', 'AUTUMN', 'AVERAGE', 'AVOCADO',
  'AVOID', 'AWAKE', 'AWARE', 'AWAY', 'AWESOME', 'AWFUL', 'AWKWARD', 'AXIS',
  'BABY', 'BACHELOR', 'BACON', 'BADGE', 'BAG', 'BALANCE', 'BALCONY', 'BALL',
  'BAMBOO', 'BANANA', 'BANNER', 'BAR', 'BARELY', 'BARGAIN', 'BARREL', 'BASE',
  'BASIC', 'BASKET', 'BATTLE', 'BEACH', 'BEAN', 'BEAUTY', 'BECAUSE', 'BECOME',
  'BEEF', 'BEFORE', 'BEGIN', 'BEHAVE', 'BEHIND', 'BELIEVE', 'BELOW', 'BELT',
  'BENCH', 'BENEFIT', 'BEST', 'BETRAY', 'BETTER', 'BETWEEN', 'BEYOND', 'BICYCLE',
  'BID', 'BIKE', 'BIND', 'BIOLOGY', 'BIRD', 'BIRTH', 'BITTER', 'BLACK',
  'BLADE', 'BLAME', 'BLANKET', 'BLAST', 'BLEAK', 'BLESS', 'BLIND', 'BLOOD',
  'BLOSSOM', 'BLOUSE', 'BLUE', 'BLUR', 'BLUSH', 'BOARD', 'BOAT', 'BODY',
  'BOIL', 'BOMB', 'BONE', 'BONUS', 'BOOK', 'BOOST', 'BORDER', 'BORING',
  'BORROW', 'BOSS', 'BOTTOM', 'BOUNCE', 'BOX', 'BOY', 'BRACKET', 'BRAIN',
  'BRAND', 'BRASS', 'BRAVE', 'BREAD', 'BREEZE', 'BRICK', 'BRIDGE', 'BRIEF',
  'BRIGHT', 'BRING', 'BRISK', 'BROCCOLI', 'BROKEN', 'BRONZE', 'BROOM', 'BROTHER',
  'BROWN', 'BRUSH', 'BUBBLE', 'BUDDY', 'BUDGET', 'BUFFALO', 'BUILD', 'BULB',
  'BULK', 'BULLET', 'BUNDLE', 'BUNKER', 'BURDEN', 'BURGER', 'BURST', 'BUS',
  'BUSINESS', 'BUSY', 'BUTTER', 'BUYER', 'BUZZ', 'CABBAGE', 'CABIN', 'CABLE',
  'CACTUS', 'CAGE', 'CAKE', 'CALL', 'CALM', 'CAMERA', 'CAMP', 'CAN',
];

// Message types
interface KDFWrapRequest {
  type: 'derive-and-wrap';
  password: string;
  userId: string;
}

interface KDFUnwrapRequest {
  type: 'unwrap';
  password: string;
  userId: string;
  wrappedVaultKey: string;
  wrappedKeyIV: string;
  kdfSalt: string;
  kdfIterations: number;
}

interface KDFRewrapRequest {
  type: 'rewrap';
  vaultKey: string;        // Base64 existing vault key
  newPassword: string;     // New master password
  userId: string;
}

interface KDFWrapResponse {
  type: 'wrapped';
  vaultKey: string;                  // Base64 plaintext vault key (for immediate use)
  wrappedVaultKey: string;          // Base64
  wrappedKeyIV: string;              // Base64
  kdfSalt: string;                   // Base64
  recoveryKey: string;               // Plaintext (e.g., "ALPHA-BRAVO-CHARLIE-DELTA-ECHO-FOXTROT")
  recoveryKeyHash: string;           // Hex SHA-256
  wrappedVaultKeyByRecovery: string; // Base64
  wrappedKeyIVByRecovery: string;    // Base64
  error?: string;
}

interface KDFUnwrapResponse {
  type: 'unwrapped';
  vaultKey: string; // Base64 vault key (ready to use for encrypting secrets)
  error?: string;
}

interface KDFRewrapResponse {
  type: 'rewrapped';
  wrappedVaultKey: string;  // Base64 - vault key wrapped with new password
  wrappedKeyIV: string;     // Base64 - IV for new wrapping
  kdfSalt: string;          // Base64 - new salt for new password
  error?: string;
}

type WorkerMessage = KDFWrapRequest | KDFUnwrapRequest | KDFRewrapRequest;

// Utility: ArrayBuffer to Base64
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Utility: Base64 to ArrayBuffer
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// Main worker message handler
self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
  const message = event.data;

  if (message.type === 'derive-and-wrap') {
    await handleDeriveAndWrap(message);
  } else if (message.type === 'unwrap') {
    await handleUnwrap(message);
  } else if (message.type === 'rewrap') {
    await handleRewrap(message);
  } else {
    self.postMessage({
      type: 'wrapped',
      error: 'Invalid message type'
    } as KDFWrapResponse);
  }
};

// Handler: Derive KEK + Wrap Vault Key + Generate Recovery Key
async function handleDeriveAndWrap(message: KDFWrapRequest) {
  const { password, userId } = message;

  try {
    const enc = new TextEncoder();

    // 1. Generate random materials
    const kdfSalt = crypto.getRandomValues(new Uint8Array(16)); // 16 bytes for PBKDF2 salt
    const vaultKey = crypto.getRandomValues(new Uint8Array(32)); // 256-bit vault key
    const iv = crypto.getRandomValues(new Uint8Array(12)); // 12 bytes IV for AES-GCM
    const ivRecovery = crypto.getRandomValues(new Uint8Array(12)); // Separate IV for recovery wrapping

    // 2. Derive KEK from master password using PBKDF2
    const passwordKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const kek = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: kdfSalt,
        iterations: 600000, // OWASP recommended (2023)
        hash: 'SHA-256',
      },
      passwordKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    // 3. Wrap vault key with AAD binding (prevents ciphertext substitution attacks)
    const aad = enc.encode(`user:${userId}`);
    const wrappedVaultKeyBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      kek,
      vaultKey
    );

    // 4. Generate recovery key (6 random words from 256-word list)
    const recoveryWords: string[] = [];
    const randomIndices = crypto.getRandomValues(new Uint8Array(6));
    for (let i = 0; i < 6; i++) {
      const index = randomIndices[i] % RECOVERY_WORDLIST.length;
      recoveryWords.push(RECOVERY_WORDLIST[index]);
    }
    const recoveryKey = recoveryWords.join('-');

    // 5. Hash recovery key (SHA-256) for storage in database
    const recoveryKeyBuffer = enc.encode(recoveryKey);
    const recoveryHashBuffer = await crypto.subtle.digest('SHA-256', recoveryKeyBuffer);
    const recoveryKeyHash = Array.from(new Uint8Array(recoveryHashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    // 6. Derive KEK from recovery key (same PBKDF2 params, same salt)
    const recoveryPasswordKey = await crypto.subtle.importKey(
      'raw',
      recoveryKeyBuffer,
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const recoveryKEK = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: kdfSalt, // Use same salt as master password
        iterations: 600000,
        hash: 'SHA-256',
      },
      recoveryPasswordKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    // 7. Wrap vault key with recovery KEK (with same AAD binding)
    const wrappedVaultKeyByRecoveryBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: ivRecovery, additionalData: aad },
      recoveryKEK,
      vaultKey
    );

    // 8. Send encrypted materials back to main thread
    self.postMessage({
      type: 'wrapped',
      vaultKey: arrayBufferToBase64(vaultKey.buffer), // Plaintext vault key for immediate use
      wrappedVaultKey: arrayBufferToBase64(wrappedVaultKeyBuffer),
      wrappedKeyIV: arrayBufferToBase64(iv.buffer),
      kdfSalt: arrayBufferToBase64(kdfSalt.buffer),
      recoveryKey,
      recoveryKeyHash,
      wrappedVaultKeyByRecovery: arrayBufferToBase64(wrappedVaultKeyByRecoveryBuffer),
      wrappedKeyIVByRecovery: arrayBufferToBase64(ivRecovery.buffer),
    } as KDFWrapResponse);
  } catch (error) {
    self.postMessage({
      type: 'wrapped',
      error: error instanceof Error ? error.message : 'Unknown error during key derivation'
    } as KDFWrapResponse);
  }
}

// Handler: Unwrap Vault Key (for vault unlock)
async function handleUnwrap(message: KDFUnwrapRequest) {
  const { password, userId, wrappedVaultKey, wrappedKeyIV, kdfSalt, kdfIterations } = message;

  try {
    const enc = new TextEncoder();

    // 1. Convert base64 to ArrayBuffer
    const saltBuffer = base64ToArrayBuffer(kdfSalt);
    const ivBuffer = base64ToArrayBuffer(wrappedKeyIV);
    const wrappedKeyBuffer = base64ToArrayBuffer(wrappedVaultKey);

    // 2. Derive KEK from master password (same as during setup)
    const passwordKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const kek = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBuffer,
        iterations: kdfIterations,
        hash: 'SHA-256',
      },
      passwordKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    // 3. Unwrap vault key with AAD binding (must match wrapping AAD)
    const aad = enc.encode(`user:${userId}`);
    const vaultKeyBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBuffer, additionalData: aad },
      kek,
      wrappedKeyBuffer
    );

    // 4. Send unwrapped vault key back to main thread
    self.postMessage({
      type: 'unwrapped',
      vaultKey: arrayBufferToBase64(vaultKeyBuffer),
    } as KDFUnwrapResponse);
  } catch {
    // Decryption failure = wrong password or tampered ciphertext
    self.postMessage({
      type: 'unwrapped',
      error: 'Incorrect password or corrupted vault key'
    } as KDFUnwrapResponse);
  }
}

// Handler: Rewrap Vault Key (for master password reset)
async function handleRewrap(message: KDFRewrapRequest) {
  const { vaultKey, newPassword, userId } = message;

  try {
    const enc = new TextEncoder();

    // 1. Convert existing vault key from base64
    const vaultKeyBuffer = base64ToArrayBuffer(vaultKey);

    // 2. Generate new random salt for new password
    const kdfSalt = crypto.getRandomValues(new Uint8Array(16));

    // 3. Derive new KEK from new password
    const passwordKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(newPassword),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const newKEK = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: kdfSalt,
        iterations: 600000,
        hash: 'SHA-256',
      },
      passwordKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    // 4. Generate new random IV
    const iv = crypto.getRandomValues(new Uint8Array(12));

    // 5. Wrap vault key with new KEK (with AAD binding)
    const aad = enc.encode(`user:${userId}`);
    const wrappedVaultKeyBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      newKEK,
      vaultKeyBuffer
    );

    // 6. Send new wrapped materials back to main thread
    self.postMessage({
      type: 'rewrapped',
      wrappedVaultKey: arrayBufferToBase64(wrappedVaultKeyBuffer),
      wrappedKeyIV: arrayBufferToBase64(iv.buffer),
      kdfSalt: arrayBufferToBase64(kdfSalt.buffer),
    } as KDFRewrapResponse);
  } catch (error) {
    self.postMessage({
      type: 'rewrapped',
      error: error instanceof Error ? error.message : 'Unknown error during key rewrapping'
    } as KDFRewrapResponse);
  }
}

// Export types for main thread usage
export type { KDFWrapRequest, KDFUnwrapRequest, KDFRewrapRequest, KDFWrapResponse, KDFUnwrapResponse, KDFRewrapResponse };
