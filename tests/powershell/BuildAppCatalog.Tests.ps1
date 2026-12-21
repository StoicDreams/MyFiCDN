# PowerShell/BuildAppCatalog.ps1, which lists Task Proxy's releases (apps.json) and writes the app's updates (update.json)
# from the release folders on the CDN. It runs on a copy of the script beside release folders made up in a temporary
# folder, never in this repo, and GitHub's answers for the release notes are stood in for, so nothing reaches the network.

BeforeAll {
    $script = Join-Path $PSScriptRoot '..' '..' 'PowerShell' 'BuildAppCatalog.ps1'
    $temps = [System.Collections.Generic.List[string]]::new()

    # A copy of the script at <temp>/PowerShell, with the release files at <temp>/cdn/apps/task-proxy/<files>, each a
    # file holding its own name; `signed` ones get a .sig beside them
    function New-Catalog([string[]]$Files, [string[]]$Signed) {
        $dir = Join-Path ([System.IO.Path]::GetTempPath()) ("catalog-" + [guid]::NewGuid().ToString('N'))
        $temps.Add($dir)
        New-Item -ItemType Directory -Force -Path (Join-Path $dir 'PowerShell') | Out-Null
        Copy-Item -LiteralPath $script -Destination (Join-Path $dir 'PowerShell' 'BuildAppCatalog.ps1')
        $root = Join-Path $dir 'cdn' 'apps' 'task-proxy'
        foreach ($file in $Files) {
            $path = Join-Path $root $file
            New-Item -ItemType Directory -Force -Path (Split-Path $path -Parent) | Out-Null
            Set-Content -LiteralPath $path -Value $file -NoNewline
            if ($Signed -contains $file) { Set-Content -LiteralPath "$path.sig" -Value "signature of $file" -NoNewline }
        }
        $dir
    }
}

AfterAll { foreach ($dir in $temps) { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue } }

Describe 'BuildAppCatalog.ps1' {
    BeforeEach {
        # (GitHub's tags and comparisons, for the release notes: none, as when it can't be reached)
        Mock Invoke-RestMethod { throw 'No network in a test.' }
    }

    It "a release's MSI is offered to copies installed for everyone, and the per-user installer to the rest" {
        $win = 'win/2.3.4/nsis/Task Proxy_2.3.4_x64-setup.exe', 'win/2.3.4/msi/Task Proxy_2.3.4_x64_en-US.msi'
        $dir = New-Catalog -Files $win -Signed $win
        & (Join-Path $dir 'PowerShell' 'BuildAppCatalog.ps1') 3>$null 6>$null
        $update = Get-Content -LiteralPath (Join-Path $dir 'cdn' 'apps' 'task-proxy' 'update.json') -Raw | ConvertFrom-Json
        $update.version | Should -Be '2.3.4'
        $update.platforms.'windows-x86_64'.url | Should -BeLike '*/win/2.3.4/nsis/Task%20Proxy_2.3.4_x64-setup.exe'
        $update.platforms.'windows-x86_64'.signature | Should -BeExactly 'signature of win/2.3.4/nsis/Task Proxy_2.3.4_x64-setup.exe'
        $update.platforms.'windows-x86_64-msi'.url | Should -BeLike '*/win/2.3.4/msi/Task%20Proxy_2.3.4_x64_en-US.msi'
        $update.platforms.'windows-x86_64-msi'.signature | Should -BeExactly 'signature of win/2.3.4/msi/Task Proxy_2.3.4_x64_en-US.msi'
    }

    It 'an MSI with no signature is never offered as an update' {
        $win = 'win/2.3.4/nsis/Task Proxy_2.3.4_x64-setup.exe', 'win/2.3.4/msi/Task Proxy_2.3.4_x64_en-US.msi'
        $dir = New-Catalog -Files $win -Signed $win[0]
        & (Join-Path $dir 'PowerShell' 'BuildAppCatalog.ps1') 3>$null 6>$null
        $update = Get-Content -LiteralPath (Join-Path $dir 'cdn' 'apps' 'task-proxy' 'update.json') -Raw | ConvertFrom-Json
        $update.platforms.'windows-x86_64'.url | Should -BeLike '*-setup.exe'
        $update.platforms.PSObject.Properties.Name | Should -Not -Contain 'windows-x86_64-msi'
    }
}
