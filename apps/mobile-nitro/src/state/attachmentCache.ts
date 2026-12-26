import { PastedTextAttachmentSource } from "@novnski/contracts/chatAttachment";
import type { PickedAttachment } from "app-acvilauikit";
import * as Schema from "effect/Schema";

import { acvilaPlatform } from "../platform/native.ts";

export const SavedDraftAttachment = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(["image", "video", "file"]),
  path: Schema.String,
  name: Schema.String,
  mimeType: Schema.String,
  sizeBytes: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
  thumbnailPath: Schema.String,
  source: Schema.optionalKey(PastedTextAttachmentSource),
});

/** Deletes the attachments' cached copies. */
export function discardAttachmentFiles(attachments: ReadonlyArray<PickedAttachment>): void {
  for (const attachment of attachments) {
    void acvilaPlatform()
      .removeCacheFiles(attachment.path)
      .catch(() => undefined);
    if (attachment.thumbnailPath !== "") {
      void acvilaPlatform()
        .removeCacheFiles(attachment.thumbnailPath)
        .catch(() => undefined);
    }
  }
}
