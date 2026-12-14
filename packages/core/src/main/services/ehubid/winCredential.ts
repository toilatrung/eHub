import { spawn } from 'child_process'
import { join } from 'path'

/** Mục Credential Manager mà agy dùng để lưu phiên đăng nhập Google. */
export const AGY_CREDENTIAL = { target: 'gemini:antigravity', user: 'antigravity' }

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class EhubCred {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct CREDENTIAL {
    public uint Flags; public uint Type; public string TargetName; public string Comment;
    public long LastWritten; public uint CredentialBlobSize; public IntPtr CredentialBlob;
    public uint Persist; public uint AttributeCount; public IntPtr Attributes;
    public string TargetAlias; public string UserName;
  }
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredRead(string target, uint type, uint flags, out IntPtr credential);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredWrite(ref CREDENTIAL credential, uint flags);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredDelete(string target, uint type, uint flags);
  [DllImport("advapi32.dll")] static extern void CredFree(IntPtr buffer);
  const int NotFound = 1168;
  public static string Read(string target) {
    IntPtr ptr;
    if (!CredRead(target, 1, 0, out ptr)) {
      if (Marshal.GetLastWin32Error() == NotFound) return "";
      throw new System.ComponentModel.Win32Exception();
    }
    try {
      var c = (CREDENTIAL)Marshal.PtrToStructure(ptr, typeof(CREDENTIAL));
      var bytes = new byte[c.CredentialBlobSize];
      Marshal.Copy(c.CredentialBlob, bytes, 0, bytes.Length);
      return Convert.ToBase64String(bytes);
    } finally { CredFree(ptr); }
  }
  public static void Write(string target, string user, string base64) {
    var bytes = Convert.FromBase64String(base64);
    var blob = Marshal.AllocHGlobal(bytes.Length);
    try {
      Marshal.Copy(bytes, 0, blob, bytes.Length);
      var c = new CREDENTIAL { Type = 1, TargetName = target, UserName = user, Persist = 2,
        CredentialBlobSize = (uint)bytes.Length, CredentialBlob = blob };
      if (!CredWrite(ref c, 0)) throw new System.ComponentModel.Win32Exception();
    } finally { Marshal.FreeHGlobal(blob); }
  }
  public static void Delete(string target) {
    if (!CredDelete(target, 1, 0) && Marshal.GetLastWin32Error() != NotFound)
      throw new System.ComponentModel.Win32Exception();
  }
}
'@
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
if ($request.action -eq 'read') { [Console]::Out.Write([EhubCred]::Read($request.target)) }
elseif ($request.action -eq 'write') { [EhubCred]::Write($request.target, $request.user, $request.blob) }
elseif ($request.action -eq 'delete') { [EhubCred]::Delete($request.target) }
`

/** Bí mật chỉ đi qua stdin, không nằm trên dòng lệnh hay biến môi trường. */
function run(request: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 30_000 }
    )
    let out = ''
    child.stdout.setEncoding('utf8').on('data', (chunk) => (out += chunk))
    child.stderr.resume()
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve(out.trim()) : reject(new Error('Không truy cập được Windows Credential Manager.'))
    )
    child.stdin.end(JSON.stringify(request))
  })
}

export interface CredentialStore {
  /** Nội dung mục (base64), hoặc null nếu chưa có. */
  read(): Promise<string | null>
  write(blob: string): Promise<void>
  delete(): Promise<void>
}

export function windowsCredentialStore(entry = AGY_CREDENTIAL): CredentialStore {
  return {
    read: async () => (await run({ action: 'read', target: entry.target })) || null,
    write: async (blob) => void (await run({ action: 'write', ...entry, blob })),
    delete: async () => void (await run({ action: 'delete', target: entry.target }))
  }
}
