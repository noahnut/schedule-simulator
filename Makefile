.PHONY: dev backend frontend build docker-up docker-down docker-build docker-logs

# Local development
dev:
	@make -j2 backend frontend

backend:
	cd backend && go run .

frontend:
	cd frontend && npm run dev

build:
	cd backend && go build -o bin/server .
	cd frontend && npm run build

# Docker
docker-build:
	docker compose build

docker-up:
	docker compose up

docker-up-detached:
	docker compose up -d

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f
