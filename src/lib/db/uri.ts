export interface ParsedPostgresConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl: "require" | false;
}

/**
 * Resiliently parses a PostgreSQL URI even if the password contains special
 * characters (such as `/`, `&`, `%`, `$`, `,`, or `@`) whether percent-encoded or raw.
 */
export function parsePostgresUri(rawUri: string): ParsedPostgresConfig {
  const trimmed = rawUri.trim().replace(/^['"]|['"]$/g, "");
  const schemeMatch = trimmed.match(/^postgres(?:ql)?:\/\//i);
  if (!schemeMatch) {
    throw new Error("Invalid PostgreSQL connection string scheme.");
  }

  const withoutScheme = trimmed.slice(schemeMatch[0].length);
  const queryIndex = withoutScheme.indexOf("?");
  const queryString =
    queryIndex >= 0 ? withoutScheme.slice(queryIndex + 1) : "";
  const mainPart =
    queryIndex >= 0 ? withoutScheme.slice(0, queryIndex) : withoutScheme;

  const atIndex = mainPart.lastIndexOf("@");
  if (atIndex === -1) {
    throw new Error("Invalid PostgreSQL URI: missing '@' host separator.");
  }

  const credentialsPart = mainPart.slice(0, atIndex);
  const hostAndDbPart = mainPart.slice(atIndex + 1);

  const colonIndex = credentialsPart.indexOf(":");
  const rawUser =
    colonIndex >= 0 ? credentialsPart.slice(0, colonIndex) : credentialsPart;
  const rawPass =
    colonIndex >= 0 ? credentialsPart.slice(colonIndex + 1) : "";

  const slashIndex = hostAndDbPart.indexOf("/");
  const hostPort =
    slashIndex >= 0 ? hostAndDbPart.slice(0, slashIndex) : hostAndDbPart;
  const database =
    slashIndex >= 0 ? hostAndDbPart.slice(slashIndex + 1) || "postgres" : "postgres";

  const portColon = hostPort.lastIndexOf(":");
  const host = portColon >= 0 ? hostPort.slice(0, portColon) : hostPort;
  const port =
    portColon >= 0 ? Number.parseInt(hostPort.slice(portColon + 1), 10) : 5432;

  const safeDecode = (val: string): string => {
    // Only decode if every `%` in `val` is followed by two valid hex digits
    if (/%[0-9A-Fa-f]{2}/.test(val) && !/%(?![0-9A-Fa-f]{2})/.test(val)) {
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
    return val;
  };

  const isLocal = host === "localhost" || host === "127.0.0.1";
  const disableSsl = queryString.includes("sslmode=disable");

  return {
    host,
    port: Number.isNaN(port) ? 5432 : port,
    username: safeDecode(rawUser),
    password: safeDecode(rawPass),
    database: safeDecode(database),
    ssl: isLocal || disableSsl ? false : "require",
  };
}
