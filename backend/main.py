from contextlib import asynccontextmanager, suppress
import asyncio
from dataclasses import asdict
import json
import os
from pathlib import Path
import time
import uuid

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import auth
import chat
import llm
from modbus_bridge import ModbusBridge
from physics import Command, Simulator
from store import SessionStore

llm.ENV_FILE = Path(__file__).parent / '.env'
llm.load_env_file(llm.ENV_FILE)
VERSION = '26.12.18d'


def create_app(db_path=None, modbus_port=None):
    store = SessionStore(db_path)
    sim = Simulator()
    origins = os.environ.get('SYNOVA_CORS_ORIGINS', 'http://localhost:5174,http://127.0.0.1:5174,http://localhost:5173,http://127.0.0.1:5173').split(',')
    config_file = Path(os.environ.get('SYNOVA_CONFIG', str(Path(os.environ.get('SYNOVA_DB', Path(__file__).parent / 'synova.db')).parent / 'app_config.json')))

    @asynccontextmanager
    async def lifespan(app):
        bridge = ModbusBridge(sim, port=modbus_port if modbus_port is not None else int(os.environ.get('SYNOVA_MODBUS_PORT', '5020')))
        await bridge.start()
        app.state.bridge = bridge

        async def clock():
            # Wall-time scheduling never changes numerical dt. At 60x, run 60 fixed substeps.
            deadline = asyncio.get_running_loop().time()
            while True:
                for _ in range(sim.multiplier):
                    sim.tick()
                deadline += sim.DT
                now = asyncio.get_running_loop().time()
                if deadline < now - .5:
                    deadline = now
                await asyncio.sleep(max(0, deadline-now))

        task = asyncio.create_task(clock())
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            await bridge.stop()
            store.close()

    app = FastAPI(title='Synova Digital Twin', version=VERSION, lifespan=lifespan)
    app.state.sim, app.state.store = sim, store
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=['GET', 'POST'], allow_headers=['Authorization', 'Content-Type'])

    @app.middleware('http')
    async def authentication(request: Request, call_next):
        if request.method != 'OPTIONS' and request.url.path.startswith('/api/') and request.url.path not in auth.PUBLIC_PATHS:
            try:
                auth.authorize(request, store)
            except HTTPException as exc:
                from fastapi.responses import JSONResponse
                return JSONResponse({'detail': exc.detail}, status_code=exc.status_code, headers=exc.headers)
        response = await call_next(request)
        if request.url.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    app.include_router(auth.auth_router(store, origins))

    @app.get('/api/health')
    async def health():
        return {'status': 'ok', 'version': VERSION, 'modbus': 'listening', 'dt': sim.DT}

    @app.get('/api/state')
    async def state():
        return sim.snapshot()

    @app.post('/api/command')
    async def command(body: Command):
        try:
            return sim.command(body)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from None

    @app.websocket('/api/ws')
    async def telemetry(ws: WebSocket):
        if ws.headers.get('origin', '').rstrip('/') not in origins:
            await ws.close(code=1008)
            return
        await ws.accept()
        try:
            hello = await asyncio.wait_for(ws.receive_json(), timeout=10)
            token = hello.get('token', '') if isinstance(hello, dict) else ''
            if not isinstance(token, str) or not 20 <= len(token) <= 200:
                await ws.close(code=4401)
                return
            while True:
                user = store.authenticated_user(auth.token_hash(token), time.time())
                if user is None:
                    await ws.close(code=4401)
                    return
                await asyncio.wait_for(ws.send_json(sim.snapshot()), timeout=2)
                await asyncio.sleep(.1)
        except (WebSocketDisconnect, asyncio.TimeoutError, RuntimeError, ValueError):
            with suppress(RuntimeError):
                await ws.close()

    def chosen_model():
        try:
            data = json.loads(config_file.read_text())
            return data.get('chatbotModel', llm.default_model())
        except (OSError, ValueError, AttributeError):
            return llm.default_model()

    def can_edit_models(request):
        return auth.local_dev_request(request) or request.state.auth_user['email'].lower() == 'chaz@powerchalk.com'

    @app.get('/api/models')
    async def models(request: Request):
        return {'models': [asdict(m) for m in llm.model_options()], 'selected': chosen_model(), 'can_edit': can_edit_models(request)}

    class ModelChoice(BaseModel):
        model: str = Field(max_length=200)

    @app.post('/api/models')
    async def choose(body: ModelChoice, request: Request):
        if not can_edit_models(request):
            raise HTTPException(403, 'Only the owner can change system models.')
        if not llm.usable_model(body.model):
            raise HTTPException(422, 'That model is not configured or available.')
        config_file.parent.mkdir(parents=True, exist_ok=True)
        temp = config_file.with_suffix('.tmp')
        temp.write_text(json.dumps({'chatbotModel': body.model}))
        temp.replace(config_file)
        return {'selected': body.model}

    @app.post('/api/chat')
    async def ask(body: chat.ChatRequest, request: Request):
        user_id = request.state.auth_user['id']
        if not chat.check_limit(user_id):
            raise HTTPException(429, 'Chat limit reached. Try again in a minute.')
        if body.model and not llm.usable_model(body.model):
            raise HTTPException(422, 'Selected model is unavailable.')
        try:
            result = await chat.answer(body, sim, body.model or chosen_model())
        except llm.LlmNotConfigured:
            raise HTTPException(503, 'Assistant is not configured. Add provider keys to backend/.env.') from None
        except llm.LlmError as exc:
            raise HTTPException(502, str(exc)) from None
        reply_id = uuid.uuid4().hex
        with store._lock, store._db:
            store._db.execute('INSERT INTO chat_replies VALUES (?,?,?,?,?,?)', (reply_id, user_id, body.message, result['reply'], result['provider'], time.time()))
        return {**result, 'reply_id': reply_id, 'state': sim.snapshot()}

    class Feedback(BaseModel):
        reply_id: str = Field(max_length=64)
        rating: int = Field(ge=-1, le=1)
        note: str = Field(default='', max_length=2000)

    @app.post('/api/feedback')
    async def feedback(body: Feedback, request: Request):
        user_id = request.state.auth_user['id']
        with store._lock, store._db:
            row = store._db.execute('SELECT id FROM chat_replies WHERE id=? AND user_id=?', (body.reply_id, user_id)).fetchone()
            if row is None:
                raise HTTPException(404, 'Reply not found.')
            store._db.execute('INSERT OR REPLACE INTO feedback VALUES (?,?,?,?)', (body.reply_id, user_id, body.rating, body.note))
        return {'status': 'saved'}

    class Visit(BaseModel):
        app_version: str = Field(default=VERSION, max_length=32)

    @app.post('/api/visits')
    async def visit(body: Visit, request: Request):
        with store._lock, store._db:
            store._db.execute('INSERT INTO visits(user_id,event,app_version,created_at) VALUES (?,?,?,?)', (request.state.auth_user['id'], 'home', body.app_version, time.time()))
        return {'status': 'saved'}

    return app


app = create_app()
