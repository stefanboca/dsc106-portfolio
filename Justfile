default:
  @just --choose

update-loc:
  nix develop -c pnpm elocuent -d . -o meta/loc.csv --spaces 2
