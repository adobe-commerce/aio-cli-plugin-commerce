import { InstanceError } from "../cli/error.ts";

const saasHost = /^(?:[a-z\d-]+\.)?api\.commerce\.adobe\.com$/iu;
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const normalizeBaseUrl = (value: string) => {
  let url: URL;
  let pathname = "";

  try {
    url = new URL(value);

    ({ pathname } = url);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const decoded = decodeURIComponent(pathname);

      if (decoded === pathname) {
        break;
      }

      pathname = decoded;
    }
  } catch {
    throw new InstanceError(
      "INVALID_INSTANCE_URL",
      "An instance must be an absolute base URL.",
      "Pass --instance https://your-instance.example.com (not an ID or name).",
      2
    );
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    (url.protocol === "http:" && !loopbackHosts.has(url.hostname)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    pathname.includes("%") ||
    /\/(?:graphql|rest|v1)(?:\/|$)/iu.test(pathname)
  ) {
    throw new InstanceError(
      "INVALID_INSTANCE_URL",
      "The base URL must use HTTPS and exclude credentials, query, fragment and API endpoint paths.",
      "Keep the installation or tenant prefix, but remove /graphql, /rest/... and /V1/... paths. HTTP is allowed only for loopback development.",
      2
    );
  }

  return url.href.replace(/\/+$/u, "");
};

export const isSaasUrl = (baseUrl: string) =>
  saasHost.test(new URL(baseUrl).hostname);

export const deriveEndpoints = (baseUrl: string) => ({
  rest: `${baseUrl}${isSaasUrl(baseUrl) ? "/V1" : "/rest/all/V1"}`,
  graphQL: `${baseUrl}/graphql`,
});
