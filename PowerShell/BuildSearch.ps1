<#
.SYNOPSIS
Builds the search crate (search/) for the browser into cdn/webui/search, where webui-site-search loads it.

.DESCRIPTION
Publish.ps1 runs it before minifying, so the committed WebAssembly always matches the crate's source. The model file,
cdn/webui/search/potion-base-4M.wuie, is written by search/tools/export-model.py, and only changes with the model.
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (-not (Get-Command wasm-pack -ErrorAction SilentlyContinue)) {
    throw 'Building the search engine needs wasm-pack. Install it with: cargo install wasm-pack'
}
Push-Location (Join-Path $root 'search')
try {
    $global:LASTEXITCODE = 0
    wasm-pack build --release --target web --out-dir pkg --no-pack
    if ($LASTEXITCODE) { throw "wasm-pack failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}
$target = Join-Path $root 'cdn/webui/search'
New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item (Join-Path $root 'search/pkg/webui_search.js') $target -Force
Copy-Item (Join-Path $root 'search/pkg/webui_search_bg.wasm') $target -Force
