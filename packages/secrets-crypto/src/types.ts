export interface Keypair {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
  // Opens `s2.` boxes. One-time pairing keys have none.
  kemSeed?: Uint8Array;
}

export interface Recipient {
  publicKey: Uint8Array;
  // Missing until the person opens a client that knows ML-KEM. Then boxes for them are `s1.`.
  kemPublic?: Uint8Array;
}
