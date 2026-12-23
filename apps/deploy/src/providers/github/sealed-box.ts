import { blake2b } from "@noble/hashes/blake2.js";
import nacl from "tweetnacl";

// libsodium's crypto_box_seal, which GitHub requires for Actions secrets. A fresh key pair per
// message; the nonce is BLAKE2b-192 of the two public keys, so only the recipient can open it.
export function sealedBox(message: Uint8Array, recipientPublicKey: Uint8Array) {
  const ephemeral = nacl.box.keyPair();
  const nonce = blake2b(
    new Uint8Array([...ephemeral.publicKey, ...recipientPublicKey]),
    { dkLen: nacl.box.nonceLength },
  );
  const boxed = nacl.box(
    message,
    nonce,
    recipientPublicKey,
    ephemeral.secretKey,
  );
  ephemeral.secretKey.fill(0);
  return new Uint8Array([...ephemeral.publicKey, ...boxed]);
}
