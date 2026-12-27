# Đóng gói eGovAI thành bộ cài một tệp: dist\eGovAI-Setup-0.1.0.exe
# Cách dùng (tại thư mục apps\egovai; hoặc `pnpm package:egovai` ở gốc eHub):
#   powershell -ExecutionPolicy Bypass -File installer\build-installer.ps1            # build đầy đủ
#   powershell -ExecutionPolicy Bypass -File installer\build-installer.ps1 -SkipApp   # chỉ biên dịch lại bộ cài
#   Bộ cài không đóng kèm agy.exe: ứng dụng tải bản mới nhất từ Google ở lần dùng đầu.
#   ... -RequireSign     # dừng lại nếu chưa cấu hình ký số (release.ps1 dùng mặc định)
# Ký số: đặt biến môi trường theo docs\code-signing.md (EGOVAI_SIGN_PFX, EGOVAI_SIGN_THUMBPRINT hoặc EGOVAI_SIGN_DLIB + EGOVAI_SIGN_METADATA).
# Ký từ xa (SignPath, chạy trên GitHub Actions — xem .github\workflows\release.yml):
#   ... -Phase Stage                       # ghép ứng dụng + trình gỡ cài, chép mọi tệp PE CHƯA ký vào build\to-sign rồi dừng
#   ... -Phase Bundle -SignedDir <thư mục> # chép tệp đã ký từ <thư mục> đè vào ứng dụng, rồi nén và biên dịch bộ cài
param([switch]$SkipApp, [switch]$RequireSign,
  [ValidateSet('All', 'Stage', 'Bundle')][string]$Phase = 'All', [string]$SignedDir)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent          # apps\egovai
$repo = Split-Path (Split-Path $root -Parent) -Parent  # gốc monorepo eHub
Set-Location $root
$inst = Join-Path $root 'installer'
$build = Join-Path $root 'build'
$dist = Join-Path $root 'dist'
$stage = Join-Path $build 'stage\eGovAI'
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
$fx = Split-Path $csc -Parent

function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }

. (Join-Path $inst 'codesign.ps1')
$sign = if ($Phase -eq 'All') { Get-SignConfig }
if ($Phase -eq 'Bundle') {
  $SkipApp = $true
  if (-not $SignedDir -or -not (Test-Path $SignedDir)) { throw '-Phase Bundle cần -SignedDir trỏ tới thư mục tệp đã ký.' }
}
if ($sign) { Write-Host "Ký số: $($sign.Label) — signtool: $($sign.SignTool)" -ForegroundColor Green }
elseif ($RequireSign -and $Phase -eq 'All') { throw 'Chưa cấu hình ký số mà có -RequireSign. Xem docs\code-signing.md.' }
elseif ($Phase -eq 'All') { Write-UnsignedWarning }

# Thông tin phiên bản cho bộ cài/gỡ cài (AssemblyFileVersion phải là số dạng a.b.c.d).
$numVer = ($version -replace '[-+].*$', '')
while (($numVer.Split('.')).Count -lt 4) { $numVer += '.0' }
New-Item -ItemType Directory $build -Force | Out-Null
function Write-AsmInfo($path, $title, $desc) {
  @"
using System.Reflection;
[assembly: AssemblyTitle("$title")]
[assembly: AssemblyDescription("$desc")]
[assembly: AssemblyProduct("eGovAI")]
[assembly: AssemblyCompany("Nhóm phát triển eGovAI")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Nhóm phát triển eGovAI. MIT License")]
[assembly: AssemblyVersion("$numVer")]
[assembly: AssemblyFileVersion("$numVer")]
[assembly: AssemblyInformationalVersion("$version")]
"@ | Out-File $path -Encoding utf8
}
$asmSetup = Join-Path $build 'AssemblyInfo.Installer.cs'
$asmUninst = Join-Path $build 'AssemblyInfo.Uninstaller.cs'
Write-AsmInfo $asmSetup 'Bộ cài eGovAI' "Trình cài đặt eGovAI $version"
Write-AsmInfo $asmUninst 'Gỡ cài đặt eGovAI' "Trình gỡ cài đặt eGovAI $version"

if (-not $SkipApp) {
  Step 'Build mã nguồn ứng dụng (electron-vite)'
  & pnpm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'pnpm run build thất bại' }

  Step 'Chuẩn bị thư mục ứng dụng'
  $stageRoot = Join-Path $build 'stage'
  if (Test-Path -LiteralPath $stageRoot) {
    foreach ($dir in (Join-Path $root 'build'), $build, $stageRoot) {
      $item = Get-Item -LiteralPath $dir -Force
      if ($item.FullName -ne $dir -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Unexpected stage path: $dir"
      }
    }
    Remove-Item -LiteralPath $stageRoot -Recurse -Force
  }
  $app = Join-Path $build 'stage\app'

  Step 'Cài thư viện chạy (pnpm deploy, production, hoisted)'
  # Monorepo eHub: `pnpm deploy` tách app ra thư mục riêng kèm thư viện chạy của các gói @ehub/*
  # (theo pnpm-lock.yaml ở gốc). Trường "files" trong package.json chỉ giữ lại out\.
  & pnpm.cmd --dir $repo --filter (Get-Content package.json -Raw | ConvertFrom-Json).name deploy --prod --legacy --ignore-scripts --config.node-linker=hoisted $app
  if ($LASTEXITCODE -ne 0) { throw 'pnpm deploy --prod thất bại' }
  if (-not (Test-Path (Join-Path $app 'out\main\index.js'))) { Copy-Item out (Join-Path $app 'out') -Recurse -Force }
  # Các gói @ehub/* (mã nguồn TS) và gói chỉ dùng cho giao diện đã được Vite đóng gói sẵn trong out\.
  '@ehub', 'lucide-react', 'react', 'react-dom', 'react-markdown', 'remark-gfm', 'i18next', 'react-i18next', 'zustand', '@fontsource', '@univerjs', 'rxjs', 'unified', 'remark-parse' |
    ForEach-Object { Remove-Item (Join-Path $app "node_modules\$_") -Recurse -Force -ErrorAction SilentlyContinue }
  Remove-Item (Join-Path $app 'pnpm-lock.yaml'), (Join-Path $app 'node_modules\.modules.yaml'), (Join-Path $app 'node_modules\.pnpm') -Recurse -Force -ErrorAction SilentlyContinue

  Step 'Ghép môi trường Electron'
  Copy-Item (Join-Path $root 'node_modules\electron\dist') $stage -Recurse
  Rename-Item (Join-Path $stage 'electron.exe') 'eGovAI.exe'
  Remove-Item (Join-Path $stage 'resources\default_app.asar') -ErrorAction SilentlyContinue
  Move-Item $app (Join-Path $stage 'resources\app')

  Step 'Kèm Python và thư viện Visual C++ (máy cán bộ thường không có)'
  # Gói NuGet chính thức của python.org: đủ thư viện chuẩn và pip, chạy không cần cài đặt hay quyền quản trị.
  $pyVersion = '3.13.17'
  $pySha256 = 'dce409744b088f94c6e37ba41f8100c384c27e029e843237364c602d30d475e5'
  $pyZip = Join-Path $build "python-$pyVersion.zip"
  if (-not (Test-Path $pyZip) -or (Get-FileHash $pyZip -Algorithm SHA256).Hash -ne $pySha256) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/python/$pyVersion/python.$pyVersion.nupkg" -OutFile $pyZip -UseBasicParsing
    if ((Get-FileHash $pyZip -Algorithm SHA256).Hash -ne $pySha256) { throw 'Gói Python tải về không khớp SHA-256.' }
  }
  $pyTemp = Join-Path $stageRoot 'python-nuget'
  Expand-Archive $pyZip $pyTemp
  $python = Join-Path $stage 'resources\python'
  Move-Item (Join-Path $pyTemp 'tools') $python
  Remove-Item $pyTemp -Recurse -Force
  Remove-Item (Join-Path $python 'include'), (Join-Path $python 'libs') -Recurse -Force
  # agent-desktop cần vcruntime140.dll; bản Windows mới cài không có sẵn. Đặt cạnh tệp .exe là đủ.
  $desktopBin = Join-Path $stage 'resources\app\node_modules\agent-desktop\bin'
  Copy-Item (Join-Path $python 'vcruntime140.dll') $desktopBin
  Get-ChildItem $desktopBin -File | Where-Object Name -match 'darwin|linux' | Remove-Item -Force
}
if (-not (Test-Path (Join-Path $stage 'eGovAI.exe'))) { throw "Chưa có ứng dụng tại $stage. Chạy lại không kèm -SkipApp." }
if (Get-ChildItem -LiteralPath $stage -Recurse -File -Filter agy.exe | Select-Object -First 1) {
  throw 'Thư mục ứng dụng còn agy.exe. Hãy ghép lại từ đầu.'
}

Step 'Tạo biểu tượng'
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $inst 'make-icon.ps1')
$ico = Join-Path $inst 'egovai.ico'
if (-not $SkipApp) {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $inst 'set-exe-icon.ps1') -Exe (Join-Path $stage 'eGovAI.exe') -Icon $ico
}

# Ký sau khi đổi biểu tượng (đổi tài nguyên làm mất chữ ký cũ) và trước khi nén.
if ($sign) {
  Step 'Ký số các tệp thực thi trong ứng dụng'
  Invoke-CodeSign $sign @(Get-PeFiles $stage)
}

$uninst = Join-Path $build 'uninstall.exe'
if ($Phase -ne 'Bundle') {
  Step 'Biên dịch trình gỡ cài đặt'
  & $csc /nologo /codepage:65001 /target:winexe /optimize+ /platform:anycpu "/win32icon:$ico" "/win32manifest:$(Join-Path $inst 'app.manifest')" `
    /r:System.Windows.Forms.dll "/out:$uninst" (Join-Path $inst 'Uninstaller.cs') $asmUninst
  if ($LASTEXITCODE -ne 0) { throw 'Biên dịch trình gỡ cài đặt thất bại' }
  if ($sign) { Step 'Ký số trình gỡ cài đặt'; Invoke-CodeSign $sign @($uninst) -Force }
}

if ($Phase -eq 'Stage') {
  # Gom các tệp PE chưa có chữ ký hợp lệ (bỏ qua tệp Microsoft/Google đã ký sẵn) để gửi đi ký.
  Step 'Gom tệp cần ký vào build\to-sign'
  $toSign = Join-Path $build 'to-sign'
  if (Test-Path $toSign) { Remove-Item $toSign -Recurse -Force }
  $n = 0
  foreach ($f in @(Get-PeFiles $stage)) {
    if (Test-SignedValid $f) { continue }
    $dest = Join-Path $toSign ('app\' + $f.Substring($stage.Length + 1))
    New-Item -ItemType Directory (Split-Path $dest -Parent) -Force | Out-Null
    Copy-Item $f $dest
    $n++
  }
  Copy-Item $uninst (Join-Path $toSign 'uninstall.exe')
  Write-Host ("  {0} tệp ứng dụng + uninstall.exe → {1}" -f $n, $toSign) -ForegroundColor Green
  return
}

if ($Phase -eq 'Bundle') {
  Step "Chép tệp đã ký từ $SignedDir"
  $signedApp = Join-Path $SignedDir 'app'
  $n = 0
  if (Test-Path $signedApp) {
    foreach ($f in Get-ChildItem $signedApp -Recurse -File) {
      $rel = $f.FullName.Substring((Resolve-Path $signedApp).Path.Length + 1)
      $dest = Join-Path $stage $rel
      if (-not (Test-Path $dest)) { throw "Tệp đã ký không có trong ứng dụng: $rel" }
      Copy-Item $f.FullName $dest -Force
      $n++
    }
  }
  Copy-Item (Join-Path $SignedDir 'uninstall.exe') $uninst -Force
  Write-Host "  Đã chép $n tệp ứng dụng + uninstall.exe."
  $bad = @(@(Get-PeFiles $stage) + $uninst | Where-Object { -not (Test-SignedValid $_) })
  if ($bad.Count) {
    $msg = "Còn $($bad.Count) tệp chưa có chữ ký hợp lệ:`n  " + ($bad -join "`n  ")
    if ($RequireSign) { throw $msg } else { Write-Host $msg -ForegroundColor Yellow }
  }
}

Step 'Nén gói ứng dụng (payload.zip)'
$payload = Join-Path $build 'payload.zip'
Remove-Item $payload -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $payload, [System.IO.Compression.CompressionLevel]::Optimal, $false)
'{0:N1} MB' -f ((Get-Item $payload).Length / 1MB) | Write-Host

Step 'Biên dịch bộ cài'
New-Item -ItemType Directory $dist -Force | Out-Null
$setup = Join-Path $dist "eGovAI-Setup-$version.exe"
& $csc /nologo /codepage:65001 /target:winexe /optimize+ /platform:anycpu "/win32icon:$ico" "/win32manifest:$(Join-Path $inst 'app.manifest')" `
  "/lib:$fx\WPF" /r:PresentationFramework.dll /r:PresentationCore.dll /r:WindowsBase.dll /r:System.Xaml.dll `
  /r:System.IO.Compression.dll /r:System.Windows.Forms.dll /r:System.Core.dll `
  "/resource:$(Join-Path $inst 'Installer.xaml'),Installer.xaml" "/resource:$ico,egovai.ico" `
  "/resource:$uninst,uninstall.exe" "/resource:$payload,payload.zip" `
  "/out:$setup" (Join-Path $inst 'Installer.cs') $asmSetup
if ($LASTEXITCODE -ne 0) { throw 'Biên dịch bộ cài thất bại' }
if ($sign) { Step 'Ký số bộ cài'; Invoke-CodeSign $sign @($setup) -Force }

$hash = (Get-FileHash $setup -Algorithm SHA256).Hash
$sigStatus = (Get-AuthenticodeSignature $setup).Status
Step "Hoàn tất: $setup"
'{0:N1} MB  SHA256 {1}  Chữ ký: {2}' -f ((Get-Item $setup).Length / 1MB), $hash, $sigStatus | Write-Host
if (-not $sign -and $Phase -eq 'All') { Write-UnsignedWarning }
