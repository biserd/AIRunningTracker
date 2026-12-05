param([string]$Origin = "https://aitracker.run", [int]$StageShard = -1)
$ErrorActionPreference = "Stop"
$releaseSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
if ($Origin -like 'https://aitracker-api-staging.*' -and $StageShard -in @(0,1)) {
  $releaseSession.Cookies.Add([uri]$Origin, [System.Net.Cookie]::new("cf_migration_shard", [string]$StageShard, "/"))
}
function Get-ReleasePath($route, $allowError = $false) {
  return Invoke-WebRequest -Uri "$Origin/$($route.TrimStart('/'))" -WebSession $releaseSession -UseBasicParsing -TimeoutSec 15 -SkipHttpError:$allowError
}
function Get-ReleaseText($route) {
  $response = Get-ReleasePath $route
  if ($response.Content -is [byte[]]) { return [Text.Encoding]::UTF8.GetString($response.Content) }
  return [string]$response.Content
}
$page = Get-ReleasePath "/year-in-review"
$entry = [regex]::Match($page.Content,'<script[^>]+src="(/assets/index-[\w-]+\.js)"').Groups[1].Value
if (!$entry) { throw "No bootstrap asset found." }
$bootstrap = Get-ReleaseText $entry
$spa = [regex]::Match($bootstrap,'\bspa-entry-[\w-]+\.js').Value
$spaJs = if ($spa) { Get-ReleaseText "/assets/$spa" } else { $bootstrap }
$recap = [regex]::Match($spaJs,'\byear-in-review-[\w-]+\.js').Value
if (!$recap) { throw "No recap chunk was linked by the live app." }
$js = Get-ReleaseText "/assets/$recap"
$private = Get-ReleasePath "/api/runs/year-in-review" $true
$editorial = Get-ReleasePath "/api/runs/year-review-editorial" $true
$art = Get-ReleasePath "/year-review-dusk-v1.jpg" $true
$cities = @("new-york","london","san-francisco","tokyo") | ForEach-Object {
  $cityAsset = Get-ReleasePath "/year-review-$_-v1.jpg" $true
  $cityAsset.StatusCode -eq 200 -and $cityAsset.Headers['Content-Type'] -match 'image/jpeg' -and $cityAsset.RawContentLength -gt 70000
}
$finder = Get-ReleasePath "/tools/shoe-finder" $true
$landing = Get-ReleasePath "/" $true
$result = [pscustomobject]@{
  HTTP = $page.StatusCode
  Bundle = $recap
  StoryAndPoster = ($js.Contains("You kept showing up.") -and $js.Contains("Explore the numbers") -and $js.Contains("Download PNG") -and $js.Contains("1350") -and $js.Contains("1920") -and $js.Contains("useLayoutEffect"))
  PrivateApiSignedOut = $private.StatusCode
  EditorialSignedOut = $editorial.StatusCode
  Artwork = ($art.StatusCode -eq 200 -and $art.Headers['Content-Type'] -match 'image/jpeg' -and $art.RawContentLength -gt 100000)
  CityArtwork = ($cities.Count -eq 4 -and $cities -notcontains $false -and $js.Contains("Artwork city") -and $js.Contains("Everest") -and $js.Contains("self-reported"))
  NoIndex = $page.Headers['X-Robots-Tag']
  ShoeFinderPreserved = ($finder.StatusCode -eq 200 -and $finder.Content.Contains('See an example shortlist'))
  HomepageRecapLink = ($landing.StatusCode -eq 200 -and $landing.Content.Contains('/year-in-review'))
}
$result | ConvertTo-Json -Compress
if (!$result.StoryAndPoster -or $result.PrivateApiSignedOut -ne 401 -or $result.EditorialSignedOut -ne 401 -or !$result.Artwork -or !$result.CityArtwork -or !$result.ShoeFinderPreserved -or !$result.HomepageRecapLink) { exit 2 }
exit 0
