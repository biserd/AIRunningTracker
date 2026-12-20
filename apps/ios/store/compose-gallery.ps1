# Compose new App Store layouts around whole, unmodified simulator captures.
# Requires Windows PowerShell 7 and the exported xcresult screenshot manifests.
param([Parameter(Mandatory)][string]$CaptureRoot,
      [Parameter(Mandatory)][string]$Output,
      [string]$EventCaptureRoot,
      [string[]]$Devices = @('phone','medium','ipad'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$matrix = @(
  @('ai-coach','AI RUNNING COACH','Ask about','your next run.','Simple Coach home'),
  @('marathon','MARATHON TRAINING','Build your','weekly base.','Progress overview'),
  @('half','HALF MARATHON','Adjust your','training week.','Plan move review'),
  @('short-races','5K AND 10K','Pick a goal','for race day.','Insights performance'),
  @('analytics','RUNNING ANALYTICS','Read your','training load.','Insights overview'),
  @('gps','GPS RUN TRACKER','Run with just','your iPhone.','Standalone live route'),
  @('strava','STRAVA RUNS','See what','got faster.','Personalized analysis_'),
  @('garmin','GARMIN CONNECT','Bring your','watch runs.','Run with connected Garmin'),
  @('race','RACE PREDICTOR','Estimate your','finish time.','Insights performance'),
  @('recovery','RECOVERY','Is today an','easy day?','Insights overview'),
  @('mileage','MONTHLY MILEAGE','See the miles','add up.','Progress monthly'),
  @('voice','VOICE COACH','Talk through','your training.','Simple Coach home'),
  @('year','YEAR IN REVIEW','Find your','halfway mark.','Direct recap destination'),
  @('dashboard','ACTIVITY CALENDAR','See your week','at a glance.','Contribution calendar')
)
function Brush($hex) { [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($hex)) }
function Write-Headline($g, $text, $face, $size, $color, $y, $limit) {
    $font = [Drawing.Font]::new($face, [single]$size, [Drawing.FontStyle]::Regular, [Drawing.GraphicsUnit]::Pixel)
    $brush = Brush $color
    try {
        $rect = $g.MeasureString($text,$font)
        if ($rect.Width -gt $limit) { throw "Text overflows: $text ($($rect.Width) > $limit)" }
        $g.DrawString($text, $font, $brush, [single](($g.VisibleClipBounds.Width-$rect.Width)/2), [single]$y)
    } finally { $font.Dispose(); $brush.Dispose() }
}
function Compose($asset,$out,$item,$w,$h) {
    # These XCUITest attachments were exported in sensor orientation.
    $landscape=$w -gt 2000 -and $item[4] -in @('Progress overview','Insights performance',
        'Insights overview','Run with connected Garmin','Progress monthly','Recap chapter 2','Contribution calendar')
    if ($landscape) { $w,$h=$h,$w }
    $canvas=[Drawing.Bitmap]::new($w,$h,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g=[Drawing.Graphics]::FromImage($canvas)
    $shot=[Drawing.Image]::FromFile($asset)
    $pad=$w -gt 2000
    try {
        if ($landscape) { $shot.RotateFlip([Drawing.RotateFlipType]::Rotate270FlipNone) }
        $g.Clear([Drawing.ColorTranslator]::FromHtml('#FFF5E6'))
        $g.SmoothingMode='AntiAlias'
        $g.TextRenderingHint='AntiAliasGridFit'
        $g.InterpolationMode='HighQualityBicubic'
        $ink='#241A15'
        $orange='#BA3D0A'
        $unit=$h/2868
        $label='RUN ANALYTICS    /    '+$item[1]
        Write-Headline $g $label 'Segoe UI Bold' (45*$unit) $orange (55*$unit) ($w*.96)
        $headline=if($pad){166}else{151}
        if ($landscape) {
            Write-Headline $g ($item[2]+' '+$item[3]) 'Segoe UI Black' (154*$unit) $ink (108*$unit) ($w*.96)
            $top=[int](360*$unit)
        } else {
            Write-Headline $g $item[2] 'Segoe UI Black' ($headline*$unit) $ink (116*$unit) ($w*.96)
            Write-Headline $g $item[3] 'Segoe UI Black' ($headline*$unit) $orange (270*$unit) ($w*.96)
            $top=[int](525*$unit)
        }
        $k=[Math]::Min(($w*.94)/$shot.Width,($h-$top-60*$unit)/$shot.Height)
        $sw=[int]($shot.Width*$k)
        $sh=[int]($shot.Height*$k)
        $left=[int](($w-$sw)/2)
        $rail=Brush '#ED581B'
        $dark=Brush $ink
        $g.FillRectangle($rail,0,[int]($top+$sh*.26),$w,$h)
        $g.FillRectangle($dark,$left-8,$top-8,$sw+16,$sh+16)
        $g.DrawImage($shot,$left,$top,$sw,$sh)
        $rail.Dispose()
        $dark.Dispose()
        $canvas.Save($out,[Drawing.Imaging.ImageFormat]::Png)
    } finally { $g.Dispose();$canvas.Dispose();$shot.Dispose() }
}

$root=(New-Item -ItemType Directory -Path $Output -Force).FullName
foreach($device in $Devices) {
    $type=if($device -eq 'ipad'){'iPad'}else{'iPhone'}
    $folder=if($device -eq 'medium'){'medium/native-insights-Medium iPhone'}else{"release/native-insights-$type"}
    $reference=[Drawing.Image]::FromFile((Resolve-Path "$CaptureRoot/approved/$device/01-$device.png"))
    $w=$reference.Width
    $h=$reference.Height
    $reference.Dispose()
    foreach($item in $matrix) {
        $item=$item.Clone()
        $dir="$CaptureRoot/$folder/ui-screenshots"
        if($item[0] -eq 'gps' -and $device -eq 'ipad'){ $item[2]='Review your'; $item[3]='route and pace.' }
        if($item[0] -eq 'year'){
            if ($EventCaptureRoot -and $device -ne 'phone'){
                $dir="$EventCaptureRoot/native-insights-$type/ui-screenshots"
            } else {
                $item[2]='Relive your'
                $item[3]='best month.'
                $item[4]='Recap chapter 2'
            }
        }
        $shots=(Get-Content -Raw "$dir/manifest.json" | ConvertFrom-Json).attachments
        $shot=$shots | Where-Object { $_.suggestedHumanReadableName.StartsWith($item[4]) -and !$_.isAssociatedWithFailure } | Select-Object -First 1
        if (!$shot) { throw "Capture required: $device $($item[4])" }
        Compose (Resolve-Path "$dir/$($shot.exportedFileName)").Path "$root/$($item[0])-$device.png" $item $w $h
    }
    "$device : $($matrix.Count) layouts, $w x $h or the corresponding landscape dimensions"
}
