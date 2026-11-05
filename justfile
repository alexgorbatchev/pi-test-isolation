set dotenv-load := false

default:
    @just --list

setup:
    bun install --frozen-lockfile

run *args:
    bun --no-env-file src/cli.ts {{ args }}

run-ai *args:
    AGENT=1 bun --no-env-file src/cli.ts {{ args }}

fmt:
    bun run oxfmt
    just --fmt

fmt-check:
    bun run oxfmt --check
    just --fmt --check

lint:
    bun run oxlint --deny-warnings

typecheck:
    bun run tsc --noEmit

unused:
    bun run --bun ts-unused check tsconfig.json

test *args:
    bun --no-env-file src/cli.ts -- bun --no-env-file test --coverage {{ args }}

check: fmt-check lint typecheck unused test
