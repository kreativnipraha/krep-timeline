# Jednoduchy lokalni server pro testovani webu (bez Pythonu). Ukonceni: zavrit okno nebo Ctrl+C.
$root = $PSScriptRoot
$port = 8000
$mime = @{
  ".html" = "text/html; charset=utf-8"; ".css" = "text/css; charset=utf-8"
  ".js" = "application/javascript; charset=utf-8"; ".svg" = "image/svg+xml"
  ".png" = "image/png"; ".jpg" = "image/jpeg"; ".woff2" = "font/woff2"; ".json" = "application/json"
}
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$port/")
try { $l.Start() } catch {
  Write-Host "Server se nepodarilo spustit na portu $port (mozna uz bezi): $($_.Exception.Message)"
  Read-Host "Enter pro zavreni"; exit
}
Write-Host "Web bezi na http://localhost:$port/   (zavrenim okna se server ukonci)"
Start-Process "http://localhost:$port/?debug"
while ($l.IsListening) {
  $c = $l.GetContext()
  try {
    $rel = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart("/")
    if ($rel -eq "") { $rel = "index.html" }
    $f = Join-Path $root $rel
    $ok = (-not $rel.StartsWith(".")) -and (Test-Path -LiteralPath $f -PathType Leaf) -and ((Resolve-Path -LiteralPath $f).Path.StartsWith($root))
    if ($ok) {
      $b = [System.IO.File]::ReadAllBytes($f)
      $ext = [System.IO.Path]::GetExtension($f).ToLower()
      $c.Response.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { "application/octet-stream" })
      $c.Response.Headers.Add("Cache-Control", "no-store")
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
  } catch { $c.Response.StatusCode = 500 }
  $c.Response.Close()
}
