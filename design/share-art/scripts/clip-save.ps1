# Usage: & design\share-art\scripts\clip-save.ps1 D:\Claude\ExploreHK\tools\.cache\gen\s086.png
param([string]$out)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$img = $null
for ($i = 0; $i -lt 40; $i++) { if ([System.Windows.Forms.Clipboard]::ContainsImage()) { $img = [System.Windows.Forms.Clipboard]::GetImage(); break }; Start-Sleep -Milliseconds 250 }
if (-not $img) { "NO IMAGE in clipboard"; exit 1 }
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
$img.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
[System.Windows.Forms.Clipboard]::Clear()
"$($img.Width)x$($img.Height) $out"
