# Kiểm tra máy đã sẵn sàng ký số eGovAI chưa (signtool, chứng thư, ký thử).
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\check-signing.ps1
# Không thay đổi gì trong dự án; chỉ ký thử một bản sao tạm của tệp exe.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\installer\codesign.ps1')

function Ok([string]$m) { Write-Host "  [OK]  $m" -ForegroundColor Green }
function Bad([string]$m) { Write-Host "  [!!]  $m" -ForegroundColor Red }

Write-Host 'Kiểm tra ký số eGovAI'

try { $tool = Find-SignTool; Ok "signtool: $tool" } catch { Bad $_; exit 1 }

$certs = @(Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.NotAfter -gt (Get-Date) })
if ($certs.Count -eq 0) {
  Bad 'Không có chứng thư Code Signing còn hạn trong Cert:\CurrentUser\My. Với Certum: mở SimplySign Desktop và đăng nhập.'
} else {
  foreach ($c in $certs) { Write-Host ("        {0}  {1}  hết hạn {2:dd/MM/yyyy}  khóa riêng: {3}" -f $c.Thumbprint, $c.GetNameInfo('SimpleName', $false), $c.NotAfter, $c.HasPrivateKey) }
}

try { $cfg = Get-SignConfig } catch { Bad $_; exit 1 }
if (-not $cfg) {
  Bad 'Chưa đặt biến cấu hình ký. Ví dụ: $env:EGOVAI_SIGN_THUMBPRINT = ''<thumbprint ở trên>'''
  exit 1
}
Ok "Cấu hình: $($cfg.Label); tem thời gian $($cfg.Timestamp)"

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("egovai-signtest-{0}.exe" -f [guid]::NewGuid().ToString('N'))
Copy-Item (Join-Path $PSHOME 'powershell.exe') $tmp
try {
  Invoke-CodeSign $cfg @($tmp) -Force
  $sig = Get-AuthenticodeSignature $tmp
  if ($sig.Status -eq 'Valid' -and $sig.TimeStamperCertificate) { Ok "Ký thử thành công: $($sig.SignerCertificate.Subject)" }
  else { Bad "Ký thử chưa đạt: $($sig.Status), tem thời gian: $([bool]$sig.TimeStamperCertificate)"; exit 1 }
} finally { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }

Write-Host 'Sẵn sàng. Chạy: pnpm release' -ForegroundColor Green
