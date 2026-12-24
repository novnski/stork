import { makeSecretProviderDefinitionRegistry } from "@novnski/secret-provider-core/shared/definition";
import * as OnePassword from "@novnski/secret-provider-onepassword/shared/definition";

export const builtInSecretProviderDefinitions = makeSecretProviderDefinitionRegistry([
  OnePassword.definition,
]);
