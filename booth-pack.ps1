# Dear VRM BOOTH用zip作成スクリプト
# GitHub Releasesから最新版インストーラーを取得し、
# 通常版zipと開発者応援版zip（感謝の手紙入り）を作ります。
$ErrorActionPreference = 'Stop'
$repo = 'giorno3247-lang/dear-vrm'
$outDir = Join-Path $PSScriptRoot 'booth'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest"
$tag = $release.tag_name
$asset = $release.assets | Where-Object { $_.name -like '*.exe' } | Select-Object -First 1
if (-not $asset) { throw 'インストーラーが見つかりません' }
$exePath = Join-Path $outDir $asset.name
Write-Host "最新版: $tag / $($asset.name)"
Invoke-WebRequest $asset.browser_download_url -OutFile $exePath

$version = $tag.TrimStart('v')
$readme = Join-Path $PSScriptRoot 'README.md'
$letter = Get-ChildItem $outDir -Filter '*.txt' | Select-Object -First 1 -ExpandProperty FullName

$normalZip = Join-Path $outDir "DearVRM_v$version.zip"
$supporterZip = Join-Path $outDir "DearVRM_v$version`_supporter.zip"
foreach ($zip in @($normalZip, $supporterZip)) {
  if (Test-Path $zip) { Remove-Item $zip }
}
Compress-Archive -Path $exePath, $readme -DestinationPath $normalZip
if (Test-Path $letter) {
  Compress-Archive -Path $exePath, $readme, $letter -DestinationPath $supporterZip
} else {
  Write-Warning '感謝の手紙.txt が無いため、応援版は作りませんでした'
}
Write-Host "完了: $normalZip"
if (Test-Path $supporterZip) { Write-Host "完了: $supporterZip" }
