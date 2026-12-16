# step.ps1 <剛畫好的> <下一張>
param([string]$done, [string]$next, [string]$ref)
Set-Location D:\Claude\ExploreHK
$S = 'D:\Claude\ExploreHK\tools\.cache'
if ($done) {
  & D:\Claude\ExploreHK\design\share-art\scripts\clip-save.ps1 "D:\Claude\ExploreHK\tools\.cache\gen\$done.png"
  $f = "D:\Claude\ExploreHK\tools\.cache\gen\$done.png"
  if (-not (Test-Path $f) -or ((Get-Date) - (Get-Item $f).LastWriteTime).TotalMinutes -gt 2) { "沒有存到 $done，停"; return }
  node design/share-art/scripts/take.mjs "$S\c-$done.jpg" $done
}
if ($next) { if ($ref) { node design/share-art/scripts/prompt.mjs $next $ref } else { node design/share-art/scripts/prompt.mjs $next } }

