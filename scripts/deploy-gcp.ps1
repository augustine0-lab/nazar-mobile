param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectId,
  [string]$Region = "europe-west1",
  [string]$ServiceName = "nazar",
  [string]$GeminiApiKey = ""
)

$ErrorActionPreference = "Stop"

Write-Host "==> 1/4 Deploying Nazar backend to Google Cloud Run ($ProjectId / $Region)..." -ForegroundColor Cyan
$envVars = "DEMO_SEED=on,DEMO_MODE=on"
if ($GeminiApiKey) {
  $envVars = "$envVars,GEMINI_API_KEY=$GeminiApiKey"
}

gcloud run deploy $ServiceName `
  --project $ProjectId `
  --source . `
  --region $Region `
  --platform managed `
  --allow-unauthenticated `
  --memory 1Gi `
  --cpu 1 `
  --max-instances 1 `
  --min-instances 0 `
  --timeout 300 `
  --set-env-vars $envVars

if ($LASTEXITCODE -ne 0) { throw "Cloud Run deploy failed." }

$cloudRunUrl = (gcloud run services describe $ServiceName --project $ProjectId --region $Region --format "value(status.url)").Trim()
if (-not $cloudRunUrl) { throw "Could not resolve Cloud Run URL." }
Write-Host "Cloud Run URL: $cloudRunUrl" -ForegroundColor Green

Write-Host "==> 2/4 Checking /api/health..." -ForegroundColor Cyan
$health = Invoke-WebRequest -Uri "$cloudRunUrl/api/health" -UseBasicParsing -TimeoutSec 60
if ($health.StatusCode -ne 200) { throw "Health check returned $($health.StatusCode)" }
Write-Host "Health OK: $($health.Content)" -ForegroundColor Green

Write-Host "==> 3/4 Building Android APK connected to $cloudRunUrl..." -ForegroundColor Cyan
$env:CAPACITOR_SERVER_URL = $cloudRunUrl
npm run mobile:sync
if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed." }
npm run mobile:apk
if ($LASTEXITCODE -ne 0) { throw "Gradle APK build failed." }

$apkSrc = Join-Path (Get-Location) "android\app\build\outputs\apk\debug\app-debug.apk"
$apkDst = Join-Path (Get-Location) "firebase-public\nazar.apk"
Copy-Item -Force $apkSrc $apkDst

$iconSrc = Join-Path (Get-Location) "public\icons\icon-192.png"
Copy-Item -Force $iconSrc (Join-Path (Get-Location) "firebase-public\icon-192.png")

$indexPath = Join-Path (Get-Location) "firebase-public\index.html"
$html = Get-Content -Raw -Encoding UTF8 $indexPath
$html = $html -replace 'href="(__CLOUD_RUN_URL__|https://[^"]+run\.app)"', "href=`"$cloudRunUrl`""
Set-Content -Path $indexPath -Value $html -Encoding UTF8

Write-Host "==> 4/4 Deploying APK download portal to Firebase Hosting..." -ForegroundColor Cyan
npx --yes firebase-tools@latest deploy --only hosting --project $ProjectId
if ($LASTEXITCODE -ne 0) { throw "Firebase Hosting deploy failed." }

Write-Host ""
Write-Host "DONE!" -ForegroundColor Green
Write-Host "Firebase Hosting Portal (APK + Web): https://$ProjectId.web.app" -ForegroundColor Yellow
Write-Host "Direct Cloud Run App URL:            $cloudRunUrl" -ForegroundColor Yellow
Write-Host "Local Android APK:                   $apkSrc" -ForegroundColor Yellow
