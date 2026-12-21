param(
    [string]$OutputDir = "docs\checkpoint-evidence\checkpoint-03\batch-1"
)

$ErrorActionPreference = "Stop"

$commands = @(
    "npm run test",
    "npm run verify:utilities",
    "npm run lint",
    "npm run format:check",
    "npm run build",
    "npm run verify:build",
    "npm run test:e2e:baseline",
    "npm run test:e2e:build"
)

if (-not (Test-Path $OutputDir)) { New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null }
$reportPath = Join-Path $OutputDir "FULL_GATE_RESULTS.txt"
if (Test-Path $reportPath) { Remove-Item $reportPath }

$tempOut = "temp_out_gate.log"

$artifact = "dist\Vocab_Suite_v2.6.6-refactor.0.html"

foreach ($cmd in $commands) {
    if ($cmd -eq "npm run test:e2e:build") {
        if (-not (Test-Path $artifact)) {
            Write-Host "FATAL: Artifact missing before $cmd"
            exit 1
        }
    }

    $startTime = Get-Date
    Add-Content $reportPath "=================================================="
    Add-Content $reportPath "COMMAND: $cmd"
    Add-Content $reportPath "START TIME: $($startTime.ToString('o'))"
    
    if (Test-Path $tempOut) { Remove-Item $tempOut }

    $tempErr = "temp_err_gate.log"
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

    if ($cmd -eq "npm run build") {
        if (-not (Test-Path $artifact)) {
            Write-Host "FATAL: Artifact missing immediately after build."
            exit 1
        }
    }

    if ($exitCode -ne 0) {
        Write-Host "Gate check failed at $cmd. Stopping."
        exit $exitCode
    }
}

if (Test-Path $tempOut) { Remove-Item $tempOut }
Write-Host "Full gate run completed successfully."
