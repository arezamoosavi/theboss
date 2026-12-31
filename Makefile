override VERCEL_STAGE := artifacts/vercel-app
PRODUCTION_DOMAIN ?= theboss-xi.vercel.app
LOCAL_URL := http://127.0.0.1:43169

.PHONY: help local run build deploy add-vercel-secret

help:
	@printf '%s\n' \
	  'make local              Build and run the Vercel package at $(LOCAL_URL) (also make run or make local run)' \
	  'make build              Build, stage and verify the prebuilt Vercel package locally' \
	  'make deploy             Rebuild, verify and deploy to Vercel production' \
	  'make add-vercel-secret  Prompt for a production secret (OVERWRITE=1 to replace)'

run: local
	@:

local: build
	@if curl --noproxy '*' -fsI --max-time 1 "$(LOCAL_URL)/" | grep -qi '^X-Daymark-Preview: 1'; then \
	  printf '%s\n' 'Daymark rebuilt. Refresh $(LOCAL_URL)/'; \
	else \
	  exec npm run preview -- --port 43169 --outDir "$(VERCEL_STAGE)/.vercel/output/static"; \
	fi

build:
	@test -d node_modules || npm ci
	npm run build
	npm run package:vercel
	npm run verify:vercel

deploy: build
	npm run test:release
	@if [ ! -f "$(VERCEL_STAGE)/.vercel/project.json" ]; then \
	  vercel link --cwd "$(VERCEL_STAGE)"; \
	fi
	@npm run verify:vercel
	@set -e; \
	  deployment=$$(vercel deploy --prebuilt --prod --cwd "$(VERCEL_STAGE)"); \
	  printf 'Uploaded %s\n' "$$deployment"; \
	  node scripts/deployment/check-release.mjs "$(VERCEL_STAGE)" "$$deployment" "$(PRODUCTION_DOMAIN)"

add-vercel-secret:
	@mkdir -p "$(VERCEL_STAGE)"
	@test -f "$(VERCEL_STAGE)/.vercel/project.json" || { \
	  printf '%s\n' 'Link the intended project first: vercel link --cwd $(VERCEL_STAGE)' >&2; \
	  exit 1; \
	}
	@node scripts/deployment/add-vercel-secret.mjs "$(VERCEL_STAGE)"
