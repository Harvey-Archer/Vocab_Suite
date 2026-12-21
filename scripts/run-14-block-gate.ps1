param(
    [string]$OutputDir = "docs\checkpoint-evidence\checkpoint-04\batch-1\recovery"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $OutputDir)) { New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null }
$reportPath = Join-Path $OutputDir "BATCH1_RECOVERY_GATE_RESULTS.txt"
if (Test-Path $reportPath) { Remove-Item $reportPath }

$tempOut = Join-Path $env:TEMP "temp_out_gate.log"
$tempErr = Join-Path $env:TEMP "temp_err_gate.log"

$commands = @(
    "npm run test",
    "node scripts/verify-css-boundary.cjs --baseline --preflight ../checkpoint-04-shared-core-css-batch1-preflight/src/index.html",
    "node scripts/verify-css-boundary.cjs --extraction batch-1 --preflight ../checkpoint-04-shared-core-css-batch1-preflight/src/index.html",
    "npx vitest run tests/css/verify-css-boundary.test.js tests/build/reorder-css.test.js",
    "npm run verify:utilities",
    "npm run verify:workspace",
    "npm run lint",
    "npm run format:check",
    "npm run build",
    "npm run verify:build",
    "node scripts/reorder-css.cjs dist/Vocab_Suite_v2.6.6-refactor.0.html",
    "set VOCAB_TEST_TARGET=source&& npx playwright test tests/e2e/baseline/checkpoint-04-shared-core.visual.spec.js --project=baseline",
    "set VOCAB_TEST_TARGET=dist&& npx playwright test tests/e2e/baseline/checkpoint-04-shared-core.visual.spec.js --project=baseline",
    "powershell.exe -File scripts/run-focused-playwright.ps1"
)

function Get-FileHashStr($path) {
    if (-not (Test-Path $path)) { return "MISSING" }
    return (Get-FileHash $path -Algorithm SHA256).Hash.ToUpper()
}

$blockNum = 1
$logLines = @()

foreach ($cmd in $commands) {
    $startTime = Get-Date
    $logLines += "=================================================="
    $logLines += "BLOCK: $blockNum"
    $logLines += "COMMAND: $cmd"
    $logLines += "TARGET: $($cmd.Split(' ')[0])"
    $logLines += "START TIME: $($startTime.ToString('o'))"
    
    if ($blockNum -eq 11) {
        $hashBefore = Get-FileHashStr "dist/Vocab_Suite_v2.6.6-refactor.0.html"
        $logLines += "ARTIFACT HASH BEFORE: $hashBefore"
    }
    
    if (Test-Path $tempOut) { Remove-Item $tempOut -Force }
    if (Test-Path $tempErr) { Remove-Item $tempErr -Force }

    $process = Start-Process -FilePath "cmd.exe" -ArgumentList "/c $cmd" -Wait -NoNewWindow -RedirectStandardOutput $tempOut -RedirectStandardError $tempErr -PassThru
    $exitCode = $process.ExitCode
    
    $endTime = Get-Date
    $duration = $endTime - $startTime
    
    $output = ""
    if (Test-Path $tempOut) { $output += Get-Content $tempOut -Raw -ErrorAction SilentlyContinue }
    if (Test-Path $tempErr) { $output += Get-Content $tempErr -Raw -ErrorAction SilentlyContinue }
    
    if ($blockNum -eq 11) {
        $hashAfter = Get-FileHashStr "dist/Vocab_Suite_v2.6.6-refactor.0.html"
        $logLines += "ARTIFACT HASH AFTER: $hashAfter"
        if ($hashBefore -ne $hashAfter) {
            Write-Host "FATAL: Block 11 idempotence hash mismatch!"
            $logLines | Set-Content $reportPath
            exit 1
        }
    }
    
    $logLines += "END TIME: $($endTime.ToString('o'))"
    $logLines += "DURATION: $($duration.TotalSeconds)s"
    $logLines += "EXIT CODE: $exitCode"
    $logLines += "NATIVE SUMMARY:"
    if ($output) { $logLines += $output }
    $logLines += ""

    if ($exitCode -ne 0) {
        Write-Host "Gate check failed at Block $blockNum ($cmd). Stopping."
        $logLines | Set-Content $reportPath
        exit $exitCode
    }
    
    $blockNum++
}

if (Test-Path $tempOut) { Remove-Item $tempOut -Force }
if (Test-Path $tempErr) { Remove-Item $tempErr -Force }
$logLines | Set-Content $reportPath
Write-Host "Full 14-block gate run completed successfully."
