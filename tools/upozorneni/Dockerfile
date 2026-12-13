# Agent upozornění ke zboží (docs/upozorneni.md) — krátce žijící kontejner spouštěný cronem
# na VPS (`docker compose -f compose.prod.yaml run --rm notice-agent`), ne stále běžící služba.
FROM python:3.12-slim
WORKDIR /app
RUN useradd --system --create-home --home-dir /app agent
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY agent.py api.py feeds.py llm.py sources.json ./
COPY prompts ./prompts
USER agent
ENTRYPOINT ["python3", "agent.py"]
