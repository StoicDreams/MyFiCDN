# potion-base-4M

`potion-base-4M.wuie` is [minishlab/potion-base-4M](https://huggingface.co/minishlab/potion-base-4M), a static embedding
model released under the MIT license (see its model card), with its weights stored as 8-bit numbers and its vocabulary.
`search/tools/export-model.py` writes it. It was picked on 2026-12-02 from a comparison on Ap Tul's and Task Proxy's pages:
combined with word search, it found the right page in the top 3 as often as the model twice its size.

`webui_search.js` and `webui_search_bg.wasm` are the `search` crate built for the browser by `PowerShell/BuildSearch.ps1`.
