#!/usr/bin/env bash
# AGENTS.md (instrukce pro Codex) jsou symlinky na CLAUDE.md ve stejném adresáři — needitují se,
# upravuje se jen CLAUDE.md. Kontrola chytí symlink nahrazený běžným souborem (editor, Windows
# bez core.symlinks) i změněný cíl, aby se obsah tiše nerozešel.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
fail=0
for f in AGENTS.md backend/AGENTS.md frontend/AGENTS.md mobile/AGENTS.md; do
  entry=$(git ls-files -s -- "$f")
  if [[ -z "$entry" ]]; then echo "$f: chybí v gitu"; fail=1; continue; fi
  mode=${entry%% *}
  if [[ "$mode" != "120000" ]]; then echo "$f: není symlink (mode $mode) — uprav CLAUDE.md, ne AGENTS.md"; fail=1; continue; fi
  target=$(git cat-file -p "$(git rev-parse ":$f")")
  if [[ "$target" != "CLAUDE.md" ]]; then echo "$f: ukazuje na '$target', má na CLAUDE.md"; fail=1; fi
done
[[ $fail -eq 0 ]] && echo "AGENTS.md symlinky v pořádku."
exit $fail
