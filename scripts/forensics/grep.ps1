# Grep over mojibake-repaired sources. Prints file:line: text.
# Usage: ./grep.ps1 -Pattern 'xem trước' -Path <dir> [-Include *.js]
param(
  [Parameter(Mandatory=$true)][string]$Pattern,
  [Parameter(Mandatory=$true)][string]$Path,
  [string]$Include = '*.js'
)
$files = Get-ChildItem -Path $Path -Recurse -File -Filter $Include
foreach ($f in $files) {
  $bytes = [IO.File]::ReadAllBytes($f.FullName)
  $s = [Text.Encoding]::UTF8.GetString($bytes)
  if ($s.Contains([char]0xFFFD)) {
    $cp = [Text.Encoding]::GetEncoding(1252)
    $s = [Text.Encoding]::UTF8.GetString($cp.GetBytes($cp.GetString($bytes)))
  }
  $lines = $s -split "`r?`n"
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match $Pattern) {
      "$($f.FullName):$($i+1): $($lines[$i].Trim())"
    }
  }
}
