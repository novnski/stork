import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import {
  AcvilaProjectFile,
  ACVILA_PROJECT_FILE_SCHEMA_URL,
} from "@novnski/contracts/acvilaProjectFile";

import { fromLenientJson } from "./schemaJson.ts";

export const AcvilaProjectFileFromJson = fromLenientJson(AcvilaProjectFile);

const decodeAcvilaProjectFile = Schema.decodeExit(AcvilaProjectFileFromJson);

export function parseAcvilaProjectFile(contents: string): AcvilaProjectFile | null {
  const decoded = decodeAcvilaProjectFile(contents);
  return Exit.isSuccess(decoded) ? decoded.value : null;
}

export function buildAcvilaProjectFileJsonSchema(): Record<string, unknown> {
  const document = Schema.toJsonSchemaDocument(AcvilaProjectFile, { onExcessProperty: "error" });
  const jsonSchema: Record<string, unknown> = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: ACVILA_PROJECT_FILE_SCHEMA_URL,
    ...document.schema,
  };
  if (document.definitions && Object.keys(document.definitions).length > 0) {
    jsonSchema.$defs = document.definitions;
  }
  return jsonSchema;
}
