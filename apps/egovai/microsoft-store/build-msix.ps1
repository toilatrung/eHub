# Build from the repository root with pnpm package:msix (Windows PowerShell 5.1+).
[CmdletBinding()]
param(
  [ValidatePattern('^[A-Za-z0-9.-]{3,50}$')][string]$IdentityName = 'eGovAI.LocalTest',
  [ValidateNotNullOrEmpty()][string]$Publisher = 'CN=eGovAI Local Test',
  [ValidateNotNullOrEmpty()][string]$PublisherDisplayName = 'eGovAI',
  [string]$PackageVersion,
  [string]$AgyPath,
  [switch]$UseStage,
  [string]$SdkBin,
  [ValidatePattern('^[a-fA-F0-9]{40}$')][string]$TestCertificateThumbprint
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$version = (Get-Content -LiteralPath "$root\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
if (!$PackageVersion) { $PackageVersion = "$version.0" }
if ($PackageVersion -notmatch '^\d+\.\d+\.\d+\.0$' -or
    @($PackageVersion.Split('.') | Where-Object { [double]$_ -gt 65535 }).Count) {
  throw 'PackageVersion must be Major.Minor.Build.0 with components in 0..65535.'
}
if ($IdentityName -ne 'eGovAI.LocalTest' -and ([version]$PackageVersion).Major -eq 0) {
  throw 'Microsoft Store requires a positive major version. Supply -PackageVersion, e.g. 1.0.0.0.'
}
if ($UseStage -and $AgyPath) { throw '-AgyPath needs a fresh build (omit -UseStage).' }

if (!$SdkBin) {
  $paths = @(
    "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe",
    "$env:USERPROFILE\.nuget\packages\microsoft.windows.sdk.buildtools\*\bin\*\x64\makeappx.exe"
  )
  $tool = Get-ChildItem -Path $paths -File -ErrorAction SilentlyContinue |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
  if ($tool) { $SdkBin = $tool.DirectoryName }
  else { $SdkBin = Split-Path (Get-Command makeappx.exe -ErrorAction Stop).Source }
}
$makeappx = (Get-Item -LiteralPath (Join-Path $SdkBin 'makeappx.exe')).FullName
$stage = Join-Path $root 'build\msix\stage\eGovAI'
if (!$UseStage) {
  Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1"
  $opts = @{ Phase = 'MsixStage' }
  if ($AgyPath) { $opts.AgyPath = (Resolve-Path -LiteralPath $AgyPath).Path }
  $previous = $env:AGY_CLI_DISABLE_AUTO_UPDATE
  try {
    $env:AGY_CLI_DISABLE_AUTO_UPDATE = 'true'
    & "$PSScriptRoot\build-installer.ps1" @opts
  } finally { $env:AGY_CLI_DISABLE_AUTO_UPDATE = $previous }
}
foreach ($file in 'eGovAI.exe','resources\bin\agy.exe','resources\app\out\main\index.js') {
  if (!(Test-Path -LiteralPath "$stage\$file" -PathType Leaf)) { throw "Incomplete stage: missing $file" }
}
if ((Get-Content -LiteralPath "$stage\resources\app\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version -ne $version) {
  throw 'Staged application version differs from package.json. Rebuild without -UseStage.'
}
$reader = [IO.BinaryReader]::new([IO.File]::OpenRead("$stage\eGovAI.exe"))
try {
  $reader.BaseStream.Position = 0x3c
  $reader.BaseStream.Position = $reader.ReadInt32() + 4
  if ($reader.ReadUInt16() -ne 0x8664) { throw 'This manifest requires an x64 Electron build.' }
} finally { $reader.Dispose() }

# Mammoth ships an unpacked DOCX test fixture. Its OPC relationships part
# (_rels/document.xml.rels) is reserved inside an MSIX, also an OPC package.
$fixture = Join-Path $stage 'resources\app\node_modules\mammoth\test\test-data\hyperlinks\word\_rels\document.xml.rels'
if (Test-Path -LiteralPath $fixture -PathType Leaf) { Remove-Item -LiteralPath $fixture }

$assets = New-Item -Path "$stage\Assets" -ItemType Directory -Force
Add-Type -AssemblyName System.Drawing
$source = [Drawing.Image]::FromFile("$PSScriptRoot\egovai-256.png")
try {
  foreach ($size in 44, 50, 150) {
    $bitmap = [Drawing.Bitmap]::new($size, $size)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.InterpolationMode = 'HighQualityBicubic'
      $graphics.DrawImage($source, 0, 0, $size, $size)
      $bitmap.Save("$($assets.FullName)\Logo$size.png", [Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
  }
} finally { $source.Dispose() }

$publisherXml = [Security.SecurityElement]::Escape($Publisher)
$publisherDisplayXml = [Security.SecurityElement]::Escape($PublisherDisplayName)
@"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity Name="$IdentityName" Publisher="$publisherXml" Version="$PackageVersion" ProcessorArchitecture="x64"/>
  <Properties>
    <DisplayName>eGovAI</DisplayName>
    <PublisherDisplayName>$publisherDisplayXml</PublisherDisplayName>
    <Logo>Assets\Logo50.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0"/>
  </Dependencies>
  <Resources><Resource Language="vi-VN"/></Resources>
  <Applications>
    <Application Id="App" Executable="eGovAI.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="eGovAI" Description="eGovAI" BackgroundColor="transparent"
        Square150x150Logo="Assets\Logo150.png" Square44x44Logo="Assets\Logo44.png"/>
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>
</Package>
"@ | Set-Content -LiteralPath "$stage\AppxManifest.xml" -Encoding UTF8

$dist = New-Item -Path "$root\dist" -ItemType Directory -Force
$suffix = if ($TestCertificateThumbprint) { '-local-signed' } else { '' }
$dest = Join-Path $dist.FullName "eGovAI-$version$suffix.msix"
$tmp = Join-Path $dist.FullName ("eGovAI-" + [guid]::NewGuid() + '.msix')
try {
  & $makeappx pack /o /d $stage /p $tmp *> "$root\build\msix\makeappx.log"
  if ($LASTEXITCODE -ne 0) {
    Get-Content -LiteralPath "$root\build\msix\makeappx.log" -Tail 15 | Out-Host
    throw 'MakeAppx pack failed. See build\msix\makeappx.log.'
  }
  if ($TestCertificateThumbprint) {
    & "$SdkBin\signtool.exe" sign /fd SHA256 /s My /sha1 $TestCertificateThumbprint $tmp
    if ($LASTEXITCODE -ne 0) { throw 'Local MSIX signing failed.' }
  }
  Move-Item -LiteralPath $tmp -Destination $dest -Force
} finally {
  if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp }
}
Write-Host "Package: $dest"
Write-Host "Registration manifest: $stage\AppxManifest.xml"
