param(
    [string]$OutputDir = "docs\checkpoint-evidence\checkpoint-03\batch-1"
)

$ErrorActionPreference = "Stop"

$artifact = "dist\Vocab_Suite_v2.6.6-refactor.0.html"

Write-Host "Running clean build..."
$buildProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run build" -Wait -NoNewWindow -PassThru
if ($buildProc.ExitCode -ne 0) {
    Write-Host "Clean build failed!"
    exit 1
}

$env:VOCAB_TEST_TARGET = "dist"

$commands = @(
    "npx playwright test --project=baseline tests/e2e/baseline/teams-baseline.spec.js",
    "npx playwright test --project=baseline tests/e2e/baseline/casino-baseline.spec.js",
    "npx playwright test --project=baseline tests/e2e/baseline/synapse-baseline.spec.js"
)

if (-not (Test-Path $OutputDir)) { New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null }
$reportPath = Join-Path $OutputDir "FOCUSED_PLAYWRIGHT_RESULTS.txt"
if (Test-Path $reportPath) { Remove-Item $reportPath }

$tempOut = "temp_out.log"

foreach ($cmd in $commands) {
    if (-not (Test-Path $artifact)) {
        Write-Host "FATAL: Artifact missing before $cmd"
        exit 1
    }
    $hash = (Get-FileHash $artifact -Algorithm SHA256).Hash

    $startTime = Get-Date
    Add-Content $reportPath "=================================================="
    Add-Content $reportPath "EXACT COMMAND: $cmd"
    Add-Content $reportPath "EXACT TARGET: dist"
    Add-Content $reportPath "ARTIFACT EXISTS: True"
    Add-Content $reportPath "ARTIFACT HASH: $hash"
    Add-Content $reportPath "START TIME: $($startTime.ToString('o'))"
    
    if (Test-Path $tempOut) { Remove-Item $tempOut }

    $tempErr = "temp_err.log"
    if (Test-Path $tempErr) { Remove-Item $tempErr }

    $process = Start-Process -FilePath "cmd.exe" -ArgumentList "/c $cmd" -Wait -NoNewWindow -RedirectStandardOutput $tempOut -RedirectStandardError $tempErr -PassThru
    $exitCode = $process.ExitCode
    
    $endTime = Get-Date
    $duration = $endTime - $startTime
    
    $output = ""
    if (Test-Path $tempOut) { $output += Get-Content $tempOut -Raw -ErrorAction SilentlyContinue }
    if (Test-Path $tempErr) { $output += Get-Content $tempErr -Raw -ErrorAction SilentlyContinue }
    
    Add-Content $reportPath "END TIME: $($endTime.ToString('o'))"
    Add-Content $reportPath "DURATION: $($duration.TotalSeconds)s"
    Add-Content $reportPath "EXIT CODE: $exitCode"
    Add-Content $reportPath "NATIVE SUMMARY:"
    Add-Content $reportPath $output
    Add-Content $reportPath ""

    if ($exitCode -ne 0) {
        Write-Host "Focused test failed. Stopping runner."
        exit $exitCode
    }
}

if (Test-Path $tempOut) { Remove-Item $tempOut }
Write-Host "Focused playwright run completed successfully."
