# Dump a source file as UTF-8 text, repairing CP1252-mojibake (sourcemap extraction artifact).
# Usage: ./dump.ps1 -Path <file> [-Start N] [-Count N] [-Numbers]
param(
  [Parameter(Mandatory=$true)][string]$Path,
  [int]$Start = 1,
  [int]$Count = 100000,
  [switch]$Numbers
)
$bytes = [IO.File]::ReadAllBytes($Path)
$s = [Text.Encoding]::UTF8.GetString($bytes)
if ($s.Contains([char]0xFFFD)) {
  $cp = [Text.Encoding]::GetEncoding(1252)
  $s = [Text.Encoding]::UTF8.GetString($cp.GetBytes($cp.GetString($bytes)))
}
$lines = $s -split "`r?`n"
$end = [Math]::Min($lines.Count, $Start + $Count - 1)
for ($i = $Start; $i -le $end; $i++) {
  if ($Numbers) { "{0,5}: {1}" -f $i, $lines[$i-1] } else { $lines[$i-1] }
}
