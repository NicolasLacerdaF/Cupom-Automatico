#requires -Version 5.1
# Verifica o ZIP e instala em pasta temporaria, sem tocar na instalacao de uso.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$raiz = Split-Path -Path $PSScriptRoot -Parent
& (Join-Path $PSScriptRoot 'testar-pacote.ps1')
$versao = (Get-Content -LiteralPath (Join-Path $raiz 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$zip = Join-Path $raiz "dist/Cupom-Automatico-$versao.zip"
$base = [IO.Path]::GetTempPath()
$id = 'cupom-instalacao-' + [Guid]::NewGuid().ToString('N')
$pasta = Join-Path $base $id
New-Item -Path $pasta -ItemType Directory | Out-Null
try {
    Expand-Archive -LiteralPath $zip -DestinationPath $pasta
    Push-Location -LiteralPath (Join-Path $pasta 'Cupom-Automatico')
    try {
        if (Test-Path -LiteralPath 'data') { throw 'Dados no ZIP.' }
        npm.cmd ci --ignore-scripts --no-fund --no-audit --prefer-offline
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar o pacote.' }
        node (Join-Path $PSScriptRoot 'primeira-execucao.js')
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao iniciar o pacote.' }
    } finally { Pop-Location }
} finally {
    $item = Get-Item -LiteralPath $pasta -Force
    if ($item.FullName -eq [IO.Path]::GetFullPath((Join-Path $base $id)) -and
        $item.Name -eq $id -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        Remove-Item -LiteralPath $item.FullName -Recurse -Force
    }
}
