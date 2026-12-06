import {
  newKey,
  newKeypair,
  sealInboxPrivate,
  sealItemToInbox,
  sealOldVaultKey,
  sealVaultKeyFor,
  openItem,
} from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import { blankItem } from "~/features/items/item";
import { inboxKeypair, openVaultKeys } from "~/features/vault/keys";

const vaultId = "11111111-2222-4333-8444-555555555555";

describe("vault keys", () => {
  it("opens old versions through the previousKey chain", () => {
    const me = newKeypair();
    const k1 = newKey();
    const k2 = newKey();
    const k3 = newKey();
    const inbox = newKeypair();
    const keys = openVaultKeys(
      vaultId,
      [
        {
          keyVersion: 1,
          inboxPublic: "",
          inboxPrivate: sealInboxPrivate(k1, vaultId, 1, inbox.privateKey),
          previousKey: null,
          myGrant: null,
        },
        {
          keyVersion: 2,
          inboxPublic: "",
          inboxPrivate: "",
          previousKey: sealOldVaultKey(k2, vaultId, 1, k1),
          myGrant: null,
        },
        {
          keyVersion: 3,
          inboxPublic: "",
          inboxPrivate: "",
          previousKey: sealOldVaultKey(k3, vaultId, 2, k2),
          myGrant: sealVaultKeyFor(me.publicKey, vaultId, 3, k3),
        },
      ],
      me,
    );
    expect(keys.keys.get(3)).toEqual(k3);
    expect(keys.keys.get(2)).toEqual(k2);
    expect(keys.keys.get(1)).toEqual(k1);
    expect(inboxKeypair(keys, 1).publicKey).toEqual(inbox.publicKey);
  });

  it("opens an item an agent sealed to the inbox", () => {
    const me = newKeypair();
    const key = newKey();
    const inbox = newKeypair();
    const vault = openVaultKeys(
      vaultId,
      [
        {
          keyVersion: 1,
          inboxPublic: "",
          inboxPrivate: sealInboxPrivate(key, vaultId, 1, inbox.privateKey),
          previousKey: null,
          myGrant: sealVaultKeyFor(me.publicKey, vaultId, 1, key),
        },
      ],
      me,
    );
    const ref = { vaultId, itemId: "i", version: 1 };
    const data = { ...blankItem("api_key"), name: "Stripe" };
    const blob = sealItemToInbox(inbox.publicKey, ref, data);
    expect(
      openItem(
        { vaultKey: vault.keys.get(1)!, inbox: () => inboxKeypair(vault, 1) },
        ref,
        blob,
      ),
    ).toEqual(data);
  });

  it("skips a grant sealed to someone else", () => {
    const other = newKeypair();
    const keys = openVaultKeys(
      vaultId,
      [
        {
          keyVersion: 1,
          inboxPublic: "",
          inboxPrivate: "",
          previousKey: null,
          myGrant: sealVaultKeyFor(other.publicKey, vaultId, 1, newKey()),
        },
      ],
      newKeypair(),
    );
    expect(keys.keys.size).toBe(0);
  });
});
