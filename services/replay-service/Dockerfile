# Replay service image
FROM rust:1.83-slim-bookworm AS builder
WORKDIR /app/replay-service

RUN apt-get update && \
    apt-get install -y --no-install-recommends pkg-config libssl-dev && \
    rm -rf /var/lib/apt/lists/*

COPY Cargo.toml ./
COPY src ./src

RUN cargo build --release

FROM debian:bookworm-slim AS runtime
WORKDIR /srv/replay-service

RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates curl vim && \
    rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/replay-service/target/release/replay-service /usr/local/bin/replay-service
ENV RUST_LOG=info
EXPOSE 9000
CMD ["/usr/local/bin/replay-service"]
