import { makeSecretProviderDefinitionRegistry } from "@agenthub/secret-provider-core/shared/definition";
import * as OnePassword from "@agenthub/secret-provider-onepassword/shared/definition";

export const builtInSecretProviderDefinitions = makeSecretProviderDefinitionRegistry([
  OnePassword.definition,
]);
