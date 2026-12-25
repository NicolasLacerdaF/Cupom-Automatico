#requires -Version 5.1
# Execute depois de empacotar.ps1, na mesma revisao usada para gerar o ZIP.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$raiz = Split-Path -Path $PSScriptRoot -Parent
$montador = Join-Path $PSScriptRoot 'empacotar.ps1'
$arquivos = @(& $montador -Listar)
$versao = (Get-Content -LiteralPath (Join-Path $raiz 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ($versao -notmatch '\A\d+\.\d+\.\d+([-+][0-9A-Za-z.+-]+)?\z') { throw 'Versao invalida.' }
$nome = "Cupom-Automatico-$versao.zip"
$zip = Join-Path $raiz "dist/$nome"

function Assert-ConteudoZip([string] $Caminho) {
    $faltantes = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($relativo in $arquivos) {
        if (!$faltantes.Add("Cupom-Automatico/$relativo")) { throw "Nome duplicado na lista $relativo" }
    }
    $pacote = [IO.Compression.ZipFile]::OpenRead($Caminho)
    try {
        # Exigir a licenca mesmo se a lista de empacotamento mudar.
        # O laco abaixo compara os bytes de cada entrada com a origem por SHA-256.
        $licenca = $pacote.GetEntry('Cupom-Automatico/LICENSE.txt')
        if (!$licenca -or !$licenca.Length) { throw 'LICENSE.txt ausente ou vazio no ZIP.' }
        foreach ($entrada in $pacote.Entries) {
            if (!$faltantes.Remove($entrada.FullName)) {
                throw "Entrada inesperada ou repetida $($entrada.FullName)"
            }
            $relativo = $entrada.FullName.Substring('Cupom-Automatico/'.Length)
            $origem = Join-Path $raiz $relativo
            if (($entrada.ExternalAttributes -shr 16 -band 0xF000) -eq 0xA000 -or
                $entrada.Length -ne (Get-Item -LiteralPath $origem).Length) {
                throw "Tipo ou tamanho diferente em $relativo"
            }
            $stream = $entrada.Open()
            try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
            finally { $stream.Dispose() }
            if ($hash -ne (Get-FileHash -LiteralPath $origem -Algorithm SHA256).Hash) {
                throw "Conteudo diferente em $relativo"
            }
        }
        if ($faltantes.Count) { throw "Arquivos ausentes no ZIP $($faltantes -join ', ')" }
    } finally { $pacote.Dispose() }
}

$hashZip = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
if ([IO.File]::ReadAllText("$zip.sha256").TrimEnd() -cne "$hashZip  $nome") {
    throw 'O SHA-256 nao corresponde ao ZIP.'
}
Assert-ConteudoZip $zip
Write-Output "OK - SHA-256 e conteudo de $($arquivos.Count) arquivos conferidos com a origem."

# O teste usa apenas os arquivos permitidos e sentinelas sinteticas, nunca a pasta data real.
$base = [IO.Path]::GetDirectoryName($zip)
if ((Get-Item -LiteralPath $base -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw 'A pasta dist nao pode ser um vinculo.'
}
$id = 'cupom-teste-' + [Guid]::NewGuid().ToString('N')
$pasta = Join-Path $base $id
New-Item -ItemType Directory -Path $pasta | Out-Null
try {
    $guia = 'docs/GUIA.md'
    foreach ($relativo in ($arquivos + 'scripts/empacotar.ps1')) {
        $alvo = Join-Path $pasta $relativo
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($alvo))
        if ($relativo -ne $guia) {
            [IO.File]::Copy((Join-Path $raiz $relativo), $alvo)
        }
    }
    $gerarTeste = Join-Path $pasta 'scripts/empacotar.ps1'
    $zipTeste = Join-Path $pasta "dist/$nome"
    $rejeitado = $false
    try { & $gerarTeste | Out-Null } catch { $rejeitado = $true }
    if (!$rejeitado -or (Test-Path -LiteralPath $zipTeste)) {
        throw 'O montador aceitou uma origem incompleta.'
    }
    [IO.File]::Copy((Join-Path $raiz $guia), (Join-Path $pasta $guia))
    foreach ($relativo in @(
        '.env', '.git/config', 'dados.js', 'public/extra.js', 'test/exemplo.test.js',
        'data/config.json', 'data/credentials.dpapi', 'data/auth/creds.json',
        'data/auth-sqlite/session.db', 'logs/app.log', 'backup/antigo.zip', 'node_modules/extra/index.js'
    )) {
        $alvo = Join-Path $pasta $relativo
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($alvo))
        [IO.File]::WriteAllText($alvo, 'SENTINELA-DE-TESTE')
    }
    & $gerarTeste | Out-Null
    Assert-ConteudoZip $zipTeste

    # Verificar a lista diretamente, sem depender do checksum antigo para detectar a adulteracao.
    $alterado = [IO.Compression.ZipFile]::Open($zipTeste, [IO.Compression.ZipArchiveMode]::Update)
    try { [void]$alterado.CreateEntry('Cupom-Automatico/data/config.json') }
    finally { $alterado.Dispose() }
    $rejeitado = $false
    try { Assert-ConteudoZip $zipTeste }
    catch {
        if ($_.Exception.Message -notlike 'Entrada inesperada*') { throw }
        $rejeitado = $true
    }
    if (!$rejeitado) { throw 'Uma entrada extra no ZIP passou despercebida.' }
    Write-Output 'OK - arquivo ausente rejeitado, dados locais excluidos e ZIP com entrada extra rejeitado.'
} finally {
    $temporario = Get-Item -LiteralPath $pasta -Force
    if ($temporario.FullName -eq [IO.Path]::GetFullPath((Join-Path $base $id)) -and
        $temporario.Name -eq $id -and !($temporario.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        Remove-Item -LiteralPath $temporario.FullName -Recurse -Force
    }
}
