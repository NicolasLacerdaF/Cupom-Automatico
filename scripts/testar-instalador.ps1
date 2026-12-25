#requires -Version 7.2
# Exercita o instalador real em perfil isolado, sem alterar a instalacao de uso.
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$name = "Cupom-Automatico-$version-win-x64.exe"
$setup = Join-Path $root "dist/$name"
$hash = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
if ((Get-Content -LiteralPath "$setup.sha256" -Raw).Trim() -ne "$hash  $name") { throw 'SHA-256 inesperado.' }
$reg = 'HKCU:\Software\CupomAutomatico-QA\Uninstall'
if (Test-Path -LiteralPath $reg) { throw 'Registro de outro teste em uso. Confira antes de continuar.' }
$base = 'http://127.0.0.1:3334'
$socket = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,3334)
try { $socket.Start() } finally { $socket.Stop() }
$previous = @{}
foreach ($key in 'TEMP','TMP','PATH','LOCALAPPDATA') { $previous[$key] = [Environment]::GetEnvironmentVariable($key) }
$parent = [IO.Path]::GetTempPath()
$id = 'cupom-v3-' + [guid]::NewGuid().ToString('N')
$tempRoot=Join-Path $parent $id
$qa=Join-Path $tempRoot 'CupomAutomatico-QA'
$program=Join-Path $qa 'Programs\CupomAutomatico'
$launcher=Join-Path $program 'CupomAutomatico.exe'
$uninstaller=Join-Path $program 'Desinstalar.exe'
$runtime=Join-Path $program 'app\runtime\node.exe'
$licenseFile=Join-Path $program 'app\LICENSE.txt'
$licenseHash=(Get-FileHash -LiteralPath (Join-Path $root 'LICENSE.txt') -Algorithm SHA256).Hash
$profileDir=Join-Path $qa 'Perfil de avaliação'
$config=Join-Path $profileDir 'CupomAutomatico\data\config.json'
$shortcuts=@('Desktop\Cupom Automático.lnk','Start\Cupom Automático.lnk')
$client=$null
$owned=$false
$ok=$false
function Invoke-SetupCheck([string]$File,[int]$Expected=0) {
    $p=Start-Process -FilePath $File -ArgumentList '/S','/TESTE' -WindowStyle Hidden -PassThru -Wait
    if ($p.ExitCode -ne $Expected) { throw "Resultado inesperado $($p.ExitCode) em $File. Esperado $Expected." }
}
function Send-Local([string]$Route,[string]$Body) {
    Invoke-RestMethod -Uri "$base/api/$Route" -NoProxy -MaximumRedirection 0 -TimeoutSec 5 -ContentType 'application/json' -Method Post -Body $Body
}
function Get-LocalState {
    Invoke-RestMethod -Uri "$base/api/state" -NoProxy -MaximumRedirection 0 -TimeoutSec 5 -Headers @{'X-Cupom'='2'}
}
New-Item -ItemType Directory -Path $tempRoot | Out-Null
try {
    [void][IO.Directory]::CreateDirectory($profileDir)
    [IO.File]::WriteAllText((Join-Path $qa 'teste.ok'),'teste')
    $env:TEMP=$tempRoot
    $env:TMP=$tempRoot
    $env:LOCALAPPDATA=$profileDir
    $env:PATH="$env:WINDIR\System32;$env:WINDIR"
    if (Get-Command node.exe,npm.cmd -ErrorAction SilentlyContinue) { throw 'Node ou npm externos no PATH do teste.' }
    Invoke-SetupCheck $setup
    if (!(Test-Path -LiteralPath $launcher)) { throw 'Inicializador ausente no destino de teste.' }
    if ((Get-ItemProperty -LiteralPath $reg).DisplayVersion -ne $version) { throw 'Versao incorreta no registro.' }
    foreach ($shortcut in $shortcuts) {
        if (!(Test-Path -LiteralPath (Join-Path $qa $shortcut))) { throw "Atalho ausente $shortcut" }
    }
    if ((Test-Path -LiteralPath $config) -or (Test-Path -LiteralPath (Join-Path $program 'app\data'))) { throw 'Dados pessoais na instalacao.' }
    if ((Get-FileHash -LiteralPath $runtime).Hash -ne '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e') { throw 'Node divergente.' }
    Write-Output "OK - atalhos, registro e Node $(& $runtime --version) incluido. PATH sem Node e npm."
    foreach ($round in 1,2) {
        if (!(Test-Path -LiteralPath $licenseFile -PathType Leaf) -or !(Get-Item -LiteralPath $licenseFile).Length -or
            (Get-FileHash -LiteralPath $licenseFile -Algorithm SHA256).Hash -ne $licenseHash) {
            throw 'LICENSE.txt ausente, vazio ou diferente da origem.'
        }
        $client=Start-Process -FilePath $launcher -ArgumentList '--sem-navegador' -WindowStyle Hidden -PassThru
        $limit=[DateTime]::UtcNow.AddSeconds(35)
        do {
            Start-Sleep -Milliseconds 350
            if ($client.HasExited) { throw "Inicializador encerrou com codigo $($client.ExitCode)." }
            if ([DateTime]::UtcNow -gt $limit) { throw 'Servidor nao iniciou a tempo.' }
            try { $health=Invoke-RestMethod -Uri "$base/api/health" -NoProxy -TimeoutSec 2 -MaximumRedirection 0 } catch { $health=$null }
        } until ($health -and $health.instance -match '^[0-9a-f]{32}$')
        $children=@(Get-CimInstance -ClassName Win32_Process -Filter "ParentProcessId = $($client.Id) AND Name='node.exe'")
        if ($children.Count -ne 1 -or $children[0].ExecutablePath -ne $runtime) { throw 'Processo Node incorreto.' }
        $owned=$true
        $state=Get-LocalState
        if ($state.config.enabled -or $state.config.autoConnect -or $state.state.status -ne 'desconectado' -or $state.access.shopee -or $state.access.tiktok -or $state.saved.Count -or $state.config.magaluStore) { throw 'Estado inesperado no primeiro uso.' }
        if ($round -eq 1) {
            if ($state.config.amazonTag) { throw 'Tag inesperada no primeiro uso.' }
            if ((Invoke-WebRequest -Uri "$base/" -NoProxy -TimeoutSec 5).Content -notmatch 'v3\.0') { throw 'Painel incorreto.' }
            Invoke-SetupCheck $setup 10
            $null=Send-Local config '{"amazonTag":"exemplo-20"}'
        } elseif ($state.config.amazonTag -ne 'exemplo-20') { throw 'Dados perdidos depois da reinstalacao.' }
        $result=Send-Local convert '{"url":"https://www.amazon.com.br/dp/B012345678"}'
        if ($result.url -ne 'https://www.amazon.com.br/dp/B012345678?tag=exemplo-20') { throw 'Falha no teste sem rede.' }
        $null=Send-Local shutdown '{}'
        if (!$client.WaitForExit(12000)) { throw 'Tempo esgotado ao sair pelo painel.' }
        if ($client.ExitCode -ne 0) { throw "Falha ao sair pelo painel, codigo $($client.ExitCode)." }
        $owned=$false
        Write-Output "OK - abertura $round com o runtime incorporado, conversao e encerramento."
        if ($round -eq 1) { Invoke-SetupCheck $setup }
    }
    Invoke-SetupCheck $uninstaller
    foreach ($path in @($launcher,$runtime,$reg,$uninstaller,(Join-Path $program 'app')) + @($shortcuts | ForEach-Object { Join-Path $qa $_ })) {
        if (Test-Path -LiteralPath $path) { throw "Residuo da instalacao em $path" }
    }
    if ((Get-Content -LiteralPath $config -Raw | ConvertFrom-Json).amazonTag -ne 'exemplo-20') { throw 'Configuracao nao preservada.' }
    $ok=$true
    Write-Output 'OK - reinstalacao e desinstalacao preservaram a configuracao ficticia.'
} finally {
    if ($owned -and $client -and !$client.HasExited) {
        try { $null=Send-Local shutdown '{}'; [void]$client.WaitForExit(10000) } catch {}
    }
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key]) }
    $dir=Get-Item -LiteralPath $tempRoot -Force
    if ($ok -and $dir.FullName -eq [IO.Path]::GetFullPath((Join-Path $parent $id)) -and $dir.Name -eq $id -and !$dir.LinkType) {
        Remove-Item -LiteralPath $dir.FullName -Recurse -Force
    } else { Write-Output "Verifique a pasta de teste $tempRoot" }
}
