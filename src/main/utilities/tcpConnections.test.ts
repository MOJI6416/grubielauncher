import { afterEach, describe, expect, it, vi } from "vitest";

const execFile = vi.hoisted(() => vi.fn());

const readFile = vi.hoisted(() => vi.fn());

vi.mock("child_process", () => ({ execFile }));
vi.mock("fs-extra", () => ({ default: { readFile } }));

import {
  listTcpConnections,
  parseMacNetstat,
  parseWindowsNetstat,
} from "./tcpConnections";

const PROC_NET_TCP = `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:D383 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 41234 1 0000000000000000 100 0 0 10 0
   1: 0A00020F:D368 07015333:63DD 01 00000000:00000000 00:00000000 00000000  1000        0 41240 1 0000000000000000 20 4 30 10 -1
`;

const SS_OUTPUT = `State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process
LISTEN 0      4096   0.0.0.0:25565       0.0.0.0:*    users:(("java",pid=4242,fd=7))
ESTAB  0      0      192.168.0.10:54120  51.83.1.7:25565 users:(("java",pid=4242,fd=90))
ESTAB  0      0      [::1]:38044         [::1]:7070
TIME-WAIT 0   0      192.168.0.10:54118  51.83.1.7:25565
`;

const RUSSIAN_WINDOWS_NETSTAT = [
  "",
  "Активные подключения",
  "",
  "  Имя    Локальный адрес        Внешний адрес          Состояние       PID",
  "  TCP    0.0.0.0:25565          0.0.0.0:0              LISTENING       1788",
  "  TCP    127.0.0.1:443          127.0.0.1:50186        TIME_WAIT       0",
  "  TCP    192.168.0.10:50870     51.83.1.7:25565        ESTABLISHED     24824",
  "  TCP    [::]:7070              [::]:0                 LISTENING       1548",
  "  TCP    [fe80::1c4f:9b%12]:59698  [fe80::1%12]:25565  CLOSE_WAIT      28948",
  "  UDP    0.0.0.0:5353           *:*                                    14732",
  "  UDP    0.0.0.0:51044          35.186.224.26:443                      2792",
  "",
].join("\r\n");

const RUSSIAN_WINDOWS_CONNECTIONS = [
  { state: "LISTENING", localPort: 25565, remotePort: 0, pid: 1788 },
  { state: "TIME_WAIT", localPort: 443, remotePort: 50186, pid: null },
  { state: "ESTABLISHED", localPort: 50870, remotePort: 25565, pid: 24824 },
  { state: "LISTENING", localPort: 7070, remotePort: 0, pid: 1548 },
  { state: "CLOSE_WAIT", localPort: 59698, remotePort: 25565, pid: 28948 },
];

const MAC_12_NETSTAT = `Active Internet connections
Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)     rhiwat shiwat    pid   epid  state    options
tcp4       0      0  192.168.1.5.52345      51.83.1.7.25565        ESTABLISHED 131072 131072   4242      0 0x0102 0x00000020
tcp6       0      0  2a02:6b8:0:1::a.52346  2606:4700::6810.443    CLOSE_WAIT  131072 131072    501    342 0x0122 0x00000008
udp4       0      0  *.5353                 *.*                                 786896   9216    201      0 0x0100 0x00000004
Active LOCAL (UNIX) domain sockets
Address          Type   Recv-Q Send-Q            Inode             Conn             Refs          Nextref Addr
d1a2b3c4d5e6f708 stream      0      0                0 d1a2b3c4d5e6f709                0                0 /var/run/mDNSResponder
`;

const MAC_14_NETSTAT = `Active Internet connections
Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)         rxbytes    txbytes  rhiwat  shiwat    pid   epid state  options           gencnt    flags   flags1 usecnt rtncnt fltrs
tcp4       0      0  192.168.1.5.52345      51.83.1.7.25565        ESTABLISHED      918273      45120  131072  131072   4242      0 00102 00000020 00000000001a2b3c 00000081 04000900      1      0 000001
`;

const MAC_15_NETSTAT = `Active Internet connections
Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)           rxbytes      txbytes  rhiwat  shiwat          process:pid    state  options           gencnt    flags   flags1 usecnt rtncnt fltrs
tcp4       0      0  192.168.1.5.52345      51.83.1.7.25565        ESTABLISHED       918273        45120  131072  131072             java:4242   00102 00000020 00000000001a2b3c 00000081 04000900      1      0 000001
tcp4       0      0  192.168.1.5.52350      140.82.112.21.443      ESTABLISHED         1200          800  131072  131072 Google Chrome He:77231  00102 00000020 00000000001a2b3d 00000080 04000900      1      0 000000
tcp46      0      0  *.7070                 *.*                    LISTEN                 0            0  131072  131072 app:helper 2:900    00100 00000006 00000000001a2b3e 00000000 00000800      1      0 000000
`;

function respondWith(stdout: string, error: Error | null = null) {
  execFile.mockImplementation(
    (
      _command: string,
      _args: string[],
      _options: unknown,
      callback: (error: Error | null, stdout: string) => void,
    ) => callback(error, stdout),
  );
}

afterEach(() => {
  vi.clearAllMocks();
  readFile.mockReset();
  Object.defineProperty(process, "platform", { value: originalPlatform });
});

const originalPlatform = process.platform;

describe("listTcpConnections on linux", () => {
  it("parses ss output into ports, states and pids", async () => {
    Object.defineProperty(process, "platform", { value: "linux" });
    respondWith(SS_OUTPUT);

    const connections = await listTcpConnections();

    expect(execFile).toHaveBeenCalledWith(
      "ss",
      ["-tnap"],
      expect.anything(),
      expect.any(Function),
    );
    expect(connections).toEqual([
      { state: "LISTEN", localPort: 25565, remotePort: 0, pid: 4242 },
      {
        state: "ESTABLISHED",
        localPort: 54120,
        remotePort: 25565,
        pid: 4242,
      },
      { state: "ESTABLISHED", localPort: 38044, remotePort: 7070, pid: null },
      {
        state: "TIME-WAIT",
        localPort: 54118,
        remotePort: 25565,
        pid: null,
      },
    ]);
  });

  it("falls back to /proc/net/tcp when ss is not installed", async () => {
    Object.defineProperty(process, "platform", { value: "linux" });
    respondWith("", new Error("spawn ss ENOENT"));
    readFile.mockImplementation(async (file: string) =>
      file === "/proc/net/tcp"
        ? PROC_NET_TCP
        : Promise.reject(new Error("ENOENT")),
    );

    await expect(listTcpConnections()).resolves.toEqual([
      { state: "LISTEN", localPort: 54147, remotePort: 0, pid: null },
      { state: "ESTABLISHED", localPort: 54120, remotePort: 25565, pid: null },
    ]);
  });

  it("rejects when neither ss nor /proc/net is readable", async () => {
    Object.defineProperty(process, "platform", { value: "linux" });
    respondWith("", new Error("spawn ss ENOENT"));
    readFile.mockRejectedValue(new Error("ENOENT"));

    await expect(listTcpConnections()).rejects.toThrow();
  });
});

describe("listTcpConnections on Windows", () => {
  it("reads the output of a Russian Windows", async () => {
    Object.defineProperty(process, "platform", { value: "win32" });
    respondWith(RUSSIAN_WINDOWS_NETSTAT);

    await expect(listTcpConnections()).resolves.toEqual(
      RUSSIAN_WINDOWS_CONNECTIONS,
    );
    expect(execFile).toHaveBeenCalledWith(
      "netstat.exe",
      ["-a", "-n", "-o"],
      expect.objectContaining({ windowsHide: true }),
      expect.any(Function),
    );
  });

  it("does not care that the Cyrillic heading arrives in another encoding", () => {
    const garbled = RUSSIAN_WINDOWS_NETSTAT.replace(/[а-яё]/gi, "\uFFFD");
    expect(parseWindowsNetstat(garbled)).toEqual(RUSSIAN_WINDOWS_CONNECTIONS);
  });

  it("reads an English Windows the same way", () => {
    expect(
      parseWindowsNetstat(
        [
          "Active Connections",
          "",
          "  Proto  Local Address          Foreign Address        State           PID",
          "  TCP    10.0.0.4:49712         20.54.24.79:443        ESTABLISHED     3120",
        ].join("\r\n"),
      ),
    ).toEqual([
      { state: "ESTABLISHED", localPort: 49712, remotePort: 443, pid: 3120 },
    ]);
  });

  it("rejects when netstat fails", async () => {
    Object.defineProperty(process, "platform", { value: "win32" });
    respondWith("", new Error("spawn netstat.exe ENOENT"));
    await expect(listTcpConnections()).rejects.toThrow("ENOENT");
  });
});

describe("listTcpConnections on macOS", () => {
  it("reads the layout with a bare pid column", async () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    respondWith(MAC_12_NETSTAT);

    await expect(listTcpConnections()).resolves.toEqual([
      { state: "ESTABLISHED", localPort: 52345, remotePort: 25565, pid: 4242 },
      { state: "CLOSE_WAIT", localPort: 52346, remotePort: 443, pid: 501 },
    ]);
    expect(execFile).toHaveBeenCalledWith(
      "netstat",
      ["-v", "-n"],
      expect.anything(),
      expect.any(Function),
    );
  });

  it("finds the pid after the traffic columns", () => {
    expect(parseMacNetstat(MAC_14_NETSTAT)).toEqual([
      { state: "ESTABLISHED", localPort: 52345, remotePort: 25565, pid: 4242 },
    ]);
  });

  it("finds the pid next to a process name, even one with spaces and colons", () => {
    expect(parseMacNetstat(MAC_15_NETSTAT)).toEqual([
      { state: "ESTABLISHED", localPort: 52345, remotePort: 25565, pid: 4242 },
      { state: "ESTABLISHED", localPort: 52350, remotePort: 443, pid: 77231 },
      { state: "LISTEN", localPort: 7070, remotePort: 0, pid: 900 },
    ]);
  });

  it("leaves the pid empty when the layout is unknown", () => {
    const unknown = MAC_14_NETSTAT.replace("pid   epid", "who   ewho");
    expect(parseMacNetstat(unknown)).toEqual([
      { state: "ESTABLISHED", localPort: 52345, remotePort: 25565, pid: null },
    ]);
  });
});
