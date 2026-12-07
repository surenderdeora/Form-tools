/**
 * Encrypts a PDF with the standard security handler, revision 3 (RC4, 128-bit key), following
 * ISO 32000-1 §7.6.3 (algorithms 1, 2, 3 and 5). Fixture tooling only: it produces the encrypted
 * test files the engine must refuse (PDF_ENCRYPTED); the engine itself never decrypts anything.
 */
import { createHash } from 'node:crypto';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFNumber,
  PDFRawStream,
  PDFString,
  type PDFObject,
  type PDFRef,
} from 'pdf-lib';

const PASSWORD_PADDING = Uint8Array.from([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);
const KEY_LENGTH = 16;
/** All permissions granted (bits 1–2 must be 0, unused high bits 1). */
const PERMISSIONS = -4;

function md5(...parts: Uint8Array[]): Uint8Array {
  const hash = createHash('md5');
  for (const part of parts) hash.update(part);
  return new Uint8Array(hash.digest());
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const state = Uint8Array.from({ length: 256 }, (_, index) => index);
  const swap = (a: number, b: number): void => {
    const held = state.at(a) ?? 0;
    state[a] = state.at(b) ?? 0;
    state[b] = held;
  };
  let j = 0;
  for (let i = 0; i < 256; i += 1) {
    j = (j + (state.at(i) ?? 0) + (key.at(i % key.length) ?? 0)) & 0xff;
    swap(i, j);
  }
  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  for (let index = 0; index < data.length; index += 1) {
    i = (i + 1) & 0xff;
    j = (j + (state.at(i) ?? 0)) & 0xff;
    swap(i, j);
    const k = state.at(((state.at(i) ?? 0) + (state.at(j) ?? 0)) & 0xff) ?? 0;
    out[index] = (data.at(index) ?? 0) ^ k;
  }
  return out;
}

function padPassword(password: string): Uint8Array {
  const bytes = new TextEncoder().encode(password).subarray(0, 32);
  const out = new Uint8Array(32);
  out.set(bytes);
  out.set(PASSWORD_PADDING.subarray(0, 32 - bytes.length), bytes.length);
  return out;
}

function xorKey(key: Uint8Array, value: number): Uint8Array {
  return key.map((byte) => byte ^ value);
}

/** Algorithm 3: the owner password entry. */
function ownerEntry(ownerPassword: string, userPassword: string): Uint8Array {
  let hash = md5(padPassword(ownerPassword));
  for (let round = 0; round < 50; round += 1) hash = md5(hash);
  const key = hash.subarray(0, KEY_LENGTH);
  let entry = rc4(key, padPassword(userPassword));
  for (let round = 1; round <= 19; round += 1) entry = rc4(xorKey(key, round), entry);
  return entry;
}

/** Algorithm 2: the file encryption key. */
function fileKey(userPassword: string, owner: Uint8Array, id: Uint8Array): Uint8Array {
  const permissions = new Uint8Array(4);
  new DataView(permissions.buffer).setInt32(0, PERMISSIONS, true);
  let hash = md5(padPassword(userPassword), owner, permissions, id);
  for (let round = 0; round < 50; round += 1) hash = md5(hash.subarray(0, KEY_LENGTH));
  return hash.subarray(0, KEY_LENGTH);
}

/** Algorithm 5: the user password entry. */
function userEntry(key: Uint8Array, id: Uint8Array): Uint8Array {
  let entry = rc4(key, md5(PASSWORD_PADDING, id));
  for (let round = 1; round <= 19; round += 1) entry = rc4(xorKey(key, round), entry);
  const out = new Uint8Array(32);
  out.set(entry);
  return out;
}

/** Algorithm 1: the key for one object's strings and streams. */
function objectKey(key: Uint8Array, ref: PDFRef): Uint8Array {
  const suffix = Uint8Array.of(
    ref.objectNumber & 0xff,
    (ref.objectNumber >> 8) & 0xff,
    (ref.objectNumber >> 16) & 0xff,
    ref.generationNumber & 0xff,
    (ref.generationNumber >> 8) & 0xff,
  );
  return md5(key, suffix).subarray(0, Math.min(KEY_LENGTH + 5, 16));
}

function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('hex');
}

function encryptValue(value: PDFObject, key: Uint8Array): PDFObject {
  if (value instanceof PDFString || value instanceof PDFHexString) {
    return PDFHexString.of(hex(rc4(key, value.asBytes())));
  }
  if (value instanceof PDFArray) {
    for (let index = 0; index < value.size(); index += 1) {
      value.set(index, encryptValue(value.get(index), key));
    }
  } else if (value instanceof PDFDict) {
    for (const [name, entry] of value.entries()) value.set(name, encryptValue(entry, key));
  }
  return value;
}

export async function encryptPdf(
  plain: Uint8Array,
  passwords: { readonly user: string; readonly owner: string },
): Promise<Uint8Array> {
  const document = await PDFDocument.load(plain, { updateMetadata: false });
  const { context } = document;
  const id = md5(new TextEncoder().encode(`fixture:${passwords.user}:${passwords.owner}`));
  const owner = ownerEntry(passwords.owner, passwords.user);
  const key = fileKey(passwords.user, owner, id);
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    const perObject = objectKey(key, ref);
    if (object instanceof PDFRawStream) {
      encryptValue(object.dict, perObject);
      context.assign(ref, PDFRawStream.of(object.dict, rc4(perObject, object.contents)));
    } else {
      context.assign(ref, encryptValue(object, perObject));
    }
  }
  const encrypt = context.obj({
    Filter: 'Standard',
    V: 2,
    R: 3,
    Length: KEY_LENGTH * 8,
    P: PDFNumber.of(PERMISSIONS),
    O: PDFHexString.of(hex(owner)),
    U: PDFHexString.of(hex(userEntry(key, id))),
  });
  context.trailerInfo.Encrypt = context.register(encrypt);
  context.trailerInfo.ID = context.obj([PDFHexString.of(hex(id)), PDFHexString.of(hex(id))]);
  return document.save({
    useObjectStreams: false,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });
}
