#requires -Version 5.1
# Gera um ZIP de uso local. Novos arquivos precisam de inclusao deliberada.
[CmdletBinding()]
param([switch] $Listar)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$arquivos = @(
    'COMO USAR.txt', 'LICENSE.txt', 'Iniciar.bat', 'docs/GUIA.md',
    'package.json', 'package-lock.json',
    'server.js', 'settings.js', 'bot.js', 'whatsapp.js', 'vault.js',
    'link.js', 'lotes.js', 'magalu.js', 'shopee.js', 'tiktok.js',
    'public/index.html', 'public/style.css', 'public/mark.svg',
    'public/app.js', 'public/navegador.js'
)
if ($Listar) { return $arquivos }

Add-Type -AssemblyName System.IO.Compression
$raiz = Split-Path -Path $PSScriptRoot -Parent

function Assert-CaminhoLocal([string] $Caminho, [bool] $Pasta) {
    $item = Get-Item -LiteralPath $Caminho -Force
    if ($item.PSIsContainer -ne $Pasta -or
        ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -or
        $item.LinkType) {
        throw "Tipo de arquivo ou vinculo nao permitido em $Caminho"
    }
    if (!$Pasta -and !$item.Length) { throw "Arquivo vazio em $Caminho" }
}

Assert-CaminhoLocal $raiz $true
foreach ($relativo in $arquivos) {
    $caminho = $raiz
    foreach ($parte in $relativo.Split('/')) {
        $caminho = Join-Path $caminho $parte
        Assert-CaminhoLocal $caminho ($parte -ne [IO.Path]::GetFileName($relativo))
    }
}

$manifesto = Get-Content -LiteralPath (Join-Path $raiz 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$versao = $manifesto.version
if ($versao -isnot [string] -or $versao -notmatch '\A\d+\.\d+\.\d+([-+][0-9A-Za-z.+-]+)?\z') {
    throw 'Versao invalida em package.json.'
}
$destino = Join-Path $raiz 'dist'
if (!(Test-Path -LiteralPath $destino)) {
    [void][IO.Directory]::CreateDirectory($destino)
}
Assert-CaminhoLocal $destino $true
$nome = "Cupom-Automatico-$versao.zip"
$zip = Join-Path $destino $nome
$soma = "$zip.sha256"

# O ZIP e pequeno. Montar em memoria evita incluir residuos de outras versoes.
$buffer = [IO.MemoryStream]::new()
try {
    $pacote = [IO.Compression.ZipArchive]::new($buffer, [IO.Compression.ZipArchiveMode]::Create, $true)
    try {
        foreach ($relativo in $arquivos) {
            $entrada = $pacote.CreateEntry("Cupom-Automatico/$relativo")
            $entrada.LastWriteTime = [DateTimeOffset]::new(2000, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
            $saida = $entrada.Open()
            try {
                $arquivo = [IO.File]::OpenRead((Join-Path $raiz $relativo))
                try { $arquivo.CopyTo($saida) } finally { $arquivo.Dispose() }
            } finally { $saida.Dispose() }
        }
    } finally { $pacote.Dispose() }
    $buffer.Position = 0
    $hash = (Get-FileHash -Algorithm SHA256 -InputStream $buffer).Hash.ToLowerInvariant()
    $linha = "$hash  $nome" + [char]10

    # Uma segunda montagem identica pode reutilizar os arquivos. Nunca substituir outro pacote.
    if (Test-Path -LiteralPath $zip) {
        Assert-CaminhoLocal $zip $false
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $hash) {
            throw "O ZIP ja existe com outro conteudo. Preserve a versao anterior e revise $zip"
        }
    }
    if (Test-Path -LiteralPath $soma) {
        Assert-CaminhoLocal $soma $false
        if ([IO.File]::ReadAllText($soma) -cne $linha) { throw "Soma divergente em $soma" }
    }
    if (!(Test-Path -LiteralPath $zip)) {
        $saida = [IO.File]::Open($zip, [IO.FileMode]::CreateNew)
        try { $buffer.WriteTo($saida) } finally { $saida.Dispose() }
    }
    if (!(Test-Path -LiteralPath $soma)) {
        $saida = [IO.File]::Open($soma, [IO.FileMode]::CreateNew)
        try {
            $bytes = [Text.Encoding]::ASCII.GetBytes($linha)
            $saida.Write($bytes, 0, $bytes.Length)
        } finally { $saida.Dispose() }
    }
} finally { $buffer.Dispose() }

Write-Output $zip
Write-Output $soma
