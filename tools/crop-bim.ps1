# 피그마에서 내보낸 화면(PNG)을 잘라 assets\bim 에 넣습니다.
# 사용: figma-export 폴더에 PNG를 넣고 "그림가져오기.bat" 실행. 파일 이름은 피그마 프레임 이름 그대로 두세요(@2x가 붙어도 됩니다).
param([string]$Source)
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
if (-not $Source) { $Source = Join-Path $root 'figma-export' }
$out = Join-Path $root 'assets\bim'
New-Item -ItemType Directory -Force $out, $Source | Out-Null

# 저장 이름, 프레임 이름, 프레임(1920x1080) 안의 x, y, 너비, 높이. 너비 0 = 파일 전체
$list = @(
  @('plan-model',   'BIM 모델링2 (평면도)', 114,342,827,432),
  @('plan-draw',    'BIM 모델링2 (평면도)', 1005,243,809,563),
  @('sec-model',    'BIM 모델링2 (단면도)', 57,301,894,448),
  @('sec-draw',     'BIM 모델링2 (단면도)', 999,235,826,579),
  @('clash',        'BIM 모델링2 (간섭검토)', 96,273,927,504),
  @('clash-report', 'BIM 모델링2 (간섭검토)', 1040,260,445,354),
  @('clash-wall',   'BIM 모델링2 (간섭검토)', 1462,307,372,462),
  @('clash-dlg1',   'BIM 모델링2 (간섭검토)', 1040,630,205,139),
  @('clash-dlg2',   'BIM 모델링2 (간섭검토)', 1263,694,181,75),
  @('arch-model',   'BIM 모델링 상세 [건축]', 57,310,894,460),
  @('arch-data',    'image 211', 0,0,0,0),
  @('struct-model', 'BIM 모델링 상세 [구조]', 57,310,894,460),
  @('struct-1',     'BIM 모델링 상세 [구조]', 1006,261,401,216),
  @('struct-2',     'BIM 모델링 상세 [구조]', 1417,261,400,216),
  @('struct-3',     'BIM 모델링 상세 [구조]', 1007,488,399,216),
  @('struct-4',     'BIM 모델링 상세 [구조]', 1416,488,401,216),
  @('mech-model',   'BIM 모델링 상세 [기계]', 57,310,894,460),
  @('mech-1',       'BIM 모델링 상세 [기계]', 1004,255,405,216),
  @('mech-2',       'BIM 모델링 상세 [기계]', 1414,255,404,216),
  @('mech-3',       'BIM 모델링 상세 [기계]', 1004,478,405,216),
  @('mech-4',       'BIM 모델링 상세 [기계]', 1414,478,405,216),
  @('fire',         'BIM 모델링 상세 [소방]', 0,216,993,676, @(908,863,114,29)),
  @('elec',         'BIM 모델링 상세 [전기]', 234,162,1262,649),
  @('site',         'BIM 모델링 상세 [대지]', 181,137,1567,806, @(903,866,114,29)),
  @('sys-mep',      'BIM 모델링1_모션 이후', 1154,79,549,282),
  @('sys-fire',     'BIM 모델링1_모션 이후', 1037,354,690,390),
  @('sys-elec',     'BIM 모델링1_모션 이후', 1094,740,634,314),
  @('forma-1a',     '환경분석 Autodesk Forma', 118,402,461,224),
  @('forma-1b',     '환경분석 Autodesk Forma', 118,634,462,224),
  @('forma-2a',     '환경분석 Autodesk Forma', 746,407,458,224),
  @('forma-2b',     '환경분석 Autodesk Forma', 746,639,458,224),
  @('forma-3a',     '환경분석 Autodesk Forma', 1371,407,459,224),
  @('forma-3b',     '환경분석 Autodesk Forma', 1371,639,459,224)
)

$files = Get-ChildItem -LiteralPath $Source -Filter *.png -Recurse
$done = 0; $missing = @{}
foreach ($item in $list) {
  $name, $frame, $x, $y, $w, $h, $erase = $item
  $file = $files | Where-Object { ($_.BaseName -replace '(@\d+x| \(\d\))$', '') -eq $frame } | Sort-Object Length -Descending | Select-Object -First 1
  if (-not $file) { $missing[$frame] = $true; continue }
  $img = [System.Drawing.Image]::FromFile($file.FullName)
  if ($w -eq 0) { $rect = New-Object System.Drawing.Rectangle 0, 0, $img.Width, $img.Height }
  else {
    $k = $img.Width / 1920
    $rect = New-Object System.Drawing.Rectangle ([int]($x * $k)), ([int]($y * $k)), ([int]($w * $k)), ([int]($h * $k))
    $rect.Intersect((New-Object System.Drawing.Rectangle 0, 0, $img.Width, $img.Height))
  }
  # 가장 긴 변은 1600px까지만 (렉 방지)
  $s = [Math]::Min(1, 1600 / [Math]::Max($rect.Width, $rect.Height))
  $bmp = New-Object System.Drawing.Bitmap ([int]($rect.Width * $s)), ([int]($rect.Height * $s))
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height), $rect, 'Pixel')
  # 그림 위에 겹친 설명 글자는 흰색으로 지움
  if ($erase) { $e = $k * $s; $g.FillRectangle([System.Drawing.Brushes]::White, [single](($erase[0] - $x - 10) * $e), [single](($erase[1] - $y - 6) * $e), [single](($erase[2] + 20) * $e), [single](($erase[3] + 12) * $e)) }
  $bmp.Save((Join-Path $out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $img.Dispose(); $done++
}
Write-Host "그림 $done 개를 넣었습니다."
if ($missing.Count) { Write-Host '폴더에 없는 파일:'; $missing.Keys | ForEach-Object { Write-Host "  $_.png" } }
