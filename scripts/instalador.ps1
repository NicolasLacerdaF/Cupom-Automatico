#requires -Version 7.2
# Compila no Windows com PowerShell 7. O cliente final nao usa npm, Git nem PowerShell 7.
[CmdletBinding()]
param([switch]$Preparar)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (!$IsWindows -or ![Environment]::Is64BitOperatingSystem) { throw 'Use um Windows x64.' }
$raiz = Split-Path $PSScriptRoot -Parent
$dist = Join-Path $raiz 'dist'
$cache = Join-Path $dist 'toolchain'
$versao = (Get-Content -LiteralPath (Join-Path $raiz 'package.json') -Raw | ConvertFrom-Json).version
if ($versao -notmatch '^\d+\.\d+\.\d+$') { throw 'Versao de instalador invalida.' }
$nome = "Cupom-Automatico-$versao-win-x64.exe"
$node = '24.24.0'
$nodeHash = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
$exeHash = '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
$nsisHash = 'ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8'
foreach ($p in @($dist,$cache)) {
    [void][IO.Directory]::CreateDirectory($p)
    if ((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Diretorio redirecionado $p" }
}
$build = Join-Path $dist ('b-' + [Guid]::NewGuid().ToString('N').Substring(0,10))
[void](New-Item -ItemType Directory -Path $build)
$payload = Join-Path $build 'payload'
$app = Join-Path $payload 'app'
$runtime = Join-Path $app 'runtime'
[void][IO.Directory]::CreateDirectory($runtime)

function Assert-Soma([string]$Caminho, [string]$Esperado) {
    if ((Get-FileHash -LiteralPath $Caminho -Algorithm SHA256).Hash -ne $Esperado) { throw "SHA-256 divergente em $Caminho" }
}
function Expand-Entrada([string]$Zip,[string]$Entrada,[string]$Alvo) {
    $arquivo = [IO.Compression.ZipFile]::OpenRead($Zip)
    try {
        $item = $arquivo.GetEntry($Entrada)
        if (!$item) { throw "Entrada ausente $Entrada" }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($item, $Alvo, $false)
    } finally { $arquivo.Dispose() }
}
function Get-Arquivo([string]$Url,[string]$Caminho) {
    if (!(Test-Path -LiteralPath $Caminho)) {
        $download = Join-Path $build ([Guid]::NewGuid().ToString('N'))
        Invoke-WebRequest -Uri $Url -OutFile $download -TimeoutSec 150 -MaximumRetryCount 2
        [IO.File]::Copy($download,$Caminho,$false)
    }
}
# Distribuicoes fixadas. Extrair apenas node.exe e sua licenca, sem npm ou instalacao global.
$baseNode = "node-v$node-win-x64"
$arquivoNode = Join-Path $cache "$baseNode.zip"
Get-Arquivo "https://nodejs.org/dist/v$node/$baseNode.zip" $arquivoNode
Assert-Soma $arquivoNode $nodeHash
$exeNode = Join-Path $runtime 'node.exe'
Expand-Entrada $arquivoNode "$baseNode/node.exe" $exeNode
Expand-Entrada $arquivoNode "$baseNode/LICENSE" (Join-Path $runtime 'LICENSE.txt')
Assert-Soma $exeNode $exeHash
if ((& $exeNode -p "process.arch + ' ' + process.version") -ne "x64 v$node") { throw 'Runtime inesperado.' }

# O pacote portatil e apenas um transporte. Nunca execute scripts do Chocolatey.
$nsisZip = Join-Path $cache 'nsis-3.13.zip'
if (!(Test-Path -LiteralPath $nsisZip)) {
    $nupkg = Join-Path $cache 'nsis.nupkg'
    Get-Arquivo 'https://community.chocolatey.org/api/v2/package/nsis.portable/3.13.0' $nupkg
    Expand-Entrada $nupkg 'tools/nsis-3.13.zip' $nsisZip
}
Assert-Soma $nsisZip $nsisHash
[IO.Compression.ZipFile]::ExtractToDirectory($nsisZip,$build)
$nsis = Join-Path $build 'nsis-3.13\makensis.exe'
# Lista positiva. Nunca copiar a pasta de uso ou suas dependencias locais.
$lista = @(& (Join-Path $PSScriptRoot 'empacotar.ps1') -Listar)
foreach ($rel in $lista) {
    if ($rel -eq 'Iniciar.bat') { continue }
    $origem = Join-Path $raiz $rel
    foreach ($caminho in @($origem, (Split-Path $origem -Parent))) {
        if ((Get-Item -LiteralPath $caminho -Force).LinkType) { throw "Vinculo recusado em $rel" }
    }
    $alvo = Join-Path $app $rel
    [void][IO.Directory]::CreateDirectory((Split-Path $alvo -Parent))
    [IO.File]::Copy($origem,$alvo,$false)
}
# O arquivo instalado permanece identico ao original. A pagina NSIS usa UTF-16LE com BOM.
$licenca = [IO.File]::ReadAllText((Join-Path $app 'LICENSE.txt'), [Text.UTF8Encoding]::new($false,$true))
if ([string]::IsNullOrWhiteSpace($licenca)) { throw 'LICENSE.txt vazio.' }
$textoPagina = $licenca.ReplaceLineEndings("`r`n")
[IO.File]::WriteAllText((Join-Path $build 'licenca-utf16.txt'),$textoPagina,[Text.UnicodeEncoding]::new($false,$true,$true))
Push-Location -LiteralPath $app
try {
    npm.cmd ci --omit=dev --ignore-scripts --no-fund --no-audit --prefer-offline --no-bin-links
    if ($LASTEXITCODE) { throw 'Falha nas dependencias de producao.' }
    & $exeNode (Join-Path $PSScriptRoot 'avisos.js') $app (Join-Path $app 'LICENCAS.txt')
    if ($LASTEXITCODE) { throw 'Falha nos avisos de componentes.' }
    & $exeNode --input-type=module -e "await import('./server.js')"
    if ($LASTEXITCODE) { throw 'Falha ao carregar o servidor empacotado.' }
} finally { Pop-Location }

# Lista de remocao explicita. Nunca apagar recursivamente a pasta de instalacao do cliente.
$itens = @(Get-ChildItem -LiteralPath $app -Recurse -Force)
$remover = [Collections.Generic.List[string]]::new()
foreach ($item in ($itens | Sort-Object { $_.FullName.Length } -Descending)) {
    $rel = [IO.Path]::GetRelativePath($app,$item.FullName)
    if ($item.LinkType -or $rel -match '[\x00-\x1F"$]|^(?:data|logs|backup|\.git)(?:\\|$)|(?:^|\\)(?:\.env[^\\]*|\.npmrc|credentials\.dpapi|creds\.json|session\.db)$') { throw "Revise $rel" }
    $op = if ($item.PSIsContainer) { 'RMDir' } else { 'Delete' }
    $remover.Add($op + ' "$0\' + $rel + '"')
}
[IO.File]::WriteAllLines((Join-Path $build 'remover.nsh'),$remover,[Text.UTF8Encoding]::new($true))
$ico = Join-Path $build 'cupom.ico'
$info = Join-Path $build 'Version.cs'
@"
using System.Reflection;
[assembly: AssemblyTitle("Cupom Automático")]
[assembly: AssemblyProduct("Cupom Automático")]
[assembly: AssemblyCopyright("© 2026 Nicolas Lacerda")]
[assembly: AssemblyVersion("$versao.0")]
[assembly: AssemblyFileVersion("$versao.0")]
"@ | Set-Content -LiteralPath $info -Encoding utf8BOM
Copy-Item -LiteralPath (Join-Path $raiz 'installer\setup.nsi') -Destination $build
$output = Join-Path $build $nome
Write-Output "Base de compilacao $build"
if ($Preparar) { return }
& (Join-Path $raiz 'installer\icone.ps1') -Destino $ico
$launcher = Join-Path $payload 'CupomAutomatico.exe'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /target:winexe /platform:x64 /optimize+ /langversion:5 /warnaserror+ /codepage:65001 /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll "/win32icon:$ico" "/out:$launcher" $info (Join-Path $raiz 'installer\Launcher.cs')
if ($LASTEXITCODE) { throw 'Falha ao compilar o inicializador.' }
Push-Location -LiteralPath $build
try {
    $env:NSISDIR = Join-Path $build 'nsis-3.13'
    & $nsis /V2 /INPUTCHARSET UTF8 "/DVER=$versao" "/DSAIDA=$nome" 'setup.nsi'
    if ($LASTEXITCODE -or !(Test-Path -LiteralPath $output)) { throw 'Falha na montagem do instalador.' }
} finally { Pop-Location }
$destino = Join-Path $dist $nome
if ((Test-Path -LiteralPath $destino) -or (Test-Path -LiteralPath "$destino.sha256")) {
    throw "Versao existente em dist. Preserve os anexos antes de gerar outra copia. Nova compilacao em $build"
}
[IO.File]::Copy($output,$destino,$false)
$hash = (Get-FileHash -LiteralPath $destino -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$destino.sha256","$hash  $nome" + [char]10,[Text.Encoding]::ASCII)
Write-Output "$destino ($((Get-Item -LiteralPath $destino).Length) bytes)"
Write-Output "SHA-256 $hash"
