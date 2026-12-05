FROM python:3.12-slim
WORKDIR /app/ml-service
COPY ml-service/requirements.txt .
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu "torch>=2.6,<3" && pip install --no-cache-dir -r requirements.txt
COPY ml-service/*.py ml-service/model.pt ./
COPY ml-service/current ./current
COPY data/matches.json /app/data/matches.json
RUN useradd --system --uid 10001 football
USER football
EXPOSE 8000
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8000"]
