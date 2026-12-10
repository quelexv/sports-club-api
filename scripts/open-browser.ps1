$ErrorActionPreference = 'SilentlyContinue'
for ($attempt = 0; $attempt -lt 60; $attempt++) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/' -TimeoutSec 2
    if ($response.StatusCode -eq 200 -and $response.Content -match 'Sports Clubs') {
      Start-Process 'http://localhost:3000'
      exit 0
    }
  } catch { }
  Start-Sleep -Seconds 1
}
exit 1
