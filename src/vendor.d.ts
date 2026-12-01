declare module "@adobe/aio-lib-core-config" {
  const config: {
    // oxlint-disable-next-line anti-slop/no-unknown-returns -- External config values are validated at read boundaries.
    get: (key?: string, source?: "global" | "local" | "env") => unknown;
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Match the external library's arbitrary configuration boundary.
    set: (key: string, value: unknown, local?: boolean) => void;
    delete: (key: string, local?: boolean) => void;
    reload: () => void;
  };

  export default config;
}

declare module "@adobe/aio-lib-env" {
  export function getCliEnv(): "prod" | "stage";
}
