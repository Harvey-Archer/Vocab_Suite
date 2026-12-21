$snapshotDir = "..\checkpoint-03-deterministic-utilities-batch1"
$reportPath = "docs\checkpoint-evidence\checkpoint-03\batch-1\SNAPSHOT_MANIFEST.txt"

if (-not (Test-Path $snapshotDir)) {
    Write-Host "Snapshot missing!"
    exit 1
}

$files = Get-ChildItem -Path $snapshotDir -Recurse -File
$totalSize = ($files | Measure-Object -Property Length -Sum).Sum
$totalCount = $files.Count

$manifest = "SNAPSHOT MANIFEST`n=================`n`n"
$manifest += "- Directory: $snapshotDir`n"
$manifest += "- Total Files: $totalCount`n"
$manifest += "- Total Bytes: $totalSize`n`n"

$checks = @(
  "src\utilities\numeric.js",
  "src\utilities\rewards.js",
  "src\utilities\synapse-paths.js",
  "src\utilities\synapse-rounds.js",
  "tests\utilities\numeric.test.js",
  "tests\utilities\fixtures\numeric-legacy-cases.js",
  "Checkpoint_3_Batch1_Report.md",
  "dist\Vocab_Suite_v2.6.6-refactor.0.html"
)

foreach ($c in $checks) {
  $p = Join-Path $snapshotDir $c
  if (Test-Path $p) {
    $manifest += "- [x] Present: $c`n"
    if ($c -eq "dist\Vocab_Suite_v2.6.6-refactor.0.html") {
      $hash = (Get-FileHash $p -Algorithm SHA256).Hash
      $manifest += "  - SHA-256: $hash`n"
    }
  } else {
    $manifest += "- [ ] MISSING: $c`n"
  }
}

$exclusions = @("node_modules", "test-results", "playwright-report", ".vite")
foreach ($e in $exclusions) {
  $p = Join-Path $snapshotDir $e
  if (Test-Path $p) {
    $manifest += "- [ ] ERROR: Excluded dir $e exists!`n"
  } else {
    $manifest += "- [x] Absent: $e`n"
  }
}

Set-Content -Path $reportPath -Value $manifest
Write-Host "Manifest created at $reportPath"
