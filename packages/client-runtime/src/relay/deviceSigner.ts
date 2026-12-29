import * as Effect from "effect/Effect";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Result from "effect/Result";
import * as DpopProof from "./dpopProof.ts";

const keyName = "acvila.pairing.p256.v1";

interface DeviceCrypto {
  read(key: string): Promise<string | null | undefined>;
  write(key: string, value: string): Promise<void>;
  generate(): Promise<Uint8Array>;
  matches(secret: Uint8Array, point: Uint8Array): Promise<boolean>;
  sign(secret: Uint8Array, message: Uint8Array): Promise<Uint8Array>;
}

const proofFailure = (cause: unknown) =>
  new DpopProof.DpopProofError({ message: "Unable to use this device's pairing key.", cause });

export const layer = (device: DeviceCrypto) =>
  DpopProof.layerSigner({
    keyStore: "expo-secure-store",
    loadOrCreateKey: Effect.tryPromise({
      try: async () => {
        const stored = await device.read(keyName);
        const bytes = stored
          ? Result.getOrThrow(Base64Url.decode(stored))
          : await device.generate();
        const secret = bytes.slice(0, 32);
        const point = bytes.slice(32);
        if (bytes.length !== 97 || point[0] !== 4 || !(await device.matches(secret, point))) {
          throw new Error("Invalid pairing key.");
        }
        if (!stored) await device.write(keyName, Base64Url.encode(bytes));
        return {
          publicJwk: {
            kty: "EC" as const,
            crv: "P-256" as const,
            x: Base64Url.encode(point.slice(1, 33)),
            y: Base64Url.encode(point.slice(33)),
          },
          sign: (message: Uint8Array) =>
            Effect.tryPromise({ try: () => device.sign(secret, message), catch: proofFailure }),
        };
      },
      catch: proofFailure,
    }),
  });
