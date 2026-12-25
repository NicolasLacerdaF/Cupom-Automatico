#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Destino)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing

function New-ImagemMarca([int]$Tamanho) {
    # Mesma geometria de public/mark.svg, em uma grade de 40 por 40.
    $lado = $Tamanho * 4
    $formato = [Drawing.Imaging.PixelFormat]::Format32bppArgb
    $grande = [Drawing.Bitmap]::new($lado, $lado, $formato)
    $grafico = [Drawing.Graphics]::FromImage($grande)
    $fundo = [Drawing.Drawing2D.GraphicsPath]::new()
    $corrente = [Drawing.Drawing2D.GraphicsPath]::new()
    $roxo = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(81,70,217))
    $traco = [Drawing.Pen]::new([Drawing.Color]::White, 3.1)
    try {
        $grafico.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $grafico.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
        $grafico.ScaleTransform($lado / 40.0, $lado / 40.0)
        $fundo.AddArc(0,0,24,24,180,90)
        $fundo.AddArc(16,0,24,24,270,90)
        $fundo.AddArc(16,16,24,24,0,90)
        $fundo.AddArc(0,16,24,24,90,90)
        $fundo.CloseFigure()
        $grafico.FillPath($roxo, $fundo)

        # O SVG ajusta o raio de cada semicírculo à distância entre as pontas.
        $r = [Math]::Sqrt(50)
        $corrente.AddLine(17,14,19,12)
        $corrente.AddArc([Drawing.RectangleF]::new(24-$r,17-$r,2*$r,2*$r),225,180)
        $corrente.AddLine(29,22,27,24)
        $corrente.StartFigure()
        $corrente.AddLine(23,26,21,28)
        $corrente.AddArc([Drawing.RectangleF]::new(16-$r,23-$r,2*$r,2*$r),45,180)
        $corrente.AddLine(11,18,13,16)
        $traco.StartCap = $traco.EndCap = [Drawing.Drawing2D.LineCap]::Round
        $traco.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
        $grafico.DrawPath($traco, $corrente)
        $traco.Color = [Drawing.Color]::FromArgb(187,255,213)
        $grafico.DrawLine($traco, [single]15.5,[single]24.5,[single]24.5,[single]15.5)

        $imagem = [Drawing.Bitmap]::new($Tamanho, $Tamanho, $formato)
        $saida = [Drawing.Graphics]::FromImage($imagem)
        $atributos = [Drawing.Imaging.ImageAttributes]::new()
        try {
            $saida.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $saida.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
            $atributos.SetWrapMode([Drawing.Drawing2D.WrapMode]::TileFlipXY)
            $area = [Drawing.Rectangle]::new(0,0,$Tamanho,$Tamanho)
            $saida.DrawImage($grande, $area, 0,0,$lado,$lado, [Drawing.GraphicsUnit]::Pixel, $atributos)
            return $imagem
        } catch {
            $imagem.Dispose()
            throw
        } finally {
            $atributos.Dispose()
            $saida.Dispose()
        }
    } finally {
        $traco.Dispose()
        $roxo.Dispose()
        $corrente.Dispose()
        $fundo.Dispose()
        $grafico.Dispose()
        $grande.Dispose()
    }
}

function New-RecursoIcone([int]$Tamanho) {
    # DIB BGRA de 32 bits, linhas de baixo para cima e máscara AND alinhada em DWORD.
    $imagem = New-ImagemMarca $Tamanho
    $memoria = [IO.MemoryStream]::new()
    $escritor = [IO.BinaryWriter]::new($memoria)
    try {
        $bytesLinha = $Tamanho * 4
        $bytesMascara = [int][Math]::Ceiling($Tamanho / 32.0) * 4
        $linha = [byte[]]::new($bytesLinha)
        $mascara = [byte[]]::new($bytesMascara * $Tamanho)
        $escritor.Write([int]40)
        $escritor.Write($Tamanho)
        $escritor.Write([int](2 * $Tamanho))
        $escritor.Write([uint16]1)
        $escritor.Write([uint16]32)
        $escritor.Write([int]0)
        $escritor.Write([int]($bytesLinha * $Tamanho))
        $escritor.Write([byte[]]::new(16))
        $area = [Drawing.Rectangle]::new(0,0,$Tamanho,$Tamanho)
        $bits = $imagem.LockBits($area, [Drawing.Imaging.ImageLockMode]::ReadOnly, $imagem.PixelFormat)
        try {
            for ($y = 0; $y -lt $Tamanho; $y++) {
                $origem = [IntPtr]::Add($bits.Scan0, ($Tamanho - 1 - $y) * $bits.Stride)
                [Runtime.InteropServices.Marshal]::Copy($origem, $linha, 0, $bytesLinha)
                $escritor.Write($linha)
                for ($x = 0; $x -lt $Tamanho; $x++) {
                    if ($linha[4 * $x + 3] -eq 0) {
                        $offset = $y * $bytesMascara + ($x -shr 3)
                        $mascara[$offset] = $mascara[$offset] -bor (128 -shr ($x -band 7))
                    }
                }
            }
        } finally { $imagem.UnlockBits($bits) }
        $escritor.Write($mascara)
        return ,$memoria.ToArray()
    } finally {
        $escritor.Dispose()
        $memoria.Dispose()
        $imagem.Dispose()
    }
}

$caminho = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destino)
if ([IO.Path]::GetExtension($caminho) -ne '.ico') { throw 'Escolha um arquivo .ico.' }
$tamanhos = @(16,24,32,48,64,128,256)
$recursos = [Collections.Generic.List[byte[]]]::new()
foreach ($tamanho in $tamanhos) { $recursos.Add((New-RecursoIcone $tamanho)) }
$arquivo = [IO.BinaryWriter]::new([IO.File]::Create($caminho))
try {
    $arquivo.Write([uint16]0)
    $arquivo.Write([uint16]1)
    $arquivo.Write([uint16]$recursos.Count)
    $offset = 6 + 16 * $recursos.Count
    for ($i = 0; $i -lt $recursos.Count; $i++) {
        $lado = [byte]($tamanhos[$i] -band 255) # O valor zero representa 256.
        $arquivo.Write($lado)
        $arquivo.Write($lado)
        $arquivo.Write([uint16]0)
        $arquivo.Write([uint16]1)
        $arquivo.Write([uint16]32)
        $arquivo.Write([int]$recursos[$i].Length)
        $arquivo.Write([int]$offset)
        $offset += $recursos[$i].Length
    }
    foreach ($recurso in $recursos) { $arquivo.Write($recurso) }
} finally { $arquivo.Dispose() }
