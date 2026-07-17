# GorraFlow Static File Serve Utility (Native PowerShell)

Write-Host "Iniciando servidor GorraFlow..."
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:8080/")

try {
    $listener.Start()
    Write-Host "Servidor GorraFlow corriendo con éxito en http://localhost:8080/"
    Write-Host "Presiona Ctrl+C en esta ventana para detener el servidor."
} catch {
    Write-Host "ERROR: No se pudo iniciar el servidor. Es posible que el puerto 8080 ya esté en uso o se requieran privilegios."
    Write-Host $_.Exception.Message
    Exit
}

$rootDir = "c:\proyectos\recepcion de pedidos"

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $localPath = $request.Url.LocalPath.Trim('/')
        if ($localPath -eq "") { 
            $localPath = "index.html" 
        }
        
        $filePath = Join-Path $rootDir $localPath
        
        if (Test-Path $filePath -PathType Leaf) {
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            $contentType = "text/html; charset=utf-8"
            
            if ($ext -eq ".css") { 
                $contentType = "text/css" 
            } elseif ($ext -eq ".js") { 
                $contentType = "application/javascript" 
            } elseif ($ext -eq ".png") { 
                $contentType = "image/png" 
            }
            
            $response.ContentType = $contentType
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $response.StatusCode = 404
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("Archivo no encontrado")
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
        }
        $response.Close()
    } catch {
        # Catch connection resets or browser closes
    }
}
