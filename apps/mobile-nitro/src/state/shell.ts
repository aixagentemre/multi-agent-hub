import { createShellEnvironmentAtoms } from "@agenthub/client-runtime/state/shell";

import { connectionAtomRuntime } from "../connection/runtime.ts";

export const shellEnvironment = createShellEnvironmentAtoms(connectionAtomRuntime);
