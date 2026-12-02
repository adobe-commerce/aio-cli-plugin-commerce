import { Logger } from "tslog";

/** Create masked, stderr-only diagnostics; fatal records report interrupted operations. */
export const createDiagnostics = (verbose = false) =>
  new Logger({
    name: "aio-commerce",
    type: "hidden",
    minLevel: verbose || (process.env.DEBUG ?? "") !== "" ? 2 : 6,
    stack: { capture: "off" },
    mask: {
      caseInsensitive: true,
      keys: [
        "token",
        "access_token",
        "accessToken",
        "refresh_token",
        "refreshToken",
        "authorization",
        "apiKey",
        "x-api-key",
        "clientSecret",
        "client_secret",
        "password",
        "secret",
        "cookie",
      ],
      regex: [/Bearer\s+\S+/giu],
    },
    attachedTransports: [
      {
        format: "json",
        write: (_record, line) => {
          process.stderr.write(`${line}\n`);
        },
      },
    ],
  });
