#requires -Version 5.1
<#
  Renders the "Paraspara Diksha" emblem used as the Android launcher icon.
  Pure System.Drawing - no external image tools, no font installs.
  Output:
    android/art/logo-1024.png          master
    android/app/res/mipmap-*/...       launcher icon
    public/icon-paraspara-*.png        PWA / web copies
#>
Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$art  = Join-Path $root "android\art"
New-Item -ItemType Directory -Force -Path $art | Out-Null

$S  = 1024
$cx = $S / 2.0
$cy = $S / 2.0

$bmp = New-Object System.Drawing.Bitmap($S, $S, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g   = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

function C([int]$r, [int]$gg, [int]$b, [int]$a = 255) {
  return [System.Drawing.Color]::FromArgb($a, $r, $gg, $b)
}

# ---------------------------------------------------------------- background
$bgPath  = New-Object System.Drawing.Drawing2D.GraphicsPath
$bgPath.AddRectangle((New-Object System.Drawing.Rectangle(0, 0, $S, $S)))
$bgBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($bgPath)
$bgBrush.CenterColor    = (C 30 36 44)
$bgBrush.SurroundColors = @((C 3 4 6))
$bgBrush.CenterPoint    = (New-Object System.Drawing.PointF($cx, ($cy - 40)))
$g.FillRectangle($bgBrush, 0, 0, $S, $S)

# ---------------------------------------------------------------- brushes
function SilverBrush([single]$angle = 115) {
  $rect = New-Object System.Drawing.RectangleF(0, 0, $S, $S)
  $b = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, (C 252 253 255), (C 108 118 130), $angle)
  $blend = New-Object System.Drawing.Drawing2D.ColorBlend(7)
  $blend.Colors = @(
    (C 255 255 255), (C 186 196 206), (C 240 245 250), (C 112 122 134),
    (C 242 246 251), (C 164 174 185), (C 226 232 239)
  )
  $blend.Positions = @(0.0, 0.16, 0.34, 0.52, 0.7, 0.86, 1.0)
  $b.InterpolationColors = $blend
  return $b
}

$gold = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  (New-Object System.Drawing.RectangleF(0, 0, $S, $S)), (C 240 208 132), (C 146 108 40), 30)
$goldBlend = New-Object System.Drawing.Drawing2D.ColorBlend(5)
$goldBlend.Colors    = @((C 252 230 168), (C 208 166 86), (C 248 220 150), (C 164 120 46), (C 234 198 118))
$goldBlend.Positions = @(0.0, 0.28, 0.52, 0.78, 1.0)
$gold.InterpolationColors = $goldBlend

# ---------------------------------------------------------------- ribbon band
$bandMid  = 410.0     # centre line of the band
$bandWide = 116.0     # band thickness
$bandOut  = $bandMid + $bandWide / 2   # 468
$bandIn   = $bandMid - $bandWide / 2   # 352

# soft outer halo so the medallion detaches from the black field
$halo = New-Object System.Drawing.Drawing2D.GraphicsPath
$halo.AddEllipse([single]($cx - 500), [single]($cy - 500), 1000, 1000)
$haloPen = New-Object System.Drawing.Pen((C 190 200 214 26), 26)
$g.DrawEllipse($haloPen, [single]($cx - 500), [single]($cy - 500), 1000, 1000)

# the band itself: a wide silver stroke centred on $bandMid
$ringRect = New-Object System.Drawing.RectangleF(($cx - $bandMid), ($cy - $bandMid), ($bandMid * 2), ($bandMid * 2))
$ringPen  = New-Object System.Drawing.Pen((SilverBrush 128), [single]$bandWide)
$g.DrawEllipse($ringPen, $ringRect)

# rope twist: faint diagonal ribs across the band
$ribPen = New-Object System.Drawing.Pen((C 30 38 48 70), 3)
for ($i = 0; $i -lt 180; $i++) {
  $a1 = $i * 2.0
  $a2 = $a1 + 5.0
  $r1 = $a1 * [Math]::PI / 180
  $r2 = $a2 * [Math]::PI / 180
  $x1 = $cx + [Math]::Cos($r1) * ($bandIn + 2)
  $y1 = $cy + [Math]::Sin($r1) * ($bandIn + 2)
  $x2 = $cx + [Math]::Cos($r2) * ($bandOut - 2)
  $y2 = $cy + [Math]::Sin($r2) * ($bandOut - 2)
  $g.DrawLine($ribPen, [single]$x1, [single]$y1, [single]$x2, [single]$y2)
}

# gold trims on both edges of the band
$trim = New-Object System.Drawing.Pen($gold, 3.5)
$g.DrawEllipse($trim, [single]($cx - $bandOut), [single]($cy - $bandOut), [single]($bandOut * 2), [single]($bandOut * 2))
$g.DrawEllipse($trim, [single]($cx - $bandIn),  [single]($cy - $bandIn),  [single]($bandIn * 2),  [single]($bandIn * 2))

# inner medallion plate
$platePath = New-Object System.Drawing.Drawing2D.GraphicsPath
$platePath.AddEllipse([single]($cx - $bandIn), [single]($cy - $bandIn), [single]($bandIn * 2), [single]($bandIn * 2))
$plateBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($platePath)
$plateBrush.CenterColor    = (C 15 19 24)
$plateBrush.SurroundColors = @((C 2 3 5))
$g.FillPath($plateBrush, $platePath)

# ---------------------------------------------------------------- arc text
# Text placed on an arc. $Upright = $true makes glyphs sit on the inside of the
# arc reading normally (used for the name at the bottom); $false is coin style
# with the tops of the letters pointing away from the centre (ring words).
function Get-CharWidths([string]$Text, [System.Drawing.Font]$Font) {
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.FormatFlags = [System.Drawing.StringFormatFlags]::MeasureTrailingSpaces
  $widths = @()
  foreach ($ch in $Text.ToCharArray()) {
    $w = $g.MeasureString([string]$ch, $Font, 10000, $fmt).Width
    $widths += [Math]::Max(6.0, $w * 0.80)
  }
  return $widths
}

function Draw-ArcText {
  param(
    [string]$Text,
    [double]$Radius,
    [double]$CenterDeg,
    [double]$FontSize,
    [bool]$Upright = $false,
    [string]$FontName = "Palatino Linotype",
    [System.Drawing.Brush]$Brush = $null,
    [switch]$Shadow
  )
  if (-not $Brush) { $Brush = SilverBrush 90 }
  $font = New-Object System.Drawing.Font($FontName, [single]$FontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fmt  = New-Object System.Drawing.StringFormat
  $fmt.Alignment     = [System.Drawing.StringAlignment]::Center
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center

  $widths = Get-CharWidths $Text $font
  $total  = ($widths | Measure-Object -Sum).Sum
  $sweep  = ($total / $Radius) * 180.0 / [Math]::PI

  # upright text is laid out with decreasing angle so it reads left to right
  $dir    = if ($Upright) { -1.0 } else { 1.0 }
  $angle  = $CenterDeg - $dir * $sweep / 2.0
  $acc    = 0.0

  for ($i = 0; $i -lt $Text.Length; $i++) {
    $mid   = $acc + $widths[$i] / 2.0
    $a     = $angle + $dir * (($mid / $Radius) * 180.0 / [Math]::PI)
    $acc  += $widths[$i]

    $st = $g.Save()
    $g.TranslateTransform([single]$cx, [single]$cy)
    if ($Upright) {
      $g.RotateTransform([single]($a - 90))
      $g.TranslateTransform(0, [single]$Radius)
    } else {
      $g.RotateTransform([single]($a + 90))
      $g.TranslateTransform(0, [single](-$Radius))
    }
    if ($Shadow) {
      $g.DrawString([string]$Text[$i], $font, (New-Object System.Drawing.SolidBrush((C 0 0 0 170))), 2.5, 3.5, $fmt)
    }
    $g.DrawString([string]$Text[$i], $font, $Brush, 0, 0, $fmt)
    $g.Restore($st)
  }
  $font.Dispose()
}

# ribbon words: tops of the letters face outwards, like a struck medallion
Draw-ArcText -Text "Trust"       -Radius 424 -CenterDeg -90  -FontSize 86 -Shadow
Draw-ArcText -Text "Commitment"  -Radius 424 -CenterDeg -150 -FontSize 54 -Shadow
Draw-ArcText -Text "Everything"  -Radius 424 -CenterDeg -30  -FontSize 54 -Shadow

# ---------------------------------------------------------------- pen nibs
function Draw-Nib {
  param([double]$AngleDeg, [double]$Radius, [double]$NibAngle, [double]$Scale = 1.0)
  $rad = $AngleDeg * [Math]::PI / 180
  $x = $cx + [Math]::Cos($rad) * $Radius
  $y = $cy + [Math]::Sin($rad) * $Radius

  $st = $g.Save()
  $g.TranslateTransform([single]$x, [single]$y)
  $g.RotateTransform([single]$NibAngle)
  $g.ScaleTransform([single]$Scale, [single]$Scale)

  $nib = New-Object System.Drawing.Drawing2D.GraphicsPath
  $nib.AddBezier(0, 96, -30, 54, -38, 6, -30, -78)
  $nib.AddLine(-30, -78, 30, -78)
  $nib.AddBezier(30, -78, 38, 6, 30, 54, 0, 96)
  $nib.CloseFigure()

  $g.FillPath((SilverBrush 100), $nib)
  $g.DrawPath((New-Object System.Drawing.Pen($gold, 2.4)), $nib)

  # breather hole + slit
  $g.FillEllipse((New-Object System.Drawing.SolidBrush((C 8 10 14))), -9, -26, 18, 18)
  $g.DrawEllipse((New-Object System.Drawing.Pen((C 70 78 88), 2)), -9, -26, 18, 18)
  $g.DrawLine((New-Object System.Drawing.Pen((C 12 16 22), 3.4)), 0, -8, 0, 84)

  # collar behind the blade
  $bandRect = New-Object System.Drawing.RectangleF(-32, -112, 64, 40)
  $band = New-Object System.Drawing.Drawing2D.LinearGradientBrush($bandRect, (C 240 245 250), (C 96 106 118), 90)
  $g.FillRectangle($band, -32, -112, 64, 38)
  $g.DrawRectangle((New-Object System.Drawing.Pen($gold, 2)), -32, -112, 64, 38)

  $g.Restore($st)
}

# two nibs low on the band (the quarters the words leave free), blades towards centre
Draw-Nib -AngleDeg 155 -Radius 404 -NibAngle -114 -Scale 0.58
Draw-Nib -AngleDeg  25 -Radius 404 -NibAngle  114 -Scale 0.58

# ---------------------------------------------------------------- central E
$eState = $g.Save()
$g.TranslateTransform([single]$cx, [single]($cy + 10))
$g.RotateTransform(-5)
$eFont = New-Object System.Drawing.Font("Segoe Script", [single]330, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$eFmt  = New-Object System.Drawing.StringFormat
$eFmt.Alignment     = [System.Drawing.StringAlignment]::Center
$eFmt.LineAlignment = [System.Drawing.StringAlignment]::Center

$ePath = New-Object System.Drawing.Drawing2D.GraphicsPath
$ePath.AddString("E", $eFont.FontFamily, [int][System.Drawing.FontStyle]::Bold, 330,
  (New-Object System.Drawing.PointF(0, 0)), $eFmt)

# shadow -> gold rim -> silver face
$sh = $g.Save()
$g.TranslateTransform(8, 10)
$g.FillPath((New-Object System.Drawing.SolidBrush((C 0 0 0 160))), $ePath)
$g.Restore($sh)
$g.DrawPath((New-Object System.Drawing.Pen($gold, 15)), $ePath)
$g.FillPath((SilverBrush 118), $ePath)
$g.DrawPath((New-Object System.Drawing.Pen((C 255 255 255 80), 2)), $ePath)
$g.Restore($eState)

# ---------------------------------------------------------------- bottom name
Draw-ArcText -Text "Eerakshiyathiswar" -Radius 292 -CenterDeg 90 -FontSize 50 -Upright $true -FontName "Palatino Linotype"

# ---------------------------------------------------------------- save master
$master = Join-Path $art "logo-1024.png"
$bmp.Save($master, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()

# ---------------------------------------------------------------- launcher icons
$sizes = [ordered]@{ "mdpi" = 48; "hdpi" = 72; "xhdpi" = 96; "xxhdpi" = 144; "xxxhdpi" = 192 }
$resRoot = Join-Path $root "android\app\res"
$src = [System.Drawing.Image]::FromFile($master)
foreach ($k in $sizes.Keys) {
  $dir = Join-Path $resRoot ("mipmap-" + $k)
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $n   = $sizes[$k]
  $out = New-Object System.Drawing.Bitmap($n, $n)
  $og  = [System.Drawing.Graphics]::FromImage($out)
  $og.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $og.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $og.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $og.DrawImage($src, 0, 0, $n, $n)
  $og.Dispose()
  $out.Save((Join-Path $dir "ic_launcher.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
}

# round icon variants (Android adaptive/legacy round)
$roundMask = New-Object System.Drawing.Drawing2D.GraphicsPath
$roundMask.AddEllipse(0, 0, 1024, 1024)
$src2 = [System.Drawing.Image]::FromFile($master)
foreach ($k in $sizes.Keys) {
  $dir = Join-Path $resRoot ("mipmap-" + $k)
  $n   = $sizes[$k]
  $out = New-Object System.Drawing.Bitmap($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $og  = [System.Drawing.Graphics]::FromImage($out)
  $og.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $og.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $scale = $n / 1024.0
  $og.ScaleTransform($scale, $scale)
  $mask = New-Object System.Drawing.Drawing2D.GraphicsPath
  $mask.AddEllipse(0, 0, 1024, 1024)
  $og.SetClip($mask)
  $og.DrawImage($src2, 0, 0, 1024, 1024)
  $og.Dispose()
  $out.Save((Join-Path $dir "ic_launcher_round.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
}
$src.Dispose()

# ---------------------------------------------------------------- web copies
$webSizes = [ordered]@{ "icon-paraspara-512.png" = 512; "icon-paraspara-192.png" = 192 }
$src3 = [System.Drawing.Image]::FromFile($master)
foreach ($name in $webSizes.Keys) {
  $n   = $webSizes[$name]
  $out = New-Object System.Drawing.Bitmap($n, $n)
  $og  = [System.Drawing.Graphics]::FromImage($out)
  $og.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $og.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $og.DrawImage($src3, 0, 0, $n, $n)
  $og.Dispose()
  $out.Save((Join-Path $root ("public\" + $name)), [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
}
$src3.Dispose()

Write-Host "Emblem rendered: $master"
Get-ChildItem (Join-Path $resRoot "mipmap-xxxhdpi") | Select-Object Name, Length
