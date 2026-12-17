# Denní agent nálezů ke zboží (docs/upozorneni.md) — krátce žijící kontejner, spouští ho systemd
# timer na VPS (ops/systemd/kvalitacena-notice-agent.timer), ne stále běžící služba.
# Model se volá přes Claude Code v headless režimu (`claude -p`), backend určuje profil
# (profiles/*.env, KC_LLM_PROFILE). Node kvůli Claude Code, Python kvůli agentovi.
FROM node:22-bookworm-slim
ARG CLAUDE_CODE_VERSION=2.1.350
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION} && npm cache clean --force
WORKDIR /app
RUN useradd --system --create-home --home-dir /home/agent agent
COPY requirements.txt ./
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt
COPY agent.py api.py feeds.py llm.py offpeak.py schema.py sources.json ./
COPY sources ./sources
COPY prompts ./prompts
COPY profiles ./profiles
USER agent
ENV HOME=/home/agent PATH=/opt/venv/bin:$PATH
ENTRYPOINT ["python3", "agent.py"]
