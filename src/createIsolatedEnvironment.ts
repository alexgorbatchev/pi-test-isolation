import path from "node:path";

const inheritedNames = [
  "PATH",
  "USER",
  "LOGNAME",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TZ",
  "TERM",
  "COLORTERM",
  "NO_COLOR",
  "FORCE_COLOR",
  "CI",
];

export function createIsolatedEnvironment(root: string, inherited: NodeJS.ProcessEnv): Record<string, string> {
  const env: Record<string, string> = {};
  for (const name of inheritedNames) {
    const value = inherited[name];
    if (value !== undefined) env[name] = value;
  }
  const home = path.join(root, "home");
  const tmp = path.join(root, "tmp");
  return {
    ...env,
    HOME: home,
    PI_CODING_AGENT_DIR: path.join(home, ".pi", "agent"),
    PI_CODING_AGENT_SESSION_DIR: path.join(home, ".pi", "sessions"),
    npm_config_prefix: path.join(root, "npm", "prefix"),
    npm_config_cache: path.join(root, "npm", "cache"),
    npm_config_userconfig: path.join(home, ".npmrc"),
    XDG_CONFIG_HOME: path.join(root, "xdg", "config"),
    XDG_CACHE_HOME: path.join(root, "xdg", "cache"),
    XDG_DATA_HOME: path.join(root, "xdg", "data"),
    XDG_STATE_HOME: path.join(root, "xdg", "state"),
    TMPDIR: tmp,
    TMP: tmp,
    TEMP: tmp,
    NODE_COMPILE_CACHE: path.join(root, "node-compile"),
    PI_OFFLINE: "1",
    PI_TEST_ISOLATION_ROOT: root,
  };
}
