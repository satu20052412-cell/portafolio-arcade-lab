# ==========================================================
# Servidor local para ver el portafolio (sin instalar nada)
# Lo ejecuta ABRIR_PAGINA.bat. Para detenerlo: cierra la ventana.
# ==========================================================

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = [System.IO.Path]::GetFullPath($root)

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.glb'  = 'model/gltf-binary'
  '.gltf' = 'model/gltf+json'
  '.webp' = 'image/webp'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.mp4'  = 'video/mp4'
  '.md'   = 'text/plain; charset=utf-8'
}

# Busca un puerto libre entre 8080 y 8099
$listener = $null
$port = 8080
while ($port -lt 8100) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$port/")
  try {
    $l.Start()
    $listener = $l
    break
  } catch {
    $l.Close()
    $port++
  }
}

if (-not $listener) {
  Write-Host 'No se encontro un puerto libre (8080-8099).' -ForegroundColor Red
  Read-Host 'Presiona Enter para salir'
  exit 1
}

$url = "http://localhost:$port/parcial.html"
Write-Host ''
Write-Host '  Portafolio funcionando en:' -ForegroundColor Green
Write-Host "  $url" -ForegroundColor Cyan
Write-Host ''
Write-Host '  NO cierres esta ventana mientras ves la pagina.'
Write-Host '  Para apagar el servidor, cierra esta ventana.'
Write-Host ''
Start-Process $url

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    $rel = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ([string]::IsNullOrEmpty($rel)) { $rel = 'parcial.html' }
    $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))

    if ($full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $full -PathType Leaf)) {
      $ext = [System.IO.Path]::GetExtension($full).ToLower()
      $type = $mime[$ext]
      if (-not $type) { $type = 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $res.ContentType = $type
      $res.Headers.Add('Cache-Control', 'no-cache')
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes('404 - Archivo no encontrado')
      $res.OutputStream.Write($msg, 0, $msg.Length)
    }
    $res.OutputStream.Close()
  } catch {
    # El navegador cerro la conexion (por ejemplo, al saltar el video): se ignora
  }
}
