import { DeviceSigner } from "@novnski/client-runtime/relay";
import * as Digest from "effect/crypto/Digest";
import * as Hex from "effect/encoding/Hex";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ExpoCrypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as Runtime from "../lib/runtime";

interface NativeKeys {
  generateDpopKey(): Promise<Uint8Array>;
  dpopKeyMatches(secret: Uint8Array, point: Uint8Array): Promise<boolean>;
  signDpop(secret: Uint8Array, message: Uint8Array): Promise<Uint8Array>;
}
const keys = async () =>
  (await import("expo")).requireNativeModule<NativeKeys>("AcvilaNativeControls");

const digest = (algorithm: Digest.Algorithm, data: Uint8Array) =>
  Effect.promise(async () => {
    const name = Object.values(ExpoCrypto.CryptoDigestAlgorithm).find(
      (v) => String(v) === algorithm.name,
    );
    if (!name) throw new Error("Unsupported digest.");
    return new Uint8Array(await ExpoCrypto.digest(name, data.slice()));
  });

export const layer = DeviceSigner.layer({
  read: (key) => SecureStore.getItemAsync(key),
  write: (key, value) =>
    SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    }),
  generate: async () => (await keys()).generateDpopKey(),
  matches: async (secret, point) => (await keys()).dpopKeyMatches(secret, point),
  sign: async (secret, message) => (await keys()).signDpop(secret, message),
}).pipe(
  Layer.provide(
    Layer.succeed(
      Digest.Digest,
      Digest.Digest.of({
        digest,
        digestHex: Effect.fn("DeviceSigner.digestHex")((algorithm, data) =>
          Effect.map(digest(algorithm, data), Hex.encode),
        ),
      }),
    ),
  ),
  Layer.provide(Runtime.layer),
);
