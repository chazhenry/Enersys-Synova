import asyncio
import json
from fastapi.testclient import TestClient
import pytest
from main import create_app
import chat
import llm
from physics import Simulator


@pytest.fixture
def client():
    with TestClient(create_app(':memory:', 0)) as client:
        yield client


def register(client, email='test@example.com'):
    r = client.post('/api/auth/register', json={'email': email, 'fname': 'Test', 'lname': 'Operator', 'password': 'TestPass1!', 'confirmPassword': 'TestPass1!'}, headers={'Origin':'http://localhost:5174'})
    assert r.status_code == 201, r.text
    return r.json()['token']


def test_auth_api_websocket_and_revocation(client):
    assert client.get('/api/state').status_code == 401
    token = register(client)
    headers = {'Authorization':f'Bearer {token}'}
    assert client.post('/api/command', headers=headers, json={'action':'start'}).json()['charging']
    response = client.post('/api/command', headers=headers, json={'action':'fault','fault':'module_1'})
    assert response.json()['system_state'] == 2
    with client.websocket_connect('/api/ws', headers={'Origin':'http://localhost:5174'}) as ws:
        ws.send_json({'token':token})
        snapshot = ws.receive_json()
        assert snapshot['charging'] and snapshot['registers'][0] == 2
    assert client.post('/api/auth/logout', headers=headers).status_code == 204
    assert client.get('/api/state', headers=headers).status_code == 401


def test_validation_and_production_password_rules(client):
    token = register(client)
    headers = {'Authorization':f'Bearer {token}'}
    assert client.post('/api/command', headers=headers, json={'action':'speed','multiplier':99}).status_code == 422
    assert client.post('/api/command', headers=headers, json={'action':'module','module_id':3,'status':'ONLINE'}).status_code == 200
    assert client.post('/api/auth/login', headers={'Origin':'http://localhost:5174'}, json={'email':'test@example.com','password':'wrong'}).status_code == 401
    assert client.post('/api/auth/register', headers={'Origin':'https://evil.example'}, json={'email':'x@example.com','fname':'X','lname':'Y','password':'TestPass1!','confirmPassword':'TestPass1!'}).status_code == 403


def test_assistant_changes_setup_and_validates_actions(monkeypatch):
    async def complete(messages, model):
        assert 'LIVE SIMULATOR DATA' in messages[1]['content']
        return json.dumps({'reply':'Setup changed.', 'actions':[
            {'action':'configure','setup':{'voltage':80,'chemistry':'TPPL','starting_soc':35}},
            {'action':'start'}, {'action':'fault','fault':'module_1'},
            {'action':'view','panel_open':True}, {'action':'shell','command':'bad'}]}), 'test'
    monkeypatch.setattr(llm, 'complete', complete)
    sim = Simulator()
    result = asyncio.run(chat.answer(chat.ChatRequest(message='Set up 80V TPPL and fail module 1'), sim, None))
    assert sim.setup.voltage == 80 and sim.setup.chemistry == 'TPPL'
    assert sim.charging and sim.snapshot()['system_state'] == 2
    assert len(result['actions']) == 4 and len(result['errors']) == 1


def test_assistant_services_module_without_stopping_charge(monkeypatch):
    sim = Simulator()
    steps = [
        ('Start charging', {'action':'start'}, 'ONLINE'),
        ('Stop module 2', {'action':'module','module_id':2,'status':'OFFLINE'}, 'OFFLINE'),
        ('Remove module 2', {'action':'module','module_id':2,'status':'REMOVED'}, 'REMOVED'),
        ('Insert module 2', {'action':'insert','module_id':2}, 'OFFLINE'),
        ('Start module 2', {'action':'module','module_id':2,'status':'ONLINE'}, 'ONLINE'),
    ]
    async def complete(messages, model):
        assert 'REMOVED' in messages[0]['content']
        assert messages[-1]['content'] == prompt
        return json.dumps({'actions':[action]}), 'test'
    monkeypatch.setattr(llm, 'complete', complete)
    for prompt, action, expected in steps:
        result = asyncio.run(chat.answer(chat.ChatRequest(message=prompt),sim,None))
        assert result['actions'] == [action] and not result['errors']
        assert sim.modules[1].status == expected and sim.charging


def test_plain_assistant_response_does_not_execute(monkeypatch):
    async def complete(messages, model):
        return 'Here is an explanation.', 'test'
    monkeypatch.setattr(llm, 'complete', complete)
    sim=Simulator()
    result=asyncio.run(chat.answer(chat.ChatRequest(message='Explain'),sim,None))
    assert not sim.charging and not result['actions']
