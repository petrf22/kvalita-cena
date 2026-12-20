# Agent akčních letáků (docs/letaky.md) — krátce žijící kontejner, spouští ho systemd timer
# na VPS (ops/systemd/kvalitacena-leaflet-agent.timer), ne stále běžící služba.
# Kontext buildu je tools/ (compose.prod.yaml), kvůli sdílenému upozorneni/offpeak.py.
FROM python:3.12-slim-bookworm
WORKDIR /app
RUN useradd --system --create-home --home-dir /home/agent agent
COPY letaky/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY upozorneni/offpeak.py ./
COPY letaky/agent.py letaky/api.py letaky/fetch.py letaky/render.py letaky/schema.py letaky/vision.py ./
COPY letaky/prompts ./prompts
COPY letaky/profiles ./profiles
USER agent
ENV HOME=/home/agent
ENTRYPOINT ["python3", "agent.py"]
