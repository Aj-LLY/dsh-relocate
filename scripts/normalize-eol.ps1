# 把已跟踪的文本文件统一成 LF（Windows 下避免 CRLF/LF 双向告警）。
# 用法：pwsh -File scripts/normalize-eol.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$textExt = @('.js','.mjs','.cjs','.json','.md','.yml','.yaml','.css','.html','.svg','.txt')
$files = & git -C $root ls-files
$converted = 0
foreach ($rel in $files) {
  $ext = [System.IO.Path]::GetExtension($rel).ToLower()
  $isText = $textExt -contains $ext -or $rel -in @('.gitattributes','.gitignore') -or $rel -notmatch '\.[a-z0-9]+$'
  if (-not $isText) { continue }
  $full = Join-Path $root $rel
  if (-not (Test-Path $full)) { continue }
  $bytes = [System.IO.File]::ReadAllBytes($full)
  if ($bytes -notcontains 13) { continue }
  $text = [System.Text.Encoding]::UTF8.GetString($bytes)
  [System.IO.File]::WriteAllText($full, ($text -replace "`r`n", "`n"), (New-Object System.Text.UTF8Encoding($false)))
  $converted += 1
}
Write-Host "已转换为 LF：$converted 个文件"
& git -C $root add -A
Write-Host "git add 完成（若仍出现告警，请检查是否有二进制文件被误判为文本）"