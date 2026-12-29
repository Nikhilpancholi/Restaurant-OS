import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  LAB_CONFIG_PATH,
  LAB_PID_PATH,
  type LabProcessMetadata,
  DatabaseSafetyError,
} from "./database-safety";

type RawListener = {
  LocalAddress: string;
  LocalPort: number;
  OwningProcess: number;
};

export const readLabProcessMetadata = (): LabProcessMetadata => {
  let pidText: string;
  try {
    pidText = readFileSync(LAB_PID_PATH, "utf8").trim();
  } catch {
    throw new DatabaseSafetyError(
      "Disposable MySQL PID file is unavailable",
    );
  }

  const pid = Number(pidText);
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new DatabaseSafetyError(
      "Disposable MySQL PID file is invalid",
    );
  }

  let configText: string;
  try {
    configText = readFileSync(LAB_CONFIG_PATH, "utf8");
  } catch {
    throw new DatabaseSafetyError(
      "Disposable MySQL configuration file is unavailable",
    );
  }

  const readSetting = (name: string): string => {
    const match = new RegExp(
      `^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*=\\s*(.*?)\\s*$`,
      "im",
    ).exec(configText);
    return match?.[1]?.trim().replace(/^"|"$/g, "") ?? "";
  };
  const datadir = readSetting("datadir");
  const bindAddress = readSetting("bind-address");
  const port = Number(readSetting("port"));
  const mysqlx = Number(readSetting("mysqlx"));
  const requireSecureTransport =
    readSetting("require_secure_transport").toUpperCase() === "ON";

  const processScript = `
$p = Get-CimInstance Win32_Process -Filter "ProcessId=${pid}";
if ($null -eq $p) { throw "missing process" }
[pscustomobject]@{
  pid=$p.ProcessId
  executable=$p.ExecutablePath
  commandLine=$p.CommandLine
  listeners=@(Get-NetTCPConnection -State Listen -OwningProcess $p.ProcessId -ErrorAction SilentlyContinue |
    Select-Object LocalAddress,LocalPort,OwningProcess)
} | ConvertTo-Json -Compress -Depth 4
`;

  let raw: {
    pid: number;
    executable: string;
    commandLine: string;
    listeners: RawListener | RawListener[];
  };
  try {
    raw = JSON.parse(
      execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", processScript],
        { encoding: "utf8", windowsHide: true, timeout: 30000 },
      ),
    );
  } catch {
    throw new DatabaseSafetyError(
      "Unable to verify disposable MySQL process metadata",
    );
  }

  const listeners = (Array.isArray(raw.listeners)
    ? raw.listeners
    : raw.listeners
      ? [raw.listeners]
      : []).map((listener) => ({
    localAddress: listener.LocalAddress,
    localPort: Number(listener.LocalPort),
    owningProcess: Number(listener.OwningProcess),
  }));

  return {
    pid: Number(raw.pid),
    pidFileValue: pid,
    executablePath: raw.executable,
    commandLine: raw.commandLine,
    configPath: LAB_CONFIG_PATH,
    config: {
      datadir,
      bindAddress,
      port,
      mysqlx,
      requireSecureTransport,
    },
    listeners,
  };
};
