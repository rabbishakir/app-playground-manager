# Links a playground project to its own private GitHub repo.
# Run from this PC:  link-project.ps1 my-app
# Needs: the "playground" SSH shortcut and a signed-in GitHub CLI (gh).
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$')]
  [string]$Slug
)
$ErrorActionPreference = 'Stop'
function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "$step failed" } }

$login = gh api user --jq .login; Assert-Ok 'GitHub sign-in'
$id = gh api user --jq .id; Assert-Ok 'GitHub sign-in'
$repo = "$login/$Slug"

$pub = ssh playground playground-git key $Slug; Assert-Ok 'Creating the server key'
$keyBody = ($pub -split ' ')[1]

$names = gh repo list $login --limit 1000 --json name --jq '.[].name'; Assert-Ok 'Listing your repos'
if ($names -contains $Slug) {
  $linked = (gh repo deploy-key list -R $repo --json key --jq '.[].key') -join "`n"; Assert-Ok 'Reading repo keys'
  $empty = gh repo view $repo --json isEmpty --jq .isEmpty; Assert-Ok 'Reading the repo'
  if (-not $linked.Contains($keyBody) -and $empty -ne 'true') {
    throw "https://github.com/$repo already exists and is not this project's repo. Nothing was changed."
  }
} else {
  gh repo create $repo --private | Out-Null; Assert-Ok 'Creating the repo'
  $linked = ''
}

if (-not $linked.Contains($keyBody)) {
  $tmp = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllText($tmp, "$pub`n")
  gh repo deploy-key add $tmp -R $repo --title playground-server --allow-write
  Remove-Item $tmp
  Assert-Ok 'Adding the key to the repo'
}

ssh playground playground-git push $Slug $login $login "$id+$login@users.noreply.github.com"; Assert-Ok 'Push'
Write-Host "Linked: https://github.com/$repo"
